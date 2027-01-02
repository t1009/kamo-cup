/**
 * 引退したカモが残した卵の欄に出す、連続の日数（D387）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { newCareer } from '../src/core/duckrace.ts';
import { tomorrowStreak } from '../src/web/duck/tomorrow-view.ts';

const DATE = '2026-12-27';
const career = { ...newCareer(DATE, 'tomorrow-test'), name: 'ガー子' };

describe('明日も走ったときの連続の日数（D387）', () => {
  it('今日と明日を数える（端末の図鑑に今日がまだなくても）', () => {
    expect(tomorrowStreak(career, { date: DATE, days: [DATE], dayTurned: false })).toBe(2);
    expect(tomorrowStreak(career, { date: DATE, days: ['2026-12-26'], dayTurned: false })).toBe(3);
  });

  it('前の日のカモと、開いたまま0時をまたいだときは出さない（卵は、もう巣に届いている）', () => {
    expect(tomorrowStreak(career, { date: '2026-12-28', days: [DATE], dayTurned: false })).toBeNull();
    expect(tomorrowStreak(career, { date: DATE, days: [DATE], dayTurned: true })).toBeNull();
  });
});
