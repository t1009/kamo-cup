/**
 * KAMO CUP の Cloudflare Workers 用の入口（本番）。D1 に保存し、dist/ の画面は静的ファイルとして配る。
 * 設定は wrangler.toml と Secrets（ADMIN_TOKEN・HASH_SALT）。レースは見たときに結果を出すので、時間で動くもの（Cron）はない。
 */
import { Hono } from 'hono';
import { createApp, parseAdsMode } from './app.ts';
import { canonicalRedirect } from './canonical.ts';
import { d1Db, type D1Like } from './db.ts';
import type { GameCtx } from './ctx.ts';
import { LIFE_IMAGE_PATH } from '../core/lifelink.ts';
import { deflateWithStream } from '../pixel/raster.ts';
import wordsJson from '../../content/words.json';

interface Env {
  DB: D1Like;
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  ADMIN_TOKEN: string;
  HASH_SALT: string;
  PUBLIC_ORIGIN: string;
  /** 運営者の名前と問い合わせ先（規約・プライバシーのページに出す）。 */
  KAMO_OPERATOR?: string;
  KAMO_CONTACT?: string;
  /** 区切りの広告の出し方（D223。off／placeholder）。 */
  KAMO_ADS?: string;
  /** Google・LINE でログインのキー（Secrets。D120）。 */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  LINE_CHANNEL_ID?: string;
  LINE_CHANNEL_SECRET?: string;
  X_CLIENT_ID?: string;
  X_CLIENT_SECRET?: string;
}

/** Workers の環境（D1 など）から、ゲームの処理に渡す道具一式を作る。 */
function makeCtx(env: Env): GameCtx {
  return { db: d1Db(env.DB), words: wordsJson, now: () => Date.now() };
}

/** Cloudflare のキャッシュに入れる絵のアドレスのはじめ（引退カード・挑戦状カード・毎日の予告カード・「競走ガモに生まれたら」のカード）。 */
const CACHED_IMAGES = ['/og/k/', '/og/c/', '/og/d/', `${LIFE_IMAGE_PATH}/`] as const;

// アプリは隔離環境（isolate）ごとに1回だけ作る（リクエストのたびに作ると、回数制限の記録が毎回消える）
let cached: { env: Env; app: Hono } | null = null;
/** この環境用のアプリを返す（作ってあれば、それを使い回す）。 */
function appFor(env: Env, origin: string): Hono {
  if (cached?.env === env) return cached.app;
  const app = new Hono();
  app.route(
    '/',
    createApp({
      ctx: makeCtx(env),
      adminToken: env.ADMIN_TOKEN,
      salt: env.HASH_SALT,
      publicOrigin: env.PUBLIC_ORIGIN,
      deflate: deflateWithStream,
      duckHtml: async () => (await env.ASSETS.fetch(new URL('/duck.html', origin).toString())).text(),
      lifeHtml: async () => (await env.ASSETS.fetch(new URL('/life.html', origin).toString())).text(),
      kamoOperator: env.KAMO_OPERATOR,
      kamoContact: env.KAMO_CONTACT,
      adsMode: parseAdsMode(env.KAMO_ADS),
      oauth: {
        ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {}),
        ...(env.LINE_CHANNEL_ID && env.LINE_CHANNEL_SECRET ? { line: { clientId: env.LINE_CHANNEL_ID, clientSecret: env.LINE_CHANNEL_SECRET } } : {}),
        ...(env.X_CLIENT_ID && env.X_CLIENT_SECRET ? { x: { clientId: env.X_CLIENT_ID, clientSecret: env.X_CLIENT_SECRET } } : {}),
      },
      getIp: (c) => c.req.header('cf-connecting-ip') ?? '0.0.0.0',
      // 回線の持ち主の名前（D283。Cloudflare がリクエストにつける cf の asOrganization）
      getNetwork: (c) => {
        const cf: unknown = (c.req.raw as Request & { cf?: unknown }).cf;
        const org = cf && typeof cf === 'object' ? (cf as { asOrganization?: unknown }).asOrganization : undefined;
        return typeof org === 'string' ? org : '';
      },
    }),
  );
  cached = { env, app };
  return app;
}

export default {
  async fetch(req: Request, env: Env, execCtx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    // OGP の画像（CACHED_IMAGES）は、描くのに約50ミリ秒かかる。SNS から何度も読まれるので、Cloudflare のキャッシュに入れる（絵は変わらない）
    const url = new URL(req.url);
    // 古いアドレス（play.kamocup.workers.dev）のページは、正式なアドレス（kamocup.app）へ案内する（D249）
    const go = canonicalRedirect(url, req.method, env.PUBLIC_ORIGIN);
    if (go) return Response.redirect(go.location, go.status);
    // duck.html は、上の案内のために Worker を通す（wrangler.toml の run_worker_first）。正式なアドレスでは、作ったファイルをそのまま返す
    if (url.pathname === '/duck.html') return env.ASSETS.fetch(req);
    if (req.method === 'GET' && CACHED_IMAGES.some((x) => url.pathname.startsWith(x))) {
      const cache = (
        globalThis as unknown as { caches: { default: { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> } } }
      ).caches.default;
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await appFor(env, req.url).fetch(req, env, execCtx as never);
      if (res.ok && res.headers.get('cache-control') !== 'no-store') execCtx.waitUntil(cache.put(req, res.clone()));
      return res;
    }
    return appFor(env, req.url).fetch(req, env, execCtx as never);
  },
};
