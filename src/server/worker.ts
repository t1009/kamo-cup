/**
 * Cloudflare Workers 用の入口（本番）。D1 に保存し、dist/ の画面は静的ファイルとして配る。
 * 毎晩21時（12:00 UTC）の Cron Trigger で時間を進める。設定は wrangler.toml と Secrets。
 */
import { Hono } from 'hono';
import { createApp } from './app.ts';
import { d1Db, type D1Like } from './db.ts';
import { importNews, tick, type GameCtx, type Words } from './game.ts';
import { deflateWithStream } from '../pixel/raster.ts';
import type { Template } from '../core/templates.ts';
import templatesJson from '../../content/templates.json';
import newsSources from '../../content/news-sources.json';
import wordsJson from '../../content/words.json';

interface Env {
  DB: D1Like;
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  ADMIN_TOKEN: string;
  HASH_SALT: string;
  PUBLIC_ORIGIN: string;
  MIN_RANK_DAYS?: string;
  /** KAMO CUP の運営者の名前と問い合わせ先（規約・プライバシーのページに出す）。 */
  KAMO_OPERATOR?: string;
  KAMO_CONTACT?: string;
  /** "1" なら、トップページで KAMO CUP を開く。 */
  KAMO_HOME?: string;
  /** おかわりの卵の前の広告（off / placeholder）。 */
  KAMO_AD?: string;
  /** お試し運用の招待コード（カンマ区切り。Secrets で入れる）。 */
  INVITE_CODES?: string;
}

/** ニュースの種（http の取り込み先だけ。file: は Workers では使えない）。 */
async function fetchNews(): Promise<Array<{ source: string; xml: string }>> {
  const list = (newsSources as { sources: Array<{ name: string; url: string; enabled?: boolean }> }).sources.filter((s) => s.enabled !== false && /^https?:/.test(s.url));
  const out = [];
  for (const s of list) {
    try {
      out.push({ source: s.name, xml: await (await fetch(s.url, { headers: { 'user-agent': 'masaka-chukei-news-seed' } })).text() });
    } catch {
      /* 取れなかった元は飛ばす */
    }
  }
  return out;
}

function makeCtx(env: Env): GameCtx {
  return {
    db: d1Db(env.DB),
    templates: (templatesJson as unknown as { templates: Template[] }).templates,
    words: wordsJson as unknown as Words,
    now: () => Date.now(),
    minRankDays: env.MIN_RANK_DAYS ? Number(env.MIN_RANK_DAYS) : 14,
    inviteCodes: (env.INVITE_CODES ?? '').split(',').map((x) => x.trim()).filter(Boolean),
  };
}

// アプリは隔離環境（isolate）ごとに1回だけ作る（リクエストのたびに作ると、回数制限の記録が毎回消える。レビュー指摘2）
let cached: { env: Env; app: Hono } | null = null;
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
      indexHtml: async () => (await env.ASSETS.fetch(new URL('/index.html', origin).toString())).text(),
      duckHtml: async () => (await env.ASSETS.fetch(new URL('/duck.html', origin).toString())).text(),
      kamoOperator: env.KAMO_OPERATOR,
      kamoContact: env.KAMO_CONTACT,
      kamoHome: env.KAMO_HOME === '1',
      kamoAd: env.KAMO_AD,
      getIp: (c) => c.req.header('cf-connecting-ip') ?? '0.0.0.0',
      // 時間を進めるのは Cron だけにする（同時に作り置き・精算が走らないように。レビュー指摘2）
      tickOnRequest: false,
      fetchNews,
    }),
  );
  cached = { env, app };
  return app;
}

export default {
  async fetch(req: Request, env: Env, execCtx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    // 引退カードの OGP 画像は、描くのに約50ミリ秒かかる。SNS から何度も読まれるので、Cloudflare のキャッシュに入れる（絵は変わらない）
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname.startsWith('/og/k/')) {
      const cache = (globalThis as unknown as { caches: { default: { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> } } }).caches.default;
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await appFor(env, req.url).fetch(req, env, execCtx as never);
      if (res.ok) execCtx.waitUntil(cache.put(req, res.clone()));
      return res;
    }
    return appFor(env, req.url).fetch(req, env, execCtx as never);
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const ctx = makeCtx(env);
    await tick(ctx);
    // 6時間に1回、ニュースの種を取り込む（10分ごとの Cron のうち、0時・6時・12時・18時の最初の回）
    const d = new Date();
    if (d.getUTCHours() % 6 === 0 && d.getUTCMinutes() < 10) await importNews(ctx, await fetchNews()).catch(() => undefined);
  },
};
