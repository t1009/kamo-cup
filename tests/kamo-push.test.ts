/**
 * 毎晩の通知（D148）のテスト。送り先はブラウザの会社の通知サーバーだけ・1人3つまで・送る時間の中だけ・1晩1回・
 * 消えた送り先（410）は消す・VAPID の署名が公開鍵で確かめられる。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { fromB64url, inPushWindow, sendTonight, toB64url, vapidFrom, type Vapid } from '../src/server/kamopush.ts';
import { makeCtx } from './helpers.ts';

const DAY = '2026-11-10';
const FCM = 'https://fcm.googleapis.com/fcm/send/';

/** テスト用の VAPID の鍵を作る。 */
async function makeVapid(): Promise<Vapid> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = toB64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const d = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!;
  return vapidFrom(pub, d, 'mailto:test@example.com', 'https://kamo.example')!;
}

/** テスト用のサーバー。通知の送り先はにせもので、送った先を記録する（withKey が false なら鍵なし）。 */
async function setup(withKey = true) {
  const { ctx, clock } = makeCtx(`${DAY}T12:00:00+09:00`);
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
  return { app, ctx, clock, vapid, sent, fetchFn, as, setStatus: (s: number) => (status = s) };
}

describe('毎晩の通知（D148）', () => {
  it('鍵がなければ、公開鍵は null で、送り先も受け付けない', async () => {
    const s = await setup(false);
    const me = s.as('a'.repeat(32));
    expect(await (await me('/api/kamo/push')).json()).toEqual({ key: null });
    expect((await me('/api/kamo/push/subscribe', { endpoint: `${FCM}abc` })).status).toBe(404);
  });

  it('送り先はブラウザの会社の通知サーバー（https）だけ。1人3つまで、古いものから消える', async () => {
    const s = await setup();
    const me = s.as('a'.repeat(32));
    expect(((await (await me('/api/kamo/push')).json()) as { key: string }).key).toBe(s.vapid!.publicKey);
    for (const bad of [
      'http://fcm.googleapis.com/x',
      'https://evil.example/x',
      'https://127.0.0.1/x',
      'not a url',
      'https://fcm.googleapis.com.evil.example/x',
    ]) {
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
    const rows = await s.ctx.db.all<{ endpoint: string }>('SELECT endpoint FROM kamo_push ORDER BY created_at');
    expect(rows.map((r) => r.endpoint)).toEqual([
      'https://updates.push.services.mozilla.com/wpush/v2/2',
      'https://web.push.apple.com/3',
      'https://wns2-bl2p.notify.windows.com/w/?token=4',
    ]);
    // やめると消える（ほかの人の送り先は消せない）
    await s.as('b'.repeat(32))('/api/kamo/push/unsubscribe', { endpoint: 'https://web.push.apple.com/3' });
    await me('/api/kamo/push/unsubscribe', { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/2' });
    expect((await s.ctx.db.all('SELECT endpoint FROM kamo_push')).length).toBe(2);
  });

  it('送る時間（20時10分〜20時29分）の中だけ、1晩1回。410 の送り先は消す', async () => {
    const s = await setup();
    for (let i = 0; i < 3; i++) await s.as(String(i).repeat(32))('/api/kamo/push/subscribe', { endpoint: `${FCM}${i}` });
    expect(inPushWindow(Date.parse(`${DAY}T20:09:59+09:00`))).toBe(false);
    expect(inPushWindow(Date.parse(`${DAY}T20:10:00+09:00`))).toBe(true);
    expect(inPushWindow(Date.parse(`${DAY}T20:30:00+09:00`))).toBe(false);
    // 昼は送らない
    expect(await sendTonight(s.ctx, s.vapid, s.fetchFn)).toEqual({ sent: 0, gone: 0, failed: 0 });
    // 20時10分: 2件ずつ送る
    s.clock.set(`${DAY}T20:10:00+09:00`);
    expect((await sendTonight(s.ctx, s.vapid, s.fetchFn, { max: 2 })).sent).toBe(2);
    s.setStatus(410);
    expect(await sendTonight(s.ctx, s.vapid, s.fetchFn, { max: 2 })).toEqual({ sent: 0, gone: 1, failed: 0 });
    // もう今夜は送らない
    expect(await sendTonight(s.ctx, s.vapid, s.fetchFn)).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect((await s.ctx.db.all('SELECT endpoint FROM kamo_push')).length).toBe(2);
    // 次の夜はまた送る
    s.setStatus(201);
    s.clock.set('2026-11-11T20:15:00+09:00');
    expect((await sendTonight(s.ctx, s.vapid, s.fetchFn)).sent).toBe(2);
    expect(s.sent.length).toBe(5);
  });

  it('失敗が5回続いた送り先は消す。管理用の「今すぐ送る」は時間の外でも送る', async () => {
    const s = await setup();
    await s.as('a'.repeat(32))('/api/kamo/push/subscribe', { endpoint: `${FCM}x` });
    s.setStatus(500);
    for (let d = 10; d < 15; d++) {
      s.clock.set(`2026-11-${d}T20:20:00+09:00`);
      expect((await sendTonight(s.ctx, s.vapid, s.fetchFn)).failed).toBe(1);
    }
    expect((await s.ctx.db.all('SELECT endpoint FROM kamo_push')).length).toBe(0);
    s.setStatus(201);
    await s.as('a'.repeat(32))('/api/kamo/push/subscribe', { endpoint: `${FCM}y` });
    s.clock.set('2026-11-20T09:00:00+09:00');
    expect((await s.app.request('/api/admin/kamo/push/send', { method: 'POST' })).status).toBe(401);
    const r = await s.app.request('/api/admin/kamo/push/send', { method: 'POST', headers: { authorization: 'Bearer x' } });
    expect(await r.json()).toEqual({ sent: 1, gone: 0, failed: 0 });
  });

  it('VAPID の署名（ES256）は、公開鍵で確かめられる。宛先は送り先のサーバー', async () => {
    const s = await setup();
    await s.as('a'.repeat(32))('/api/kamo/push/subscribe', { endpoint: `${FCM}sig` });
    s.clock.set(`${DAY}T20:20:00+09:00`);
    await sendTonight(s.ctx, s.vapid, s.fetchFn);
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(s.sent[0]!.auth);
    expect(m).not.toBeNull();
    expect(m![2]).toBe(s.vapid!.publicKey);
    const [head, body, sig] = m![1]!.split('.') as [string, string, string];
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as { aud: string; exp: number; sub: string };
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    expect(claims.sub).toBe('mailto:test@example.com');
    expect(claims.exp).toBe(Math.floor(Date.parse(`${DAY}T20:20:00+09:00`) / 1000) + 12 * 3600);
    const key = await crypto.subtle.importKey('raw', fromB64url(s.vapid!.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64url(sig), new TextEncoder().encode(`${head}.${body}`));
    expect(ok).toBe(true);
  });

  it('形のおかしな鍵は使わない', () => {
    expect(vapidFrom('short', 'x', '', 'https://a')).toBeUndefined();
    expect(vapidFrom(undefined, undefined, '', 'https://a')).toBeUndefined();
  });
});

describe('通知を1回に送る数（D148）', () => {
  it('環境変数の値は 1〜900。おかしな値は既定の40', async () => {
    const { pushBatchFrom } = await import('../src/server/kamopush.ts');
    expect(pushBatchFrom(undefined)).toBe(40);
    expect(pushBatchFrom('abc')).toBe(40);
    expect(pushBatchFrom('0')).toBe(40);
    expect(pushBatchFrom('400')).toBe(400);
    expect(pushBatchFrom('99999')).toBe(900);
  });
});
