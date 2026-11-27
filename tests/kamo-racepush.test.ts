/**
 * 毎時の予想レースの発走の通知（D261。持ち主の「発走時に通知してあげて見られるようにするべき」）のテスト。
 * D148 の毎晩の通知（D227 で外した）の作りを使い直す: 中身のない Web プッシュ・VAPID の署名だけ・送り先はブラウザの会社の通知サーバーだけ・1人3つまで。
 * 送るのは、発走したレースを予想した人だけ。発走から PUSH_LATE_MIN 分のあいだに1回。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { decodeBase64urlIgnorePadding as fromB64url, encodeBase64urlNoPadding as toB64url } from '@oslojs/encoding';
import { PUSH_LATE_MIN, sendRaceStart, vapidFrom, type Vapid } from '../src/server/kamopush.ts';
import { makeCtx } from './helpers.ts';

const DAY = '2026-11-23';
const FCM = 'https://fcm.googleapis.com/fcm/send/';
/** 14時の毎時の予想レースの番号。 */
const RACE14 = `h:${DAY}:14`;

/** テスト用の VAPID の鍵を作る。 */
async function makeVapid(): Promise<Vapid> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = toB64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const d = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!;
  return vapidFrom(pub, d, 'mailto:test@example.com', 'https://kamo.example')!;
}

