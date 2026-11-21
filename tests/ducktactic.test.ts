/**
 * 作戦の形のテスト（D100。競馬のように差しが決まる）。
 * 同じ力のカモ6羽に作戦を割りふって何度も走らせ、ペースによって勝ちやすい作戦が入れかわることを確かめる。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, makeAbility, rng, simulateRace, RACE_LEN, WEATHERS, type Ability, type Entrant, type Tactic } from '../src/core/duckrace.ts';

/** 作戦の並びで、何度も走らせたときの作戦ごとの勝ち数と、勝ったカモが半分の地点で4番手以下だった回数。 */
function run(tactics: Tactic[], times = 600): { wins: Record<Tactic, number>; back: number } {
  const wins: Record<Tactic, number> = { oonige: 0, nige: 0, senko: 0, jizai: 0, sashi: 0, oikomi: 0 };
  let back = 0;
  for (let k = 0; k < times; k++) {
    const field: Entrant[] = tactics.map((t, i) => {
      const ability: Ability = {
        ...makeAbility(rng(k * 13 + i), 1),
        run: 6,
        swim: 6,
        fly: 6,
        stamina: 5,
        quirk: 'majime',
        quirk2: undefined,
        weight: 0,
        temper: 0,
        wits: 0,
        grit: 0,
        weather: 'hare',
      };
      return { name: `カモ${i}`, lane: i + 1, ability, cond: 0, look: i, isPlayer: false, tactic: t };
    });
    const res = simulateRace(field, 900 + k, COURSES[k % COURSES.length]!, WEATHERS[k % 3]!, true);
    const w = res.order[0]!;
    wins[tactics[w]!]++;
    const at = res.track[res.track.findIndex((pos) => Math.max(...pos) >= RACE_LEN / 2)]!;
    if ([...at].sort((a, b) => b - a).indexOf(at[w]!) >= 3) back++;
  }
  return { wins, back };
}

describe('作戦の形（D100）', () => {
  it('先行が多い（ペースが速い）と、後ろで控えた差しが最後の直線で差し切る', () => {
    const r = run(['senko', 'senko', 'senko', 'sashi', 'jizai', 'jizai']);
    // 差しは1羽なのに、先行3羽のどれよりも勝つ
    expect(r.wins.sashi).toBeGreaterThan(r.wins.senko / 3);
    // 勝ったカモが半分の地点で4番手以下（後ろから差した）ことが、よくある
    expect(r.back / 600).toBeGreaterThan(0.2);
  });

  it('先行が1羽だけなら、逃げ切りやすい（差しは届きにくい）', () => {
    const r = run(['senko', 'sashi', 'sashi', 'jizai', 'jizai', 'jizai']);
    expect(r.wins.senko).toBeGreaterThan(r.wins.sashi / 2);
  });
});
