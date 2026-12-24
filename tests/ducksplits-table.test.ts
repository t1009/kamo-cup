/**
 * 着順と区間タイムの表（D276。持ち主の「タイムがあってない。計算方法がおかしいんだろうね」）のテスト。
 * 区間ごとに四捨五入してから足していたので、合計に誤差がたまり、3着の合計（9.5）が1着（9.6）より速く見えた。
 * 表に出す区間タイムは、境目を通った時刻（スタートからの通算）を四捨五入して、その差にする。足すと合計に合い、合計は着順どおりに並ぶ。
 */
import { describe, expect, it } from 'vitest';
import { clockSec } from '../src/core/duckclock.ts';
import { newCareer, nextField, raceOptions, simulateRace, TICKS_PER_SEC, type Career } from '../src/core/duckrace.ts';

/** 0.1 秒で四捨五入。 */
const tenth = (x: number) => Math.round(x * 10) / 10;

describe('着順と区間タイムの表（D276）', () => {
  it('表の区間タイムを足すと合計（ゴールの時刻）に合い、合計は着順どおりに並ぶ', () => {
    for (let k = 0; k < 40; k++) {
      const key = `split-${k}`;
      const c: Career = { ...newCareer('2026-11-23', key), stage: 'yosen', races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
      const opt = raceOptions(c, key)[0]!;
      const { field } = nextField(c, key, 'run', opt);
      const res = simulateRace(field, opt.seed, opt.course, opt.weather, false, 'ryo', 3);
      const totals = res.order.map((i) => res.table[i]!.reduce((a, b) => a + b, 0));
      res.order.forEach((i, n) => {
        expect(tenth(totals[n]!)).toBe(clockSec(res.finish[i]! / TICKS_PER_SEC));
        if (n > 0) expect(tenth(totals[n]!)).toBeGreaterThanOrEqual(tenth(totals[n - 1]!));
      });
    }
  });
});
