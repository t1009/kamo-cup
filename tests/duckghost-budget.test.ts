/**
 * ゴーストとの比べを、走らせたレースの数で区切る（D284）のテスト。
 * 2026-11-23、引退の記録（POST /api/kamo/run）に本番で23秒（CPU 21秒）かかり、画面の待ち時間（10秒）を過ぎて
 * 「記録できませんでした」と出た。500羽のゴーストを最後まで走らせると、1羽が8〜10戦するため。
 */
import { describe, expect, it } from 'vitest';
import { GHOST_RACE_BUDGET, GHOST_TRIALS_MIN, ghostCareer, ghostRank, ghostsBetter, newCareer, type Career } from '../src/core/duckrace.ts';

/** 自分のカモ（引退したことにする）。 */
const mine = (date: string): Career => ({
  ...newCareer(date, 'gb', 0),
  stage: 'retired',
  races: [{ stage: 'maiden', place: 3, training: 'run', splits: [1, 1, 1] }],
});

describe('ゴーストとの比べを、走らせたレースの数で区切る（D284）', () => {
  it('少なくとも100羽（上位1% を出せる数）と比べ、500羽までは走らせない。比べた数も返す', () => {
    const c = mine('2026-11-23');
    const { trials } = ghostRank(c);
    expect(trials).toBeGreaterThanOrEqual(GHOST_TRIALS_MIN);
    expect(trials).toBeLessThan(500);
  });

  it('現役生活が短いゴーストなら、走らせたレースの数が予算に届くまで比べる（最後の1羽の分だけこえる）', () => {
    const c = mine('2026-11-23');
    const budget = 2000;
    const { trials } = ghostRank(c, budget);
    let races = 0;
    for (let k = 0; k < trials; k++) races += ghostCareer(c, k).races.length;
    expect(trials).toBeGreaterThan(GHOST_TRIALS_MIN);
    expect(races).toBeGreaterThanOrEqual(budget);
    expect(races - ghostCareer(c, trials - 1).races.length).toBeLessThan(budget);
    expect(GHOST_RACE_BUDGET).toBeLessThan(budget);
  });

  it('上だった数は、同じ数のゴーストを ghostsBetter で比べたのと同じ（いつも同じ答え）', () => {
    const c = mine('2026-11-24');
    const r = ghostRank(c);
    expect(r.better).toBe(ghostsBetter(c, 0, r.trials));
    expect(ghostRank(c)).toEqual(r);
  });
});
