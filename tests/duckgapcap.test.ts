/**
 * 能力の差が距離に出すぎない（D305。版5と、2026-11-24 からの予想レースなど）のテスト。
 * 持ち主の声（2026-11-23）:「100m差が出来るようなことにはなってほしくない。どんなに能力と戦術が離れていても」「能力差が距離に出すぎているという意味です」。
 */
import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, VARIED_COURSES, courseLen, makeAbility, rng, simulateRace, type Entrant } from '../src/core/duckrace.ts';

/** いちばん強いカモから、いちばん弱いカモまで、能力と作戦を極端に離した出走表。 */
function extremeField(k: number): Entrant[] {
  return Array.from({ length: 8 }, (_, i) => {
    const a = makeAbility(rng(k * 31 + i), i === 0 ? 6 : i === 7 ? -6 : 0);
    const best = i === 0 ? 9 : i === 7 ? 0.5 : a.run;
    return {
      name: `k${i}`,
      lane: i + 1,
      ability: { ...a, run: best, swim: best, fly: best, stamina: i === 7 ? 0 : a.stamina },
      cond: i === 0 ? 0.1 : i === 7 ? -0.06 : 0,
      look: i,
      tactic: i === 0 ? 'oonige' : i === 7 ? 'oikomi' : ALL_TACTICS[(k + i) % ALL_TACTICS.length]!,
    };
  });
}

/** 走っている途中の、先頭から最後尾までのいちばん大きい開き（m）。 */
function maxSpread(rules: number, gap?: number): number {
  let most = 0;
  for (let k = 0; k < 80; k++) {
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const res = simulateRace(extremeField(k), 500 + k, course, (['hare', 'ame', 'kaze'] as const)[k % 3]!, true, 'ryo', rules, gap);
    for (const row of res.track) {
      if (Math.max(...row) >= courseLen(course)) break;
      most = Math.max(most, Math.max(...row) - Math.min(...row));
    }
  }
  return most;
}

describe('レース中の開きの上限（D305）', () => {
  it('版5は、どんなに能力と作戦が離れていても、先頭から最後尾まで 70m に届かない（100m には遠い。残りは転ぶ・炎などのできごと）', () => {
    expect(maxSpread(5)).toBeLessThan(70);
  });

  it('11/24 からの予想レースなど（版1で開きを縮めて走る）も、70m に届かない', () => {
    expect(maxSpread(1, 0.3)).toBeLessThan(70);
  });
});
