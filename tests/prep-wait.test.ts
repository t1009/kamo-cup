/**
 * 札を選んでから作戦の画面までの待ち時間のテスト（D449）: 毎回7秒ほど待たせていたので、ふつうの日は2秒まで。うれしい知らせのある日だけ、読める分のばす。
 */
import { describe, expect, it } from 'vitest';
import { prepWait } from '../src/web/duck/timing.ts';

describe('札を選んだあとの待ち時間', () => {
  it('ふつうの日は、練習とごはんで2秒まで', () => {
    const { train, meal, news } = prepWait(true, false);
    expect(train + meal + news).toBeLessThanOrEqual(2000);
    expect(Math.min(train, meal)).toBeGreaterThanOrEqual(700);
  });
  it('うれしい知らせのある日は、読めるように1秒より長くのばす', () => {
    expect(prepWait(true, true).news).toBeGreaterThan(1000);
  });
  it('前の決まりの日（自分で選ぶ）は、前のまま', () => {
    expect(prepWait(false, false)).toEqual({ train: 1500, meal: 1500, news: 500 });
  });
});
