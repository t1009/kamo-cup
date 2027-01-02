/**
 * 毎日の投稿の下書き（P2・D180）のテスト: 文の作り方と、管理の API・予告カードの絵。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { X_LIMIT, dailyPostText, xWeight, type DailyPostData } from '../src/core/dailypost.ts';

/** テスト用のサーバー。 */
function setup() {
  const { ctx } = makeCtx('2026-11-20T07:30:00+09:00');
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
  });
  return { app, ctx };
}

/** よくある日の数字（前の日に312人が遊び、まぼろしのカモが3羽）。 */
const busy: DailyPostData = {
  date: '2026-11-20',
  event: { name: '坂の町ウィーク', note: '坂の町コースが多い週。陸が得意なカモの出番' },
  going: 'omo',
  url: 'https://kamo.example/',
  yesterday: { date: '2026-11-19', players: 312, mabo: 3 },
};

describe('毎日の投稿の下書き（D180）', () => {
  it('文: 日付・今週のイベント・コース・呼びかけ・タグ・URL（X の1投稿に収まる）', () => {
    const t = dailyPostText(busy);
    expect(t).toContain('【KAMO CUP 11月20日】');
    expect(t).toContain('「坂の町ウィーク」');
    expect(t).toContain('コースは重');
    // 予想レースはしまってあるので、書かない（D349・D400・D465）
    expect(t).not.toContain('予想');
    expect(t).toContain('#KAMOCUP');
    expect(t.endsWith('https://kamo.example/')).toBe(true);
    // X に1本で貼れる長さ（日本語は1字2、URL は23で数えて280まで）
    expect(xWeight(t)).toBeLessThanOrEqual(X_LIMIT);
    expect(t).not.toContain('馬');
  });

  it('文: まぼろしのカモが出た日は、その数も載る。長いイベント名でも1投稿に収まる', () => {
    const t = dailyPostText(busy);
    expect(t).toContain('まぼろしのカモ（上位1%）は3羽');
    expect(xWeight(t)).toBeLessThanOrEqual(X_LIMIT);
    // 長いイベント名でも 280 を超えない
    const long = dailyPostText({ ...busy, event: { name: 'とても長い名前のイベントの週でございます', note: '' } });
    expect(xWeight(long)).toBeLessThanOrEqual(X_LIMIT);
  });

  it('X の重さの数え方: 日本語は2、英数字は1、URL は23', () => {
    expect(xWeight('あい')).toBe(4);
    expect(xWeight('ab')).toBe(2);
    expect(xWeight('https://kamo.example/very/long/path')).toBe(23);
  });

  it('文: 前の日にだれも遊んでいない日も作れる（前の日の行は出さない）', () => {
    const t = dailyPostText({ ...busy, yesterday: null });
    expect(t).toContain('今日の卵が届きました');
    expect(t).not.toContain('まぼろし');
  });

  it('管理の API: トークンがないとだめ。あれば文と予告カードの URL。日付は今日の前後1日まで', async () => {
    const s = setup();
    expect((await s.app.request('/api/admin/kamo/daily-post')).status).toBe(401);
    const res = await s.app.request('/api/admin/kamo/daily-post', { headers: { authorization: 'Bearer x' } });
    expect(res.status).toBe(200);
    const j = (await res.json()) as { date: string; text: string; image: string };
    expect(j.date).toBe('2026-11-20');
    expect(j.text).toContain('【KAMO CUP 11月20日】');
    expect(j.text).toContain('https://kamo.example/');
    expect(j.image).toBe('https://kamo.example/og/d/2026-11-20.png');
    expect((await s.app.request('/api/admin/kamo/daily-post?date=2026-12-01', { headers: { authorization: 'Bearer x' } })).status).toBe(400);
  });

  it('予告カードの絵: 1200×630 の PNG。先の日は 404', async () => {
    const s = setup();
    const png = await s.app.request('/og/d/2026-11-20.png');
    expect(png.status).toBe(200);
    expect(png.headers.get('content-type')).toBe('image/png');
    const v = new DataView(await png.arrayBuffer());
    expect(v.getUint32(16)).toBe(1200);
    expect(v.getUint32(20)).toBe(630);
    expect((await s.app.request('/og/d/2026-12-01.png')).status).toBe(404);
  });
});
