/**
 * KAMO CUP の Cloudflare Workers 用の入口（本番）。D1 に保存し、dist/ の画面は静的ファイルとして配る。
 * 設定は wrangler.toml と Secrets（ADMIN_TOKEN・HASH_SALT・VAPID_PRIVATE_KEY）。レースは見たときに結果を出す。Cron は毎晩の通知だけ（D148）。
 */
import { Hono } from 'hono';
import { createApp } from './app.ts';
import { d1Db, type D1Like } from './db.ts';
import type { GameCtx, Words } from './ctx.ts';
import { deflateWithStream } from '../pixel/raster.ts';
import wordsJson from '../../content/words.json';
import { pushBatchFrom, sendTonight, vapidFrom } from './kamopush.ts';

interface Env {
  DB: D1Like;
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  ADMIN_TOKEN: string;
  HASH_SALT: string;
  PUBLIC_ORIGIN: string;
  /** 運営者の名前と問い合わせ先（規約・プライバシーのページに出す）。 */
  KAMO_OPERATOR?: string;
  KAMO_CONTACT?: string;
  /** おかわりの卵の前の広告（off / placeholder）。 */
  KAMO_AD?: string;
  KAMO_BETA_SEATS?: string;
  KAMO_SNS_URL?: string;
  /** Google・LINE でログインのキー（Secrets。D120）。 */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  LINE_CHANNEL_ID?: string;
  LINE_CHANNEL_SECRET?: string;
  /** 毎晩の通知の鍵（公開鍵は vars、秘密鍵は Secrets。D148）。 */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /** 通知を1回に送る数（既定40。有料の Workers なら増やせる）。 */
  KAMO_PUSH_BATCH?: string;
}

/** Workers の環境（D1 など）から、ゲームの処理に渡す道具一式を作る。 */
function makeCtx(env: Env): GameCtx {
  return { db: d1Db(env.DB), words: wordsJson as unknown as Words, now: () => Date.now() };
}

// アプリは隔離環境（isolate）ごとに1回だけ作る（リクエストのたびに作ると、回数制限の記録が毎回消える）
let cached: { env: Env; app: Hono } | null = null;
/** この環境用のアプリを返す（作ってあれば、それを使い回す）。 */
function appFor(env: Env, origin: string): Hono {
  if (cached && cached.env === env) return cached.app;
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
      kamoOperator: env.KAMO_OPERATOR,
      kamoContact: env.KAMO_CONTACT,
      kamoAd: env.KAMO_AD,
      betaSeats: Number(env.KAMO_BETA_SEATS ?? 0) || 0,
      snsUrl: env.KAMO_SNS_URL,
      vapid: vapidFrom(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT, env.PUBLIC_ORIGIN),
      oauth: {
        ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {}),
        ...(env.LINE_CHANNEL_ID && env.LINE_CHANNEL_SECRET ? { line: { clientId: env.LINE_CHANNEL_ID, clientSecret: env.LINE_CHANNEL_SECRET } } : {}),
      },
      getIp: (c) => c.req.header('cf-connecting-ip') ?? '0.0.0.0',
    }),
  );
  cached = { env, app };
  return app;
}

export default {
  async fetch(req: Request, env: Env, execCtx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    // 引退カード・的中カード（D167）・挑戦状カード（D172）・毎日の予告カード（D180）の OGP 画像は、描くのに約50ミリ秒かかる。SNS から何度も読まれるので、Cloudflare のキャッシュに入れる（絵は変わらない）
    const url = new URL(req.url);
    if (
      req.method === 'GET' &&
      (url.pathname.startsWith('/og/k/') || url.pathname.startsWith('/og/h/') || url.pathname.startsWith('/og/c/') || url.pathname.startsWith('/og/d/'))
    ) {
      const cache = (
        globalThis as unknown as { caches: { default: { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> } } }
      ).caches.default;
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await appFor(env, req.url).fetch(req, env, execCtx as never);
      if (res.ok) execCtx.waitUntil(cache.put(req, res.clone()));
      return res;
    }
    return appFor(env, req.url).fetch(req, env, execCtx as never);
  },
  /** Cron（wrangler.toml の triggers。20時10分〜20時29分の1分ごと）: 今夜の通知を少しずつ送る。 */
  async scheduled(_ev: unknown, env: Env, execCtx: { waitUntil(p: Promise<unknown>): void }): Promise<void> {
    execCtx.waitUntil(
      sendTonight(makeCtx(env), vapidFrom(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT, env.PUBLIC_ORIGIN), fetch, {
        max: pushBatchFrom(env.KAMO_PUSH_BATCH),
      }),
    );
  },
};