/** テスト用のサーバー。通知の送り先はにせもので、送った先を記録する（withKey が false なら鍵なし）。 */
async function setup(withKey = true) {
  const { ctx, clock } = makeCtx(`${DAY}T13:30:00+09:00`);
  const vapid = withKey ? await makeVapid() : undefined;
  const sent: { url: string; auth: string }[] = [];
  let status = 201;
  const fetchFn = ((url: string | URL | Request, init?: RequestInit) => {
    sent.push({
      url: typeof url === 'string' ? url : url instanceof URL ? url.href : url.url,
      auth: new Headers(init?.headers).get('authorization') ?? '',
    });
    return Promise.resolve(new Response(null, { status }));
  }) as typeof fetch;
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 10_000,
    vapid,
    fetchFn,
  });
  const as = (pid: string) => async (path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie: `kc_pid=${pid}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  /** その人がそのレースを予想した（画面の予想と同じ表に直接入れる）。 */
  const pick = (pid: string, race: string) =>
    ctx.db.run(
      'INSERT INTO kamo_pick (player_id, race, lane, network_key, created_at) VALUES (?, ?, 1, ?, ?)',
      pid,
      race,
      'net',
      new Date(clock.now()).toISOString(),
    );
  return { app, ctx, clock, vapid, sent, fetchFn, as, pick, setStatus: (s: number) => (status = s) };
}

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);

describe('発走の通知（D261）', () => {
  it('鍵がなければ、公開鍵は null で、送り先も受け付けない', async () => {
    const s = await setup(false);
    expect(await (await s.as(A)('/api/kamo/push')).json()).toEqual({ key: null });
    expect((await s.as(A)('/api/kamo/push/subscribe', { endpoint: `${FCM}abc` })).status).toBe(404);
  });

  it('送り先はブラウザの会社の通知サーバー（https）だけ。1人3つまで、古いものから消える。やめると消える', async () => {
    const s = await setup();
    const me = s.as(A);
    expect(((await (await me('/api/kamo/push')).json()) as { key: string }).key).toBe(s.vapid!.publicKey);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'not a url', 'https://fcm.googleapis.com.evil.example/x']) {
      expect((await me('/api/kamo/push/subscribe', { endpoint: bad })).status).toBe(400);
    }
    for (const ok of [
      `${FCM}1`,
      'https://updates.push.services.mozilla.com/wpush/v2/2',
      'https://web.push.apple.com/3',
      'https://wns2-bl2p.notify.windows.com/w/?token=4',
    ]) {
      s.clock.add(1000);
      expect((await me('/api/kamo/push/subscribe', { endpoint: ok })).status).toBe(200);
    }
    expect((await s.ctx.db.all('SELECT endpoint FROM kamo_push')).length).toBe(3);
    await s.as(B)('/api/kamo/push/unsubscribe', { endpoint: 'https://web.push.apple.com/3' });
    await me('/api/kamo/push/unsubscribe', { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/2' });
    expect((await s.ctx.db.all('SELECT endpoint FROM kamo_push')).length).toBe(2);
  });

  it('発走したレースを予想した人だけに、1回だけ送る。発走の前と、遅すぎるときは送らない', async () => {
    const s = await setup();
    await s.as(A)('/api/kamo/push/subscribe', { endpoint: `${FCM}a` });
    await s.as(B)('/api/kamo/push/subscribe', { endpoint: `${FCM}b` });
    await s.pick(A, RACE14);
    // 13時30分（発走の前）: 送らない
    expect(await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).toEqual({ sent: 0, gone: 0, failed: 0 });
    // 14時1分: 予想した A だけ
    s.clock.set(`${DAY}T14:01:00+09:00`);
    expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).sent).toBe(1);
    expect(s.sent.map((x) => x.url)).toEqual([`${FCM}a`]);
    // もう一度呼んでも、同じレースでは送らない
    expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).sent).toBe(0);
    // 15時のレースを予想していても、発走から PUSH_LATE_MIN 分をすぎたら送らない（古い知らせは出さない）
    await s.pick(B, `h:${DAY}:15`);
    s.clock.set(`${DAY}T15:00:00+09:00`);
    s.clock.add((PUSH_LATE_MIN + 1) * 60_000);
    expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).sent).toBe(0);
  });

  it('消えた送り先（410）は消す。失敗が5回続いた送り先も消す', async () => {
    const s = await setup();
    await s.as(A)('/api/kamo/push/subscribe', { endpoint: `${FCM}a` });
    await s.as(B)('/api/kamo/push/subscribe', { endpoint: `${FCM}b` });
    s.setStatus(410);
    await s.pick(A, RACE14);
    s.clock.set(`${DAY}T14:00:30+09:00`);
    expect(await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).toEqual({ sent: 0, gone: 1, failed: 0 });
    // 断られた（4xx。鍵の食い違いなど）が5回続いたら消す（一時的なエラーは数えない。D275）
    s.setStatus(403);
    for (let h = 15; h < 20; h++) {
      await s.pick(B, `h:${DAY}:${h}`);
      s.clock.set(`${DAY}T${h}:00:30+09:00`);
      expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).failed).toBe(1);
    }
    expect((await s.ctx.db.all('SELECT endpoint FROM kamo_push')).length).toBe(0);
  });

  it('VAPID の署名（ES256）は、公開鍵で確かめられる。宛先は送り先のサーバー', async () => {
    const s = await setup();
    await s.as(A)('/api/kamo/push/subscribe', { endpoint: `${FCM}sig` });
    await s.pick(A, RACE14);
    s.clock.set(`${DAY}T14:00:10+09:00`);
    await sendRaceStart(s.ctx, s.vapid, s.fetchFn);
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(s.sent[0]!.auth);
    expect(m).not.toBeNull();
    expect(m![2]).toBe(s.vapid!.publicKey);
    const [head, body, sig] = m![1]!.split('.') as [string, string, string];
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as { aud: string; sub: string };
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    expect(claims.sub).toBe('mailto:test@example.com');
    const key = await crypto.subtle.importKey('raw', new Uint8Array(fromB64url(s.vapid!.publicKey)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      new Uint8Array(fromB64url(sig)),
      new TextEncoder().encode(`${head}.${body}`),
    );
    expect(ok).toBe(true);
  });

  it('一時的なエラー（通信の失敗・429・5xx）は、送ったことにしないで次の分にもう一度送る。失敗の数にも入れない（D275）', async () => {
    const s = await setup();
    await s.as(A)('/api/kamo/push/subscribe', { endpoint: `${FCM}a` });
    await s.pick(A, RACE14);
    s.clock.set(`${DAY}T14:00:30+09:00`);
    s.setStatus(503);
    expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).failed).toBe(1);
    s.setStatus(201);
    s.clock.set(`${DAY}T14:01:30+09:00`);
    expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).sent).toBe(1);
    expect(await s.ctx.db.get('SELECT fails FROM kamo_push')).toEqual({ fails: 0 });
    // 送れたあとは、もう送らない
    expect((await sendRaceStart(s.ctx, s.vapid, s.fetchFn)).sent).toBe(0);
  });

  it('DB への問い合わせは、送る数によらず少ない（取り置き1回・結果の書きこみ1回。D275。D1 の1回の問い合わせの数の上限）', async () => {
    const s = await setup();
    const pids = Array.from({ length: 6 }, (_, i) => String(i).repeat(32));
    for (const p of pids) {
      await s.as(p)('/api/kamo/push/subscribe', { endpoint: `${FCM}${p.slice(0, 4)}` });
      await s.pick(p, RACE14);
    }
    s.clock.set(`${DAY}T14:00:30+09:00`);
    let calls = 0;
    const db = s.ctx.db;
    const counted: typeof db = {
      all: (...a) => (calls++, db.all(...a)),
      get: (...a) => (calls++, db.get(...a)),
      run: (...a) => (calls++, db.run(...a)),
      batch: (...a) => (calls++, db.batch(...a)),
    };
    s.setStatus(410);
    const rep = await sendRaceStart({ ...s.ctx, db: counted }, s.vapid, s.fetchFn);
    expect(rep.gone).toBe(6);
    expect(calls).toBeLessThanOrEqual(2);
  });

  it('形のおかしな鍵は使わない', () => {
    expect(vapidFrom('short', 'x', '', 'https://a')).toBeUndefined();
    expect(vapidFrom(undefined, undefined, '', 'https://a')).toBeUndefined();
  });
});
