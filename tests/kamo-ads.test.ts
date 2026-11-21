/**
 * 区切りの広告（D223）のサーバーのテスト。持ち主の「未勝利脱出したら広告で次戦に行く。が一番いい」。
 * 広告の出し方は環境変数 KAMO_ADS（off／placeholder）で決め、/api/kamo/me で画面に知らせる。
 * 本物の広告（広告の会社との契約）はまだないので、ふだんは数秒の仮の枠（placeholder）。止めたいときは off。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp, parseAdsMode, type AppDeps } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';

/** テスト用のサーバー（広告の出し方を渡せる）。 */
function setup(adsMode?: AppDeps['adsMode']) {
  const { ctx } = makeCtx('2026-11-23T10:00:00+09:00');
  return createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 1000,
    ...(adsMode ? { adsMode } : {}),
  });
}

/** /api/kamo/me の広告の出し方。 */
async function adsOf(app: ReturnType<typeof setup>): Promise<unknown> {
  const res = await app.request('/api/kamo/me');
  return ((await res.json()) as { ads?: unknown }).ads;
}

describe('区切りの広告（D223）', () => {
  it('決めていなければ、仮の枠（placeholder）', async () => {
    expect(await adsOf(setup())).toBe('placeholder');
  });

  it('off なら出さない', async () => {
    expect(await adsOf(setup('off'))).toBe('off');
  });

  it('環境変数の読み方: なし・空・placeholder は仮の枠、off は出さない。知らない値は出さない（まちがえて本物のつもりの値を入れても、仮の枠を出さない）', () => {
    expect(parseAdsMode(undefined)).toBe('placeholder');
    expect(parseAdsMode('')).toBe('placeholder');
    expect(parseAdsMode('placeholder')).toBe('placeholder');
    expect(parseAdsMode('off')).toBe('off');
    expect(parseAdsMode('google')).toBe('off');
  });
});
