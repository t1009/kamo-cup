/**
 * Google・LINE でログイン（D120。持ち主の「自分の残したデータは持っておきたい」→ ログインを選んだ）。
 * 登録なしで遊べるのはそのまま。あとから「Google とつなぐ」「LINE とつなぐ」で、いまのプレイヤーにアカウントを結びつける。
 * ほかの端末で同じアカウントでログインすると、結びついたプレイヤー（記録・カード・シーズン）に切りかわる。
 *
 * - OpenID Connect の認可コードフロー＋PKCE（S256）。スコープは openid だけ（名前・メール・写真は受け取らない）。残すのは提供元の番号（sub）だけ。
 * - ID トークンは、トークン窓口から TLS で直接受け取るので、署名の検証のかわりに iss・aud・exp を確かめる（OpenID Connect Core 3.1.3.7）。
 * - キー（client ID・secret）は環境変数（GOOGLE_CLIENT_ID・GOOGLE_CLIENT_SECRET・LINE_CHANNEL_ID・LINE_CHANNEL_SECRET・X_CLIENT_ID・X_CLIENT_SECRET）。ないあいだは、その提供元のボタンを出さない。
 * - X（D246）は OpenID Connect ではないので、アクセストークンで「自分」の窓口（/2/users/me）を1回呼び、アカウントの番号（id）だけを受け取る。
 *   スコープは X が求めるいちばん小さいもの（tweet.read users.read）。名前・ユーザー名は受け取っても残さない。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { BASE64_BLOCK } from './encoding.ts';
import { SECOND_MS } from './time.ts';

export type Provider = 'google' | 'line' | 'x';
export const PROVIDERS: readonly Provider[] = ['google', 'line', 'x'];

/** 提供元ごとのキー（環境変数から）。 */
export interface OAuthKeys {
  clientId: string;
  clientSecret: string;
}

/** 提供元ごとの窓口。 */
const ENDPOINTS: Record<Provider, { authorize: string; token: string; issuers: readonly string[]; scope: string; extra: Record<string, string> }> = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
    scope: 'openid',
    extra: { prompt: 'select_account' },
  },
  line: {
    authorize: 'https://access.line.me/oauth2/v2.1/authorize',
    token: 'https://api.line.me/oauth2/v2.1/token',
    issuers: ['https://access.line.me'],
    scope: 'openid',
    extra: {},
  },
  // X（D246）: ID トークンはない。トークンのあと、ME で番号を受け取る
  x: {
    authorize: 'https://x.com/i/oauth2/authorize',
    token: 'https://api.x.com/2/oauth2/token',
    issuers: [],
    scope: 'tweet.read users.read',
    extra: {},
  },
};
/** X の「自分」の窓口（アカウントの番号を受け取る）。 */
const X_ME = 'https://api.x.com/2/users/me';

/** 送られた文字が提供元の名前か。 */
export const isProvider = (x: string): x is Provider => (PROVIDERS as readonly string[]).includes(x);

/** バイト列を URL に使える base64（+ を -、/ を _ に。末尾の = は外す）にする。 */
const b64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** でたらめな文字（state・code_verifier）。 */
export function randomToken(n = 32): string {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b64url(b);
}

/** PKCE の code_challenge（S256）。 */
export async function codeChallenge(verifier: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

/** ログインの画面（提供元）の URL。 */
export function authorizeUrl(p: Provider, keys: OAuthKeys, redirectUri: string, state: string, challenge: string): string {
  const e = ENDPOINTS[p];
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: keys.clientId,
    redirect_uri: redirectUri,
    scope: e.scope,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    ...e.extra,
  });
  return `${e.authorize}?${q.toString()}`;
}

/** ID トークンの中身（署名は見ない。上の説明のとおり）。 */
function idTokenClaims(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) throw new GameError('ログインに失敗しました');
  const json = atob(part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((BASE64_BLOCK - (part.length % BASE64_BLOCK)) % BASE64_BLOCK));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(json, (ch) => ch.charCodeAt(0)))) as Record<string, unknown>;
}

/**
 * 認可コードを ID トークンに換え、提供元の番号（sub）を返す。
 * @param fetchFn テストでは差しかえる
 */
export async function exchangeCode(
  p: Provider,
  keys: OAuthKeys,
  code: string,
  verifier: string,
  redirectUri: string,
  now: number,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  if (p === 'x') return exchangeX(keys, code, verifier, redirectUri, fetchFn);
  const res = await fetchFn(ENDPOINTS[p].token, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: keys.clientId,
      client_secret: keys.clientSecret,
      code_verifier: verifier,
    }).toString(),
  });
  if (!res.ok) throw new GameError('ログインに失敗しました');
  const body = (await res.json()) as { id_token?: unknown };
  if (typeof body.id_token !== 'string') throw new GameError('ログインに失敗しました');
  const c = idTokenClaims(body.id_token);
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (
    !ENDPOINTS[p].issuers.includes(String(c.iss)) ||
    !aud.includes(keys.clientId) ||
    typeof c.exp !== 'number' ||
    c.exp * SECOND_MS < now ||
    typeof c.sub !== 'string' ||
    !c.sub
  ) {
    throw new GameError('ログインに失敗しました');
  }
  return c.sub;
}

/**
 * X（D246）: 認可コードをアクセストークンに換え（キーは Basic で送る。秘密のキーを本文には入れない）、「自分」の窓口でアカウントの番号を受け取る。
 */
async function exchangeX(keys: OAuthKeys, code: string, verifier: string, redirectUri: string, fetchFn: typeof fetch): Promise<string> {
  const res = await fetchFn(ENDPOINTS.x.token, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${btoa(`${keys.clientId}:${keys.clientSecret}`)}` },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: keys.clientId,
      code_verifier: verifier,
    }).toString(),
  });
  if (!res.ok) throw new GameError('ログインに失敗しました');
  const tok = (await res.json()) as { access_token?: unknown };
  if (typeof tok.access_token !== 'string' || !tok.access_token) throw new GameError('ログインに失敗しました');
  const me = await fetchFn(X_ME, { headers: { authorization: `Bearer ${tok.access_token}` } });
  if (!me.ok) throw new GameError('ログインに失敗しました');
  const id = ((await me.json()) as { data?: { id?: unknown } }).data?.id;
  if (typeof id !== 'string' || !id) throw new GameError('ログインに失敗しました');
  return id;
}

/**
 * アカウントとプレイヤーを結ぶ。すでにほかのプレイヤーに結びついていれば、そのプレイヤーに切りかえる（ほかの端末からのログイン）。
 * @returns 使うプレイヤーと、切りかえたか
 */
export async function linkAccount(ctx: GameCtx, p: Provider, sub: string, currentPid: string): Promise<{ playerId: string; switched: boolean }> {
  const row = await ctx.db.get<{ player_id: string }>('SELECT player_id FROM kamo_account WHERE provider = ? AND sub = ?', p, sub);
  if (row) return { playerId: row.player_id, switched: row.player_id !== currentPid };
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_account (provider, sub, player_id, created_at) VALUES (?, ?, ?, ?)',
    p,
    sub,
    currentPid,
    new Date(ctx.now()).toISOString(),
  );
  return { playerId: currentPid, switched: false };
}

/** そのプレイヤーがつないでいる提供元。 */
export async function linkedProviders(ctx: GameCtx, playerId: string): Promise<Provider[]> {
  const rows = await ctx.db.all<{ provider: string }>('SELECT provider FROM kamo_account WHERE player_id = ?', playerId);
  return rows.map((r) => r.provider).filter(isProvider);
}
