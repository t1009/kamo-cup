/**
 * 予想レースの入口を外したあとの画面（D400。持ち主の「予想するがそもそも要らない気がするね」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { moodChangeHtml } from '../src/web/duck/status.ts';
import { pageHtml } from '../src/web/duck/pages.ts';

describe('遊び方（D400）', () => {
  it('予想レースの章がない。日本語も英語も', () => {
    expect(pageHtml('how', '', '', false)).not.toMatch(/<h2>[^<]*予想/);
    expect(pageHtml('how', '', '', true)).not.toMatch(/<h2>[^<]*Prediction|"Pick" appears/);
  });
});

describe('走ったあとのやる気（D400）', () => {
  it('上がった・下がった・そのまま、を印で言う。わけがあれば書く', () => {
    expect(moodChangeHtml(0, { m: 1, note: '勝って、うれしそう' })).toMatch(/mot-change up.*UP!.*勝って、うれしそう/s);
    expect(moodChangeHtml(1, { m: 0, note: null })).toMatch(/mot-change down.*<svg/s);
    expect(moodChangeHtml(0, { m: 0, note: null })).not.toContain('mot-change');
    expect(moodChangeHtml(0, { m: 0, note: null })).not.toContain('mot-note');
  });
});
