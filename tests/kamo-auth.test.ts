/**
 * Google・LINE でログイン（D120）のテスト。提供元のトークン窓口は差しかえる（外へは通信しない）。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';

const CLIENT = 'test-client.apps.googleusercontent.com';

/** JSON を base64url にする（ID トークンの部品を作る）。 */
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
/** 提供元が返す ID トークン（署名はテストでは見ない）。 */
const idToken = (claims: Record<string, unknown>) => `${b64({ alg: 'RS256' })}.${b64(claims)}.sig`;

/** テスト用のサーバー。ログインの提供元への問い合わせは、claims で中身を決めるにせものに置きかえる。 */
function setup(claims: (code: string) => Record<string, unknown>) {
  const { ctx, clock } = makeCtx('2026-11-13T10:00:00+09:00');
  const calls: { url: string; body: string }[] = [];
  const fetchFn = ((url: string | URL | Request, init?: RequestInit) => {
    const sent = init?.body;
    const body = sent instanceof URLSearchParams ? sent.toString() : typeof sent === 'string' ? sent : '';
    calls.push({ url: typeof url === 'string' ? url : url instanceof URL ? url.href : url.url, body });
    const code = new URLSearchParams(body).get('code') ?? '';
    if (code === 'bad') return Promise.resolve(new Response('{}', { status: 400 }));
    return Promise.resolve(new Response(JSON.stringify({ id_token: idToken(claims(code)) }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }) as typeof fetch;
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    oauth: { google: { clientId: CLIENT, clientSecret: 'secret' } },
    fetchFn,
  });
  return { app, ctx, clock, calls };
}

/** cookie をいくつも持てるブラウザ。 */
function browser(app: ReturnType<typeof setup>['app']) {
  const jar = new Map<string, string>();
  return async (path: string) => {
    const res = await app.request(path, { headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, redirect: 'manual' });
    for (const sc of res.headers.getSetCookie()) {
      const [kv] = sc.split(';');
      const [k, v] = kv!.split('=');
      if (/Max-Age=0/i.test(sc) || v === '') jar.delete(k!);
      else jar.set(k!, v!);
    }
    return { res, jar };
  };
}

/** ログインを最後まで（提供元の画面は飛ばして、戻ってくるところから）。 */
async function login(b: ReturnType<typeof browser>, code: string, state?: string) {
  const start = await b('/auth/google/start');
  expect(start.res.status).toBe(302);
  const loc = new URL(start.res.headers.get('location')!);
  return b(`/auth/google/callback?code=${code}&state=${state ?? loc.searchParams.get('state')}`);
}

describe('Google・LINE でログイン（D120）', () => {
  it('キーのある提供元だけボタンが出る。ログインの画面は PKCE つき・openid だけ', async () => {
    const s = setup(() => ({}));
    const b = browser(s.app);
    const me = (await (await b('/api/kamo/me')).res.json()) as { login: { providers: string[]; linked: string[] } };
    expect(me.login).toEqual({ providers: ['google'], linked: [] });
    expect((await b('/auth/line/start')).res.status).toBe(404);
    const start = await b('/auth/google/start');
    const loc = new URL(start.res.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(loc.searchParams.get('client_id')).toBe(CLIENT);
    expect(loc.searchParams.get('scope')).toBe('openid');
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
    expect(loc.searchParams.get('redirect_uri')).toBe('https://kamo.example/auth/google/callback');
    expect(start.jar.has('kc_oauth')).toBe(true);
  });

  it('つなぐと、ほかの端末で同じアカウントでログインしたとき、同じプレイヤー（記録）に切りかわる', async () => {
    const s = setup(() => ({ iss: 'https://accounts.google.com', aud: CLIENT, exp: Date.parse('2026-11-13T11:00:00+09:00') / 1000, sub: 'g-123' }));
    const a = browser(s.app);
    await a('/api/kamo/me');
    const r1 = await login(a, 'ok');
    expect(r1.res.headers.get('location')).toBe('/duck.html?account=linked&via=google');
    const pidA = r1.jar.get('kc_pid');
    expect(((await (await a('/api/kamo/me')).res.json()) as { login: { linked: string[] } }).login.linked).toEqual(['google']);
    // トークン窓口へは、認可コードと PKCE の鍵と secret を送った
    expect(s.calls[0]!.url).toBe('https://oauth2.googleapis.com/token');
    expect(new URLSearchParams(s.calls[0]!.body).get('code_verifier')).toBeTruthy();
    // ほかの端末
    const b = browser(s.app);
    await b('/api/kamo/me');
    expect(b).not.toBe(a);
    const r2 = await login(b, 'ok');
    expect(r2.res.headers.get('location')).toBe('/duck.html?account=switched&via=google');
    expect(r2.jar.get('kc_pid')).toBe(pidA);
  });

  it('state がちがう・トークンがだめ・期限切れ・ほかのアプリ向けのトークンは、つながない', async () => {
    const now = Date.parse('2026-11-13T10:00:00+09:00') / 1000;
    const s = setup((code) => ({
      iss: 'https://accounts.google.com',
      aud: code === 'other' ? 'someone-else' : CLIENT,
      exp: code === 'old' ? now - 60 : now + 600,
      sub: 'g-9',
    }));
    const b = browser(s.app);
    await b('/api/kamo/me');
    for (const [code, state] of [
      ['ok', 'wrong'],
      ['bad', undefined],
      ['old', undefined],
      ['other', undefined],
    ] as const) {
      const r = await login(b, code, state);
      expect(r.res.headers.get('location')).toBe('/duck.html?account=error');
    }
    expect(((await (await b('/api/kamo/me')).res.json()) as { login: { linked: string[] } }).login.linked).toEqual([]);
  });
});
