/**
 * ローカル用の起動（Node）。SQLite に保存し、dist/ の画面を配り、30秒ごとに時間を進める。
 * 設定は .env（コミットしない）と環境変数から読む。項目は .env.example を参照。
 */
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { Hono } from 'hono';
import { createApp } from './app.ts';
import { openNodeDb } from './db-node.ts';
import { tick, type GameCtx, type StockItem, type Words } from './game.ts';
import type { VillageData } from '../core/village.ts';

const root = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

/** .env を読む（すでに環境変数にあるものは上書きしない）。 */
function loadEnv(path: string): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    const key = m[1]!;
    const val = m[2]!.replace(/^["']|["']$/g, '');
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadEnv(join(root, '.env'));

const env = process.env;
const port = Number(env.PORT ?? 8787);
const dbPath = env.DB_PATH === ':memory:' ? ':memory:' : resolve(root, env.DB_PATH ?? 'data/masaka.db');
const publicOrigin = env.PUBLIC_ORIGIN ?? `http://localhost:${port}`;
const adminToken = env.ADMIN_TOKEN ?? '';
const salt = env.HASH_SALT ?? '';
const allowClock = env.ALLOW_CLOCK === '1';
if (!adminToken) console.warn('[まさか村] ADMIN_TOKEN が未設定です。管理画面は使えません（.env.example を参照）');
if (!salt) console.warn('[まさか村] HASH_SALT が未設定です。本番では必ず設定してください');

if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
const db = openNodeDb(dbPath, join(root, 'migrations'));
let offset = Number(env.CLOCK_OFFSET_MS ?? 0);
const json = <T>(p: string) => JSON.parse(readFileSync(join(root, p), 'utf8')) as T;

const ctx: GameCtx = {
  db,
  village: json<VillageData>('content/village.json'),
  stock: json<{ items: StockItem[] }>('content/odai-stock.json').items,
  words: json<Words>('content/words.json'),
  now: () => Date.now() + offset,
  minRankDays: env.MIN_RANK_DAYS ? Number(env.MIN_RANK_DAYS) : 14,
};

const dist = join(root, 'dist');
const indexHtml = async () => readFileSync(join(dist, 'index.html'), 'utf8');

const app = new Hono();
app.route(
  '/',
  createApp({
    ctx,
    adminToken,
    salt,
    publicOrigin,
    deflate: async (raw) => new Uint8Array(deflateSync(raw)),
    indexHtml,
    getIp: (c) => {
      try {
        return getConnInfo(c).remote.address ?? '0.0.0.0';
      } catch {
        return '0.0.0.0';
      }
    },
    shiftClock: allowClock ? (ms) => (offset += ms) : undefined,
    rateLimitPerMin: env.RATE_LIMIT_PER_MIN ? Number(env.RATE_LIMIT_PER_MIN) : undefined,
  }),
);
app.use('/*', serveStatic({ root: 'dist', rewriteRequestPath: (p) => p }));
// 画面のパス（/r/12 など）は index.html を返す
app.get('*', async (c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: '見つかりません' }, 404);
  if (!existsSync(join(dist, 'index.html'))) return c.text('画面がまだ作られていません。npm run build を実行してください', 503);
  return c.html(await indexHtml());
});

await tick(ctx);
setInterval(() => {
  tick(ctx).catch((e) => console.error('[まさか村] 見回りに失敗しました', e));
}, 30_000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[まさか村] http://localhost:${info.port} で起動しました（DB: ${dbPath}）`);
});
