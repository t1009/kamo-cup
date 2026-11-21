/**
 * 作戦を守るかは賢さしだい（D231）のテスト。持ち主の「戦略通りに動いてくれるかどうかってのも、『賢さ』に応じてすすめたらいい」。
 * 決まりの版3（2026-11-23 の卵）から。レースの始めに、先行・差しの作戦を守るかを決める（賢いほど守る）。守らなかったカモは、そのレースは自在で走り、
 * 自分のカモなら実況で知らせる（賢さを読む手がかり）。版2までのレースは前のまま（いつも守る）。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, makeAbility, rng, simulateRace, tacticKeepChance, type Entrant, type Tactic } from '../src/core/duckrace.ts';
import { raceReview } from '../src/core/duckmemo.ts';

/** 6羽の出走表。0番（自分）だけ作戦と賢さを決める。 */
function field(tactic: Tactic, wits: number): Entrant[] {
  const r = rng(42);
  return Array.from({ length: 6 }, (_, i) => ({
    name: `カモ${i + 1}`,
    lane: i + 1,
    ability: i === 0 ? { ...makeAbility(r, 0), wits } : makeAbility(r, 0),
    cond: 0,
    look: i,
    tactic: i === 0 ? tactic : 'jizai',
    ...(i === 0 ? { isPlayer: true } : {}),
  }));
}

/** たくさんの種で走らせて、0番が作戦を忘れた回数。 */
function forgotCount(tactic: Tactic, wits: number, rules: number, runs = 400): number {
  let n = 0;
  for (let s = 1; s <= runs; s++) if (simulateRace(field(tactic, wits), s, COURSES[0]!, 'hare', false, 'ryo', rules).forgot?.includes(0)) n++;
  return n;
}

describe('作戦を守るかは賢さしだい（D231）', () => {
  it('守る見込みは、賢いほど高い（素直 -2 で半分ちょっと、賢い +2 でほぼ守る）', () => {
    expect(tacticKeepChance(-2)).toBeGreaterThan(0.5);
    expect(tacticKeepChance(-2)).toBeLessThan(tacticKeepChance(0));
    expect(tacticKeepChance(0)).toBeLessThan(tacticKeepChance(2));
    expect(tacticKeepChance(2)).toBeLessThan(1);
    expect(tacticKeepChance(2)).toBeGreaterThan(0.9);
  });

  it('版3のレースでは、素直なカモほど作戦を忘れる', () => {
    const low = forgotCount('senko', -2, 3);
    const high = forgotCount('senko', 2, 3);
    expect(low).toBeGreaterThan(high * 3);
    expect(low / 400).toBeGreaterThan(1 - tacticKeepChance(-2) - 0.1);
  });

  it('自在の作戦は、忘れようがない。版2のレースは、いつも守る（前の記録の再現が変わらない）', () => {
    expect(forgotCount('jizai', -2, 3)).toBe(0);
    expect(forgotCount('senko', -2, 2)).toBe(0);
  });

  it('自分のカモが作戦を忘れたら、実況で知らせる（賢さを読む手がかり）', () => {
    for (let s = 1; s <= 400; s++) {
      const res = simulateRace(field('sashi', -2), s, COURSES[0]!, 'hare', false, 'ryo', 3);
      if (!res.forgot?.includes(0)) continue;
      const ev = res.events.find((e) => e.i === 0 && e.stat === 'wits' && e.dir === -1);
      expect(ev?.text).toMatch(/作戦/);
      return;
    }
    throw new Error('作戦を忘れたレースが見つからない');
  });

  it('作戦を忘れても、ほかのカモのレースの乱数は変わらない（忘れるかどうかは別の乱数）', () => {
    const a = simulateRace(field('senko', 2), 7, COURSES[0]!, 'hare', false, 'ryo', 3);
    const b = simulateRace(field('senko', 2), 7, COURSES[0]!, 'hare', false, 'ryo', 3);
    expect(a.order).toEqual(b.order);
  });
});

describe('ふりかえりにも書く（D231）', () => {
  it('自分のカモが作戦を忘れたレースは、ふりかえりに「作戦を忘れた」', () => {
    for (let s = 1; s <= 400; s++) {
      const f = field('senko', -2);
      const res = simulateRace(f, s, COURSES[0]!, 'hare', false, 'ryo', 3);
      if (!res.forgot?.includes(0)) continue;
      expect(raceReview(f, res, 0, COURSES[0]!, 'hare', 'run').some((l) => l.includes('作戦（先行）を忘れて'))).toBe(true);
      return;
    }
    throw new Error('作戦を忘れたレースが見つからない');
  });
});
