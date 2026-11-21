/**
 * 出遅れぐせの手直し（D236）のテスト。持ち主の「出遅れ癖があると、本当にどうしようもないね」→ 問いへの答え「遅れを小さく、追い上げも」。
 * 決まりの版3（2026-11-23 の卵）から。出だしの遅れを7割ほどにし、中盤に後ろにいれば少し追い上げる（自分のカモなら実況で知らせる）。
 * それでも、くせのないカモよりは少し不利（くせは、くせ）。版2までのレースは前のまま。
 */
import { describe, expect, it } from 'vitest';
import {
  advance,
  COURSES,
  makeAbility,
  newCareer,
  rng,
  simulateRace,
  type Ability,
  type Career,
  type Entrant,
  type Kuse,
  type RaceRecord,
  type Training,
} from '../src/core/duckrace.ts';

/** みんな同じ能力（性格はまじめ）の6羽。0番（自分）だけくせを決める。 */
function field(kuse: Kuse[]): Entrant[] {
  const a: Ability = { ...makeAbility(rng(3), 0), quirk: 'majime', quirk2: 'majime', temper: 0, grit: 0, wits: 0 };
  return Array.from({ length: 6 }, (_, i) => ({
    name: `カモ${i + 1}`,
    lane: i + 1,
    ability: a,
    cond: 0,
    look: i,
    ...(i === 0 ? { isPlayer: true, ...(kuse.length ? { kuse } : {}) } : {}),
  }));
}

/** 0番の平均の着順。 */
function avgPlace(kuse: Kuse[], rules: number, runs = 400): number {
  let s = 0;
  for (let k = 1; k <= runs; k++) s += simulateRace(field(kuse), k, COURSES[k % COURSES.length]!, 'hare', false, 'ryo', rules).order.indexOf(0) + 1;
  return s / runs;
}

describe('出遅れぐせの手直し（D236）', () => {
  it('版3の出遅れぐせは、版2より前でゴールする。それでも、くせのないカモよりは後ろ', () => {
    const v3 = avgPlace(['deokure'], 3);
    expect(v3).toBeLessThan(avgPlace(['deokure'], 2) - 0.2);
    expect(v3).toBeGreaterThan(avgPlace([], 3));
  });

  it('版3では、出遅れてから追い上げると、実況で「出遅れから追い上げ」と知らせる。版2では言わない', () => {
    const said = (rules: number) =>
      Array.from({ length: 60 }, (_, k) => simulateRace(field(['deokure']), k + 1, COURSES[0]!, 'hare', false, 'ryo', rules)).some((r) =>
        r.events.some((e) => e.i === 0 && e.text.includes('出遅れから追い上げ')),
      );
    expect(said(3)).toBe(true);
    expect(said(2)).toBe(false);
  });
});

describe('出遅れぐせが直る（D236）', () => {
  /** 出遅れぐせのある、その日の卵のカモ。 */
  const withDeokure = (date: string): Career => ({ ...newCareer(date, 'deokure-1'), kuse: ['deokure', 'amegirai'] });
  /** 1戦の記録。 */
  const rec = (place: number, training: Training): RaceRecord => ({ stage: 'maiden', place, training, splits: [10, 10, 10] });

  it('版3は、はじめて勝つと直る（自信がついた）。ほかのくせは残る', () => {
    const c = advance(withDeokure('2026-11-23'), rec(1, 'run'));
    expect(c.kuse).toEqual(['amegirai']);
    expect(c.races.at(-1)?.cured).toEqual(['deokure']);
  });

  it('版3は、ふれあう調教でも直る（人に慣れて、ゲートでおびえなくなった）', () => {
    const c = advance(withDeokure('2026-11-23'), rec(5, 'fureai'));
    expect(c.kuse).toEqual(['amegirai']);
  });

  it('勝たず、ふれあわなければ、直らない。版2の日は、勝っても直らない（くせは消えない）', () => {
    expect(advance(withDeokure('2026-11-23'), rec(4, 'run')).kuse).toEqual(['deokure', 'amegirai']);
    const v2 = advance(withDeokure('2026-11-22'), rec(1, 'fureai'));
    expect(v2.kuse).toEqual(['deokure', 'amegirai']);
    expect(v2.races.at(-1)?.cured).toBeUndefined();
  });
});

describe('くせがなくても、ときどき出遅れる（D236）', () => {
  /** 0番が出遅れたレースの数（実況の「出遅れた」で数える）。 */
  const count = (rules: number) =>
    Array.from({ length: 400 }, (_, k) => simulateRace(field([]), k + 1, COURSES[k % COURSES.length]!, 'hare', false, 'ryo', rules)).filter((r) =>
      r.events.some((e) => e.i === 0 && e.text.includes('出遅れた')),
    ).length;

  it('版3は、くせのないカモでも、ときどき（1割より少なく）出遅れる。版2は出遅れない', () => {
    const n3 = count(3);
    expect(n3).toBeGreaterThan(400 * 0.02);
    expect(n3).toBeLessThan(400 * 0.1);
    expect(count(2)).toBe(0);
  });

  it('出遅れても、ほかのカモのレースの乱数は変わらない（同じ種なら同じ結果）', () => {
    const a = simulateRace(field([]), 11, COURSES[0]!, 'hare', false, 'ryo', 3);
    const b = simulateRace(field([]), 11, COURSES[0]!, 'hare', false, 'ryo', 3);
    expect(a.order).toEqual(b.order);
  });
});
