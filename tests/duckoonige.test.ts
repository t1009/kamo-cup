/**
 * 大逃げが残る条件の○×（D390。持ち主の「大逃げが有利になる展開が読めない」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { courseLength, coursesFor, kamoCupCoursesFor, makeAbility, rng, simulateRace, type Course, type Entrant, type Tactic } from '../src/core/duckrace.ts';
import { oonigeChecks } from '../src/core/duckoonige.ts';
import { rulesFrom } from '../src/core/duckrules.ts';

const V14 = rulesFrom(14);
/** 版14の、長さと最後の区間が合うコース。 */
const courseOf = (total: number, last: string): Course => coursesFor(V14).find((c) => courseLength(c) === total && c.segments.at(-1)!.kind === last)!;
/** 3つの条件の○（true）×（false）を、並びのまま。 */
const marks = (rivals: readonly Tactic[], course: Course): boolean[] => oonigeChecks(rivals, course);

/** course で、自分だけ大逃げ・ほかは rivals の作戦で n 回走らせて、自分が1着の割合。 */
const winRate = (course: Course, rivals: readonly Tactic[], n: number): number => {
  let win = 0;
  for (let k = 0; k < n; k++) {
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${String(i)}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: i === k % 8 ? 'oonige' : rivals[i % rivals.length]!,
    }));
    if (simulateRace(field, 9000 + k, course, 'hare', false, 'ryo', 14).order[0] === k % 8) win++;
  }
  return win / n;
};
describe('大逃げが残る条件（D390）', () => {
  it('前に行くほかのカモがいない・長いコース・最後が空か水、の3つ', () => {
    expect(marks(['jizai', 'sashi', 'oikomi'], courseOf(180, 'fly'))).toEqual([true, true, true]);
    expect(marks(['jizai', 'senko', 'oikomi'], courseOf(180, 'swim'))).toEqual([false, true, true]);
    expect(marks(['jizai'], courseOf(120, 'swim'))).toEqual([true, false, true]);
    expect(marks(['nige', 'oonige'], courseOf(120, 'run'))).toEqual([false, false, false]);
  });

  it('長いコースは 180m から（240m の KAMO CUP も）', () => {
    for (const c of kamoCupCoursesFor(V14)) expect(marks([], c)[1]).toBe(true);
    for (const c of coursesFor(V14)) expect(marks([], c)[1], c.id).toBe(courseLength(c) >= 180);
  });

  it('○が3つそろうと、1つもないときより、はっきり勝てる（強さの同じ8羽）', () => {
    const good = winRate(courseOf(180, 'fly'), ['jizai', 'sashi', 'oikomi'], 160);
    const bad = winRate(courseOf(120, 'run'), ['nige', 'senko', 'sashi'], 160);
    expect(good).toBeGreaterThan(0.3);
    expect(good).toBeGreaterThan(bad * 2);
  });
});
