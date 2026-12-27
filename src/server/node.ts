/**
 * KAMO CUP のローカル用の起動（Node）。SQLite に保存し、dist/ の画面を配る。
 * 設定は .env（コミットしない）と環境変数から読む。項目は .env.example を参照。
 */
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { deflate } from 'node:zlib';
import { promisify } from 'node:util';
import { Hono } from 'hono';
import { createApp, parseAdsMode } from './app.ts';
import { openNodeDb } from './db-node.ts';
import type { GameCtx, Words } from './ctx.ts';
import { log } from './log.ts';
import { pushBatchFrom, sendRaceStart, vapidFrom } from './kamopush.ts';
import { MINUTE_MS } from './time.ts';
import { HTTP } from './http.ts';

/** 手元で動かすときの既定のポート番号 */
const DEFAULT_PORT = 8787;
/** 発走の通知を送る時間かを見る間隔（ミリ秒。本番は Cloudflare の Cron） */
const PUSH_CHECK_MS = MINUTE_MS;

const root = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

/** .env を読む（すでに環境変数にあるものは上書きしない）。 */
function loadEnv(path: string): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    const key = m[1]!;
    const val = m[2]!.replace(/^["']|["']$/g, '');
    process.env[key] ??= val;
  }
}
loadEnv(join(root, '.env'));

const env = process.env;
const port = Number(env.PORT ?? DEFAULT_PORT);
const dbPath = env.DB_PATH === ':memory:' ? ':memory:' : resolve(root, env.DB_PATH ?? 'data/kamo-cup.db');
const publicOrigin = env.PUBLIC_ORIGIN ?? `http://localhost:${port}`;
const adminToken = env.ADMIN_TOKEN ?? '';
const salt = env.HASH_SALT ?? '';
const allowClock = env.ALLOW_CLOCK === '1';
if (!adminToken) log.warn('ADMIN_TOKEN が未設定です。管理用の API は使えません（.env.example を参照）');
if (!salt) log.warn('HASH_SALT が未設定です。本番では必ず設定してください');

if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
const db = openNodeDb(dbPath, join(root, 'migrations'));
let offset = Number(env.CLOCK_OFFSET_MS ?? 0);

const ctx: GameCtx = {
  db,
  words: JSON.parse(readFileSync(join(root, 'content/words.json'), 'utf8')) as Words,
  now: () => Date.now() + offset,
};

/** 発走の通知の鍵（.env の VAPID_*。なければ通知のボタンを出さない。D261）。 */
const vapid = vapidFrom(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT, publicOrigin);

const dist = join(root, 'dist');
/** zlib の deflate を Promise で使う形にしたもの（OGP の PNG を作るとき）。 */
const deflateAsync = promisify(deflate);
/** 作り出した画面の HTML（dist/duck.html）を読む。毎回読むので、作り直せばすぐ変わる。 */
const duckHtml = () => readFile(join(dist, 'duck.html'), 'utf8');
/** 「競走ガモに生まれたら」の画面の HTML（dist/life.html）を読む。 */
const lifeHtml = () => readFile(join(dist, 'life.html'), 'utf8');

const app = new Hono();
app.route(
  '/',
  createApp({
    ctx,
    adminToken,
    salt,
    publicOrigin,
    deflate: async (raw) => new Uint8Array(await deflateAsync(raw)),
    duckHtml,
    lifeHtml,
    kamoOperator: env.KAMO_OPERATOR,
    kamoContact: env.KAMO_CONTACT,
    betaSeats: Number(env.KAMO_BETA_SEATS ?? 0) || 0,
    snsUrl: env.KAMO_SNS_URL,
    adsMode: parseAdsMode(env.KAMO_ADS),
    vapid,
    oauth: {
      ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {}),
      ...(env.LINE_CHANNEL_ID && env.LINE_CHANNEL_SECRET ? { line: { clientId: env.LINE_CHANNEL_ID, clientSecret: env.LINE_CHANNEL_SECRET } } : {}),
      ...(env.X_CLIENT_ID && env.X_CLIENT_SECRET ? { x: { clientId: env.X_CLIENT_ID, clientSecret: env.X_CLIENT_SECRET } } : {}),
    },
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
// そのほかのパスは画面を返す
app.get('*', async (c) => {
  if (!existsSync(join(dist, 'duck.html'))) return c.text('画面がまだ作られていません。npm run build を実行してください', HTTP.unavailable);
  return c.html(await duckHtml());
});

// 発走の通知（D261）: 1分ごとに、発走したレースを予想した人へ送る（発走から10分のあいだだけ）。本番は Cloudflare の Cron
if (vapid)
  setInterval(
    () => void sendRaceStart(ctx, vapid, fetch, { max: pushBatchFrom(env.KAMO_PUSH_BATCH) }).catch((e: unknown) => log.error('通知の送信で失敗', e)),
    PUSH_CHECK_MS,
  ).unref();

serve({ fetch: app.fetch, port }, (info) => {
  log.info(`KAMO CUP: http://localhost:${info.port} で起動しました（DB: ${dbPath}）`);
});
