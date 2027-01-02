/**
 * ひとことを送る（D185）のテスト。ひとことの長さと回数と管理の API。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx as makeContext, type Reply } from './helpers.ts';
import { FEEDBACK_PER_DAY } from '../src/server/kamofeedback.ts';

/** テスト用のサーバー。 */
function setup() {
  const { ctx } = makeContext('2026-11-20T10:00:00+09:00');
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
    rateLimitPerMin: 1000,
  });
  return { app, ctx };
}

/** 1つのブラウザのふり（ip ごと）。cookie を引き継いで送り、状態と JSON を返す。 */
function browser(app: ReturnType<typeof setup>['app'], ip: string) {
  let cookie = '';
  return async <T = Record<string, unknown>>(path: string, body?: unknown): Promise<Reply<T>> => {
    const response = await app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-test-ip': ip, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = response.headers.get('set-cookie');
    if (set) cookie = set.split(';', 1)[0]!;
    return { status: response.status, json: (await response.json().catch(() => null)) as T };
  };
}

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
    const response = await s.app.request('/api/admin/kamo/feedback?days=7', { headers: { authorization: 'Bearer x' } });
    const rows = (await response.json()) as { text: string; screen: string; who: string }[];
    expect(rows).toHaveLength(FEEDBACK_PER_DAY);
    expect(rows.at(-1)).toMatchObject({ text: '1戦目が分かりやすかった', screen: '今日の1戦目' });
    expect(rows[0]!.who).toHaveLength(6);
  });
});
