/**
 * ベータの席（D184）と、ひとことを送る（D185）のテスト。
 * 先着の席・満席・同じ回線の上限・満席の人は今日の卵を走れない・席の人の実績、ひとことの長さと回数と管理の API。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { FEEDBACK_PER_DAY } from '../src/server/kamofeedback.ts';

/** テスト用のサーバー（ベータの席の数を渡せる）。 */
function setup(betaSeats?: number) {
  const { ctx } = makeCtx('2026-11-20T10:00:00+09:00');
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: async (raw) => new Uint8Array(deflateSync(raw)),
    duckHtml: async () => '<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>',
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
    rateLimitPerMin: 1000,
    ...(betaSeats ? { betaSeats, snsUrl: 'https://sns.example/kamo' } : {}),
  });
  return { app, ctx };
}

/** 1つのブラウザのふり（ip ごと）。cookie を引き継いで送り、状態と JSON を返す。 */
function browser(app: ReturnType<typeof setup>['app'], ip: string) {
  let cookie = '';
  return async <T = Record<string, unknown>>(path: string, body?: unknown): Promise<{ status: number; json: T }> => {
    const res = await app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-test-ip': ip, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return { status: res.status, json: (await res.json().catch(() => null)) as T };
  };
}

interface Beta {
  seats: number;
  taken: number;
  mine: number | null;
}

describe('ベータの席（D184）', () => {
  it('席の数がなければ、席はない（だれでも遊べる）', async () => {
    const a = browser(setup().app, '203.0.113.5');
    const me = await a<{ beta: Beta | null }>('/api/kamo/me');
    expect(me.json.beta).toBeNull();
  });

  it('先着で席をとり、満席になると断る。席の番号はとった順', async () => {
    const s = setup(2);
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    const c = browser(s.app, '192.0.2.9');
    expect((await a<{ beta: Beta; sns: string }>('/api/kamo/me')).json).toMatchObject({
      beta: { seats: 2, taken: 0, mine: null },
      sns: 'https://sns.example/kamo',
    });
    expect((await a<Beta>('/api/kamo/beta/claim', {})).json).toEqual({ seats: 2, taken: 1, mine: 1 });
    // 2回とっても、席は1つのまま
    expect((await a<Beta>('/api/kamo/beta/claim', {})).json.mine).toBe(1);
    expect((await b<Beta>('/api/kamo/beta/claim', {})).json).toEqual({ seats: 2, taken: 2, mine: 2 });
    const full = await c<{ error: string }>('/api/kamo/beta/claim', {});
    expect(full.status).toBe(409);
    expect(full.json.error).toContain('満席');
    // 満席の人は、今日の卵を走れない（画面を通らずに送っても）
    expect((await c('/api/kamo/season/turn', { week: '2026-11-20', name: 'カモ', turn: {} })).status).toBe(409);
    expect((await c<{ beta: Beta }>('/api/kamo/me')).json.beta).toEqual({ seats: 2, taken: 2, mine: null });
  });

  it('1つの回線からとれる席は2つまで', async () => {
    const s = setup(10);
    const ip = '203.0.113.5';
    for (let k = 0; k < 2; k++) expect((await browser(s.app, ip)('/api/kamo/beta/claim', {})).status).toBe(200);
    const third = await browser(s.app, ip)<{ error: string }>('/api/kamo/beta/claim', {});
    expect(third.status).toBe(409);
    expect(third.json.error).toContain('回線');
  });

  it('席の人には、実績「はじまりのカモ使い」', async () => {
    const s = setup(5);
    const a = browser(s.app, '203.0.113.5');
    await a('/api/kamo/beta/claim', {});
    const t = await a<{ titles: Array<{ id: string; earned: boolean }> }>('/api/kamo/titles');
    expect(t.json.titles.find((x) => x.id === 'beta')?.earned).toBe(true);
    const other = browser(s.app, '198.51.100.7');
    const t2 = await other<{ titles: Array<{ id: string; earned: boolean }> }>('/api/kamo/titles');
    expect(t2.json.titles.find((x) => x.id === 'beta')?.earned).toBe(false);
  });
});

describe('ひとことを送る（D185）', () => {
  it('送れて、運営が管理の API で読める。空・長すぎ・1日の回数を超えるのは断る', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    expect((await a('/api/kamo/feedback', { text: '  ' })).status).toBe(400);
    expect((await a('/api/kamo/feedback', { text: 'あ'.repeat(501) })).status).toBe(400);
    expect((await a('/api/kamo/feedback', { text: '1戦目が分かりやすかった', screen: '今日の1戦目' })).status).toBe(200);
    for (let k = 1; k < FEEDBACK_PER_DAY; k++) expect((await a('/api/kamo/feedback', { text: `${k}回目` })).status).toBe(200);
    expect((await a('/api/kamo/feedback', { text: 'もう1回' })).status).toBe(429);
    expect((await s.app.request('/api/admin/kamo/feedback')).status).toBe(401);
    const res = await s.app.request('/api/admin/kamo/feedback?days=7', { headers: { authorization: 'Bearer x' } });
    const rows = (await res.json()) as Array<{ text: string; screen: string; who: string }>;
    expect(rows.length).toBe(FEEDBACK_PER_DAY);
    expect(rows.at(-1)).toMatchObject({ text: '1戦目が分かりやすかった', screen: '今日の1戦目' });
    expect(rows[0]!.who).toHaveLength(6);
  });
});
