/**
 * X でログイン（D246）のテスト。持ち主の「Xログインも作ってください」。
 * X は ID トークンを出さないので、トークン窓口でアクセストークンを受け取り、「自分」の窓口（/2/users/me）でアカウントの番号だけを受け取る。
 * 名前・ユーザー名は残さない。スコープは X が求めるいちばん小さいもの（tweet.read users.read。投稿の権限は求めない）。外へは通信しない（窓口は差しかえる）。
 */
import { describe, expect, it } from 'vitest';
import { authorizeUrl, exchangeCode } from '../src/server/auth.ts';

const KEYS = { clientId: 'x-client', clientSecret: 'x-secret' };
const REDIRECT = 'https://kamo.example/auth/x/callback';

/** X の窓口のにせもの。token で受け取った中身と、users/me で送られた鍵を覚える。 */
function fakeX(opts: { tokenOk?: boolean; meId?: string | null } = {}) {
  const seen: { tokenAuth: string | null; tokenBody: string; meAuth: string | null } = { tokenAuth: null, tokenBody: '', meAuth: null };
  const fetchFn = ((url: string | URL | Request, init?: RequestInit) => {
    const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
    const h = new Headers(init?.headers);
    if (u === 'https://api.x.com/2/oauth2/token') {
      seen.tokenAuth = h.get('authorization');
      seen.tokenBody = typeof init?.body === 'string' ? init.body : '';
      if (opts.tokenOk === false) return Promise.resolve(new Response('{}', { status: 400 }));
      return Promise.resolve(new Response(JSON.stringify({ access_token: 'AT', token_type: 'bearer' }), { status: 200 }));
    }
    if (u === 'https://api.x.com/2/users/me') {
      seen.meAuth = h.get('authorization');
      const id = opts.meId === undefined ? '1234567890' : opts.meId;
      return Promise.resolve(new Response(JSON.stringify(id ? { data: { id, name: 'カモ', username: 'kamo' } } : {}), { status: 200 }));
    }
    return Promise.resolve(new Response('not found', { status: 404 }));
  }) as typeof fetch;
  return { fetchFn, seen };
}

describe('X でログイン（D246）', () => {
  it('ログインの画面は x.com・PKCE つき・tweet.read users.read だけ', () => {
    const u = new URL(authorizeUrl('x', KEYS, REDIRECT, 'st', 'ch'));
    expect(u.origin + u.pathname).toBe('https://x.com/i/oauth2/authorize');
    expect(u.searchParams.get('scope')).toBe('tweet.read users.read');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('client_id')).toBe('x-client');
    expect(u.searchParams.get('redirect_uri')).toBe(REDIRECT);
  });

  it('トークン窓口へは Basic のキーで送り、users/me でアカウントの番号だけを受け取る', async () => {
    const { fetchFn, seen } = fakeX();
    const sub = await exchangeCode('x', KEYS, 'CODE', 'VERIFIER', REDIRECT, Date.now(), fetchFn);
    expect(sub).toBe('1234567890');
    expect(seen.tokenAuth).toBe(`Basic ${btoa('x-client:x-secret')}`);
    const body = new URLSearchParams(seen.tokenBody);
    expect(body.get('code')).toBe('CODE');
    expect(body.get('code_verifier')).toBe('VERIFIER');
    expect(body.get('client_secret')).toBeNull();
    expect(seen.meAuth).toBe('Bearer AT');
  });

  it('窓口が失敗したり、番号が返ってこなければ、ログインに失敗する', async () => {
    await expect(exchangeCode('x', KEYS, 'CODE', 'V', REDIRECT, Date.now(), fakeX({ tokenOk: false }).fetchFn)).rejects.toThrow('ログインに失敗しました');
    await expect(exchangeCode('x', KEYS, 'CODE', 'V', REDIRECT, Date.now(), fakeX({ meId: null }).fetchFn)).rejects.toThrow('ログインに失敗しました');
  });
});
