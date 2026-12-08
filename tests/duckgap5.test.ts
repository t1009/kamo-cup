/**
 * 版5の、レース中のカモどうしの開きを本物の競走に近づける（D287）のテスト。
 * 持ち主の声（2026-11-23）:「追い込みと大逃げで発生する差に関して、m が長すぎる。競馬でも50m差はそうそう起こらない」。
 * 300m のレースで、走っている途中の先頭から最後方までが中央 75〜110m、大逃げと追い込みのあいだが中央 50m（版3・4）開いていた。
 */
import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, RACE_LEN, courseLength, newCareer, nextField, raceOptions, simulateRace, type Career, type Stage } from '../src/core/duckrace.ts';

const STAGES: Stage[] = ['yosen', 'junkessho', 'kessho'];

/** その日の卵で走らせたレースごとの、走っている途中の先頭から最後方までの開きのいちばん大きいところ（m）。 */
function spreads(date: string, rules: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 150; i++) {
    const key = `gap5-${i}`;
    const c: Career = { ...newCareer(date, key, 0), stage: STAGES[i % 3]!, races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
    const opt = raceOptions(c, key)[0]!;
    const { field } = nextField(c, key, 'run', opt, 0, ALL_TACTICS[i % ALL_TACTICS.length]);
    const res = simulateRace(field, opt.seed, opt.course, opt.weather, true, opt.going ?? 'ryo', rules);
    let most = 0;
    for (const row of res.track) {
      if (Math.max(...row) >= courseLength(opt.course)) break;
      most = Math.max(most, Math.max(...row) - Math.min(...row));
    }
    // 版5はコースによって 240〜420m（D293）なので、300m のレースに直した開きで比べる
    out.push((most * RACE_LEN) / courseLength(opt.course));
  }
  return out.sort((a, b) => a - b);
}

describe('版5のレース中の開き（D287）', () => {
  it('版5は、先頭から最後方までが中央 35m 以内（300m のレースに直して）', () => {
    const s = spreads('2026-11-25', 5);
    expect(s[Math.floor(s.length / 2)]!).toBeLessThan(35);
  });

  it('版4は前のまま（中央 80m より開く）', () => {
    const s = spreads('2026-11-24', 4);
    expect(s[Math.floor(s.length / 2)]!).toBeGreaterThan(80);
  });
});
