/**
 * 大逃げが残る条件の○×（D390。持ち主の「大逃げが有利になる展開が読めない」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { courseLength, coursesFor, kamoCupCoursesFor, makeAbility, rng, simulateRace, type Course, type Entrant, type Tactic } from '../src/core/duckrace.ts';
import { oonigeChecks } from '../src/core/duckoonige.ts';
import { dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';
import { oonigeCheckHtml } from '../src/web/duck/pace-hint.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const V14 = rulesFrom(14);
/** 版14の、長さと最後の区間が合うコース。 */
const courseOf = (total: number, last: string): Course => coursesFor(V14).find((c) => courseLength(c) === total && c.segments.at(-1)!.kind === last)!;
/** 3つの条件の○（true）×（false）を、並びのまま。 */
const marks = (rivals: readonly Tactic[], course: Course): boolean[] => oonigeChecks(rivals, course).map((x) => x.ok);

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
/** 前に行くカモ・自分・後ろのカモの3羽の出走表。mine が自分の作戦。 */
const field = (mine: Tactic): Entrant[] =>
  (['nige', mine, 'sashi'] as const).map((tactic, i) => ({
    name: `d${String(i)}`,
    lane: i + 1,
    ability: makeAbility(rng(i), 0),
    cond: 0,
    look: i,
    tactic,
    isPlayer: i === 1,
  }));

describe('大逃げが残る条件（D390）', () => {
  it('前に行くほかのカモがいない・長いコース・最後が空か水、の3つ', () => {
    expect(marks(['jizai', 'sashi', 'oikomi'], courseOf(180, 'fly'))).toEqual([true, true, true]);
    expect(marks(['jizai', 'senko', 'oikomi'], courseOf(180, 'swim'))).toEqual([false, true, true]);
    expect(marks(['jizai'], courseOf(120, 'swim'))).toEqual([true, false, true]);
    expect(marks(['nige', 'oonige'], courseOf(120, 'run'))).toEqual([false, false, false]);
  });

  it('長いコースは、版14は 180m から（240m の KAMO CUP も）、前の日までのコースは 360m から', () => {
    for (const c of kamoCupCoursesFor(V14)) expect(marks([], c)[1]).toBe(true);
    for (const c of coursesFor(dayBeforeRules(14))) expect(marks([], c)[1], c.id).toBe(courseLength(c) >= 360);
  });

  it('○が3つそろうと、1つもないときより、はっきり勝てる（強さの同じ8羽）', () => {
    const good = winRate(courseOf(180, 'fly'), ['jizai', 'sashi', 'oikomi'], 160);
    const bad = winRate(courseOf(120, 'run'), ['nige', 'senko', 'sashi'], 160);
    expect(good).toBeGreaterThan(0.3);
    expect(good).toBeGreaterThan(bad * 2);
  });

  it('画面には、大逃げを選んだときだけ、○×と今日のコースの答えを出す', () => {
    const html = oonigeCheckHtml(field('oonige'), courseOf(120, 'fly'));
    expect(html).toContain('ほかに前に行くカモがいない（1羽）');
    expect(html).toContain('コースが180m以上（120m）');
    expect(html).toContain('最後の区間が空か水（空）');
    expect([...html.matchAll(/data-ok="(\d)"/g)].map((m) => m[1])).toEqual(['0', '0', '1']);
    expect(oonigeCheckHtml(field('sashi'), courseOf(120, 'fly'))).toBe('');
  });

  it('文は、英語の辞書にある', () => {
    for (const x of oonigeChecks([], courseOf(180, 'fly'))) expect(EN[x.text], x.text).toBeTruthy();
  });
});
