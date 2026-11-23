/**
 * 毎時の予想レースの発走の通知（Web プッシュ。D261。持ち主の「発走時に通知してあげて見られるようにするべき」）。
 * D148 の毎晩の通知（D227 で外した）の作りを使い直す。
 * - 予想の画面の「発走したら知らせる」で、ブラウザが発行した送り先（endpoint）を受け取って残す（kamo_push）。中身は預からない。
 * - 送るのは、発走したレースを予想した人だけ。中身のない通知（payload なし）にして、文は Service Worker が出す
 *   （「予想したレースが発走しました」）。中身がないので暗号化は要らず、VAPID の署名（ES256）だけで送れる。鍵は環境変数（VAPID_PUBLIC_KEY・VAPID_PRIVATE_KEY）。
 * - 送る時刻は、発走（毎時0分）から PUSH_LATE_MIN 分のあいだ。Cloudflare の Cron（毎時0〜4分の1分ごと）が1回に PUSH_BATCH 件ずつ送る
 *   （無料の Workers は1回の外への通信が50件まで）。ローカルは node.ts が1分ごとに呼ぶ。同じレースで2回は送らない（sent_race）。
 * - 送り先はブラウザの会社の通知サーバーだけに限る（ほかの URL に送らせない）。消えた送り先（404・410）は消す。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { startedHourly } from './kamopick.ts';
import { log } from './log.ts';
import { HTTP } from './http.ts';
import { HOUR_SECONDS, MINUTE_MS, MINUTE_SECONDS, SECOND_MS } from './time.ts';
import { BASE64_BLOCK } from './encoding.ts';

/** VAPID の鍵（公開鍵は 65 バイトの点、秘密鍵は 32 バイト。どちらも base64url）。 */
export interface Vapid {
  publicKey: string;
  privateKey: string;
  /** 送り主の連絡先（https の URL か mailto:）。 */
  subject: string;
}

/** 1回に送る数の既定（無料の Workers の外への通信は1回50件まで。有料なら環境変数 KAMO_PUSH_BATCH で増やせる。最大 PUSH_BATCH_MAX）。 */
export const PUSH_BATCH = 40;
export const PUSH_BATCH_MAX = 900;

/** 環境変数の1回に送る数（おかしな値は既定に）。 */
export function pushBatchFrom(v: string | undefined): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, PUSH_BATCH_MAX) : PUSH_BATCH;
}
/** 発走から、通知を送ってよい時間（分）。すぎたら送らない（古い知らせは出さない）。 */
export const PUSH_LATE_MIN = 10;
/** 通知の生きている時間（秒。届くのが遅れたら、ブラウザの会社のサーバーが捨てる）。 */
const PUSH_TTL_SEC = PUSH_LATE_MIN * MINUTE_SECONDS;
/** 1人が残せる送り先の数（スマホとパソコンなど）。 */
const PER_PLAYER = 3;
/** 受け付ける通知の送り先（URL）の長さの上限（字） */
const ENDPOINT_MAX = 600;
/** P-256 の公開鍵の座標1つのバイト数（公開鍵は 0x04 の1バイト・x・y の順に並ぶ） */
const P256_COORD_BYTES = 32;
/** 公開鍵のうち x の終わりの位置（この位置は含まない） */
const P256_X_END = 1 + P256_COORD_BYTES;
/** 公開鍵のうち y の終わりの位置（この位置は含まない） */
const P256_Y_END = P256_X_END + P256_COORD_BYTES;
/** VAPID の JWT の有効な時間（時間） */
const VAPID_JWT_HOURS = 12;
/** 続けて失敗したら消す回数。 */
const MAX_FAILS = 5;
/** 送り先にしてよい通知サーバー（Chrome・Firefox・Safari・Edge）。 */
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

/** 環境変数から鍵を読む（どちらかがなければ通知は使わない）。 */
export function vapidFrom(pub: string | undefined, priv: string | undefined, subject: string | undefined, origin: string): Vapid | undefined {
  if (!pub || !priv) return undefined;
  if (!/^[A-Za-z0-9_-]{87}$/.test(pub) || !/^[A-Za-z0-9_-]{43}$/.test(priv)) {
    log.warn('VAPID の鍵の形が違うので、通知は使いません（scripts/make-vapid.ts で作り直せます）');
    return undefined;
  }
  return { publicKey: pub, privateKey: priv, subject: subject === undefined || subject === '' ? origin : subject };
}

/** 送り先を受け取って残す（同じ送り先は上書き。1人3つまで、古いものから消す）。 */
export async function subscribePush(ctx: GameCtx, playerId: string, raw: unknown): Promise<void> {
  const o = raw && typeof raw === 'object' ? (raw as { endpoint?: unknown; lang?: unknown }) : {};
  const endpoint = typeof o.endpoint === 'string' ? o.endpoint : '';
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new GameError('通知の送り先が読めません');
  }
  if (endpoint.length > ENDPOINT_MAX || url.protocol !== 'https:' || !PUSH_HOST.test(url.hostname)) throw new GameError('この通知の送り先は使えません');
  const lang = o.lang === 'en' ? 'en' : 'ja';
  await ctx.db.run(
    `INSERT INTO kamo_push (endpoint, player_id, lang, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET player_id = excluded.player_id, lang = excluded.lang, fails = 0`,
    endpoint,
    playerId,
    lang,
    new Date(ctx.now()).toISOString(),
  );
  const mine = await ctx.db.all<{ endpoint: string }>('SELECT endpoint FROM kamo_push WHERE player_id = ? ORDER BY created_at DESC, endpoint', playerId);
  for (const r of mine.slice(PER_PLAYER)) await ctx.db.run('DELETE FROM kamo_push WHERE endpoint = ?', r.endpoint);
}

