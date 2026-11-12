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
import { importNews, tick, type GameCtx, type Words } from './game.ts';
import { log } from './log.ts';
import type { Template } from '../core/templates.ts';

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
if (!adminToken) log.warn('ADMIN_TOKEN が未設定です。管理画面は使えません（.env.example を参照）');
if (!salt) log.warn('HASH_SALT が未設定です。本番では必ず設定してください');

if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
const db = openNodeDb(dbPath, join(root, 'migrations'));
let offset = Number(env.CLOCK_OFFSET_MS ?? 0);
const json = <T>(p: string) => JSON.parse(readFileSync(join(root, p), 'utf8')) as T;

const ctx: GameCtx = {
  db,
  templates: json<{ templates: Template[] }>('content/templates.json').templates,
  words: json<Words>('content/words.json'),
  now: () => Date.now() + offset,
  minRankDays: env.MIN_RANK_DAYS ? Number(env.MIN_RANK_DAYS) : 14,
  inviteCodes: (env.INVITE_CODES ?? '').split(',').map((x) => x.trim()).filter(Boolean),
};

/** ニュースの種の取り込み先（content/news-sources.json）。file: で始まるものはフォルダの中のファイルを読む。 */
const sources = existsSync(join(root, 'content/news-sources.json'))
  ? json<{ sources: Array<{ name: string; url: string; enabled?: boolean }> }>('content/news-sources.json').sources.filter((x) => x.enabled !== false)
  : [];
async function fetchNews(): Promise<Array<{ source: string; xml: string }>> {
  const out = [];
  for (const s of sources) {
    try {
      const xml = s.url.startsWith('file:')
        ? readFileSync(join(root, s.url.slice(5)), 'utf8')
        : await (await fetch(s.url, { headers: { 'user-agent': 'masaka-chukei-news-seed' } })).text();
      out.push({ source: s.name, xml });
    } catch (e) {
      log.error(`ニュースを取れませんでした: ${s.name}`, e);
    }
  }
  return out;
}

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
    duckHtml: async () => readFileSync(join(dist, 'duck.html'), 'utf8'),
    kamoOperator: env.KAMO_OPERATOR,
    kamoContact: env.KAMO_CONTACT,
    kamoHome: env.KAMO_HOME === '1',
    kamoAd: env.KAMO_AD,
    getIp: (c) => {
      try {
        return getConnInfo(c).remote.address ?? '0.0.0.0';
      } catch {
        return '0.0.0.0';
      }
    },
    shiftClock: allowClock ? (ms) => (offset += ms) : undefined,
    rateLimitPerMin: env.RATE_LIMIT_PER_MIN ? Number(env.RATE_LIMIT_PER_MIN) : undefined,
    fetchNews: sources.length ? fetchNews : undefined,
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
  tick(ctx).catch((e) => log.error('見回りに失敗しました', e));
}, 30_000);
// ニュースの種は6時間ごとに取り込む
if (sources.length) {
  const pull = () => fetchNews().then((f) => importNews(ctx, f)).catch((e) => log.error('ニュースの取り込みに失敗しました', e));
  void pull();
  setInterval(pull, 6 * 60 * 60 * 1000);
}

serve({ fetch: app.fetch, port }, (info) => {
  log.info(`http://localhost:${info.port} で起動しました（DB: ${dbPath}）`);
});
