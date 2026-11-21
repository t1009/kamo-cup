/**
 * 脚質の向きと好位差し（D234）のテスト。持ち主の「先行でも差しが出来るように、一辺倒な感じにならないように」
 * 「（育成ゲームの）ステータスを参考にしてつくりこんで」。どの作戦が合うかは、カモのかくれた気質（気の強さ・根性・賢さ・追いこみの性格）で変わる。
 * 決まりの版3から。版2までのレースは前のまま。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, makeAbility, rng, simulateRace, styleFit, tacticDrive, type Ability, type Entrant, type Tactic } from '../src/core/duckrace.ts';

/** 気質を決めたカモの能力。 */
function ab(temper: number, grit: number, wits = 0, quirk: Ability['quirk'] = 'majime'): Ability {
  return { ...makeAbility(rng(9), 0), temper, grit, wits, quirk, quirk2: 'majime' };
}

/** 0番の作戦と能力を決めた8羽の出走表（ほかは自在）。 */
function field(mine: Tactic, a: Ability): Entrant[] {
  const base = ab(0, 0);
  return Array.from({ length: 8 }, (_, i) => ({
    name: `カモ${i + 1}`,
    lane: i + 1,
    ability: i === 0 ? a : base,
    cond: 0,
    look: i,
    tactic: i === 0 ? mine : ('jizai' as const),
    ...(i === 0 ? { isPlayer: true } : {}),
  }));
}

/** 0番の平均の着順。 */
function avgPlace(mine: Tactic, a: Ability, rules = 3, runs = 300): number {
  let s = 0;
  for (let k = 1; k <= runs; k++) s += simulateRace(field(mine, a), k, COURSES[k % COURSES.length]!, 'hare', false, 'ryo', rules).order.indexOf(0) + 1;
  return s / runs;
}

describe('脚質の向き（D234）', () => {
  it('気が強いカモは逃げに向き、おっとりしたカモは追い込みに向く', () => {
    expect(styleFit(ab(2, 0), 'nige')).toBeGreaterThan(styleFit(ab(-2, 0), 'nige'));
    expect(styleFit(ab(-2, 0), 'oikomi')).toBeGreaterThan(styleFit(ab(2, 0), 'oikomi'));
  });

  it('根性があるカモは先行に向き、追いこみの性格のカモは追い込みに向く。自在は向き不向きがない', () => {
    expect(styleFit(ab(0, 2), 'senko')).toBeGreaterThan(styleFit(ab(0, -2), 'senko'));
    expect(styleFit(ab(0, 0, 0, 'oikomi'), 'oikomi')).toBeGreaterThan(styleFit(ab(0, 0), 'oikomi'));
    expect(styleFit(ab(2, 2, 2), 'jizai')).toBe(0);
  });

  it('向きは -2〜+2 におさまる', () => {
    for (const t of ['oonige', 'nige', 'senko', 'sashi', 'oikomi'] as const) {
      expect(styleFit(ab(2, 2, 2, 'oikomi'), t)).toBeLessThanOrEqual(2);
      expect(styleFit(ab(-2, -2, -2), t)).toBeGreaterThanOrEqual(-2);
    }
  });

  it('同じ逃げでも、向いているカモ（気が強い・根性）のほうが、向いていないカモより前でゴールする', () => {
    expect(avgPlace('nige', ab(2, 2))).toBeLessThan(avgPlace('nige', ab(-2, -2)));
  });
});

describe('好位差し（D234）', () => {
  it('先行は、直線で先頭のすぐ後ろにいれば、ばてずに伸びる。先頭に立ったままなら、ばてる', () => {
    expect(tacticDrive('senko', 0.8, 0, 5, true, 0)).toBeGreaterThan(0);
    expect(tacticDrive('senko', 0.8, 0, 5, false, 0)).toBeLessThan(0);
  });

  it('前に行くカモが多い（ペースが速い）と、好位差しの伸びも小さい', () => {
    expect(tacticDrive('senko', 0.8, 3, 5, true, 0)).toBeLessThan(tacticDrive('senko', 0.8, 0, 5, true, 0));
  });

  it('向きのよいカモほど、直線の足し引きが大きい（よくばて、よく伸びるのではなく、粘る・伸びる）', () => {
    expect(tacticDrive('nige', 0.8, 1, 5, false, 2)).toBeGreaterThan(tacticDrive('nige', 0.8, 1, 5, false, -2));
    expect(tacticDrive('oikomi', 0.8, 1, 5, false, 2)).toBeGreaterThan(tacticDrive('oikomi', 0.8, 1, 5, false, -2));
  });
});