/** 送り先を消す（通知をやめる）。 */
export async function unsubscribePush(ctx: GameCtx, playerId: string, raw: unknown): Promise<void> {
  const endpoint = raw && typeof raw === 'object' && typeof (raw as { endpoint?: unknown }).endpoint === 'string' ? (raw as { endpoint: string }).endpoint : '';
  await ctx.db.run('DELETE FROM kamo_push WHERE endpoint = ? AND player_id = ?', endpoint, playerId);
}

/** 送った結果の数。 */
export interface PushReport {
  sent: number;
  gone: number;
  failed: number;
}

/**
 * いま発走したレース（毎時0分から PUSH_LATE_MIN 分のあいだ）を予想した人の送り先のうち、まだ送っていないものに、最大 max 件送る。
 * 先に「このレースで送った」と書いてから送る（2つの呼び出しが重なっても、同じ人に2回送らない）。
 */
export async function sendRaceStart(ctx: GameCtx, vapid: Vapid | undefined, fetchFn: typeof fetch, opts: { max?: number } = {}): Promise<PushReport> {
  const rep: PushReport = { sent: 0, gone: 0, failed: 0 };
  const now = ctx.now();
  const race = startedHourly(now);
  if (!vapid || !race || now - race.start >= PUSH_LATE_MIN * MINUTE_MS) return rep;
  // 取り置き（このレースで送ったと書く）は1回の問い合わせで（D275。前は1件ずつで、D1 の1回の問い合わせの数の上限に近づいていた）
  const rows = await ctx.db.all<{ endpoint: string; fails: number }>(
    `UPDATE kamo_push SET sent_race = ? WHERE sent_race <> ? AND endpoint IN (
       SELECT p.endpoint FROM kamo_push p JOIN kamo_pick k ON k.player_id = p.player_id
       WHERE k.race = ? AND p.sent_race <> ? ORDER BY p.created_at, p.endpoint LIMIT ?)
     RETURNING endpoint, fails`,
    race.key,
    race.key,
    race.key,
    race.key,
    opts.max ?? PUSH_BATCH,
  );
  if (!rows.length) return rep;
  const key = await signingKey(vapid);
  // 署名は送り先のサーバーごとに1回（同じ呼び出しのあいだは使い回す。CPU を節約）
  const jwts = new Map<string, string>();
  // 結果の書きこみは、最後にまとめて1回で
  const writes: { sql: string; params: string[] }[] = [];
  for (const r of rows) {
    let status = 0;
    try {
      const aud = new URL(r.endpoint).origin;
      const jwt = jwts.get(aud) ?? (await vapidJwt(key, aud, vapid.subject, now));
      jwts.set(aud, jwt);
      const res = await fetchFn(r.endpoint, {
        method: 'POST',
        headers: { TTL: String(PUSH_TTL_SEC), Urgency: 'high', Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`, 'Content-Length': '0' },
      });
      status = res.status;
    } catch (e) {
      log.warn('通知を送れませんでした', e instanceof Error ? e.message : String(e));
    }
    const del = { sql: 'DELETE FROM kamo_push WHERE endpoint = ?', params: [r.endpoint] };
    if (status >= HTTP.okMin && status < HTTP.okEnd) {
      rep.sent++;
      if (r.fails) writes.push({ sql: 'UPDATE kamo_push SET fails = 0 WHERE endpoint = ?', params: [r.endpoint] });
    } else if (status === HTTP.notFound || status === HTTP.gone) {
      rep.gone++;
      writes.push(del);
    } else if (status === 0 || status === HTTP.tooMany || status >= HTTP.serverError) {
      // 一時的なエラー（通信の失敗・混みあい・相手のサーバーの不調）: 送ったことにしないで、次の分にもう一度（D275。失敗の数にも入れない）
      rep.failed++;
      writes.push({ sql: "UPDATE kamo_push SET sent_race = '' WHERE endpoint = ? AND sent_race = ?", params: [r.endpoint, race.key] });
    } else {
      rep.failed++;
      writes.push(r.fails + 1 >= MAX_FAILS ? del : { sql: 'UPDATE kamo_push SET fails = fails + 1 WHERE endpoint = ?', params: [r.endpoint] });
    }
  }
  if (writes.length) await ctx.db.batch(writes);
  log.info(`発走の通知（${race.key}）: 送った ${rep.sent}・消えた送り先 ${rep.gone}・失敗 ${rep.failed}`);
  return rep;
}

/** base64url → バイト。 */
export function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((BASE64_BLOCK - (s.length % BASE64_BLOCK)) % BASE64_BLOCK));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
/** バイト → base64url。 */
export function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 署名の鍵（公開鍵の点から x・y を取り出して JWK にする）。 */
async function signingKey(v: Vapid): Promise<CryptoKey> {
  const pub = fromB64url(v.publicKey);
  return crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: toB64url(pub.slice(1, P256_X_END)), y: toB64url(pub.slice(P256_X_END, P256_Y_END)), d: v.privateKey, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}

/** VAPID の JWT（ES256。有効は12時間）。WebCrypto の署名は r||s の64バイトで、JWT の形そのまま。 */
export async function vapidJwt(key: CryptoKey, aud: string, sub: string, nowMs: number): Promise<string> {
  const enc = new TextEncoder();
  const head = toB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = toB64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(nowMs / SECOND_MS) + VAPID_JWT_HOURS * HOUR_SECONDS, sub })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${toB64url(sig)}`;
}
