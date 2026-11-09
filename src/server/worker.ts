/**
 * Cloudflare Workers 用の入口（本番）。D1 に保存し、dist/ の画面は静的ファイルとして配る。
 * 毎晩21時（12:00 UTC）の Cron Trigger で時間を進める。設定は wrangler.toml と Secrets。
 */
import { Hono } from 'hono';
import { createApp } from './app.ts';
import { d1Db, type D1Like } from './db.ts';
import { tick, type GameCtx, type StockItem, type Words } from './game.ts';
import { deflateWithStream } from '../pixel/raster.ts';
import type { VillageData } from '../core/village.ts';
import villageJson from '../../content/village.json';
import stockJson from '../../content/odai-stock.json';
import wordsJson from '../../content/words.json';

interface Env {
  DB: D1Like;
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  ADMIN_TOKEN: string;
  HASH_SALT: string;
  PUBLIC_ORIGIN: string;
  MIN_RANK_DAYS?: string;
}

function makeCtx(env: Env): GameCtx {
  return {
    db: d1Db(env.DB),
    village: villageJson as unknown as VillageData,
    stock: (stockJson as { items: StockItem[] }).items,
    words: wordsJson as unknown as Words,
    now: () => Date.now(),
    minRankDays: env.MIN_RANK_DAYS ? Number(env.MIN_RANK_DAYS) : 14,
  };
}

export default {
  async fetch(req: Request, env: Env, execCtx: unknown): Promise<Response> {
    const app = new Hono();
    app.route(
      '/',
      createApp({
        ctx: makeCtx(env),
        adminToken: env.ADMIN_TOKEN,
        salt: env.HASH_SALT,
        publicOrigin: env.PUBLIC_ORIGIN,
        deflate: deflateWithStream,
        indexHtml: async () => (await env.ASSETS.fetch(new URL('/index.html', req.url).toString())).text(),
        getIp: (c) => c.req.header('cf-connecting-ip') ?? '0.0.0.0',
      }),
    );
    return app.fetch(req, env, execCtx as never);
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await tick(makeCtx(env));
  },
};
