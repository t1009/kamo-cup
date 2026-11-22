/**
 * 作戦を6つに（D234）のテスト。持ち主の「『大逃げ』『逃げ』『先行』『自在』『差し』『追い込み』くらいにやってもいいかも」。
 * 決まりの版3（2026-11-23 の卵）から。先行・差し・自在の計算は前のまま（前の記録の再現が変わらない）。
 * 前に行く作戦（大逃げ・逃げ・先行）が多いほどペースが速く、後ろの作戦（差し・追い込み）が届く。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, makeAbility, newCareer, nextField, rng, simulateRace, tacticsFor, TACTIC_LABEL, type Entrant, type Tactic } from '../src/core/duckrace.ts';
import { tacticAdvice } from '../src/core/duckmemo.ts';

/** 8羽の出走表。0番（自分）の作戦と、ほかの7羽の作戦を決める。能力はみんな同じ。 */
function field(mine: Tactic, others: readonly Tactic[]): Entrant[] {
  // 性格・気質はみんな同じで、作戦の向きに関わらないもの（寂しがりなどがあると、ひとりで前に行く作戦だけが損をする）
  const base = { ...makeAbility(rng(5), 0), wits: 2, temper: 0, grit: 0, quirk: 'majime' as const, quirk2: 'majime' as const };
  return Array.from({ length: 8 }, (_, i) => ({
    name: `カモ${i + 1}`,
    lane: i + 1,
    ability: base,
    cond: 0,
    look: i,
    tactic: i === 0 ? mine : (others[i - 1] ?? 'jizai'),
    ...(i === 0 ? { isPlayer: true } : {}),
  }));
}

/** たくさんの種で走らせて、0番の平均の着順（小さいほどよい）。 */
function avgPlace(mine: Tactic, others: readonly Tactic[], runs = 300): number {
  let sum = 0;
  for (let s = 1; s <= runs; s++) sum += simulateRace(field(mine, others), s, COURSES[0]!, 'hare', false, 'ryo', 3).order.indexOf(0) + 1;
  return sum / runs;
}

describe('作戦を6つに（D234）', () => {
  it('版3の日は6つ（大逃げ・逃げ・先行・自在・差し・追い込み）。版2までは前の3つ', () => {
    expect(tacticsFor(3).map((t) => TACTIC_LABEL[t])).toEqual(['大逃げ', '逃げ', '先行', '自在', '差し', '追い込み']);
    expect(tacticsFor(2).map((t) => TACTIC_LABEL[t])).toEqual(['先行', '差し', '自在']);
  });

  it('前に行く作戦が多い（ペースが速い）レースでは、追い込みが逃げより届く', () => {
    const fast: Tactic[] = ['oonige', 'nige', 'senko', 'senko', 'jizai', 'jizai', 'jizai'];
    expect(avgPlace('oikomi', fast)).toBeLessThan(avgPlace('nige', fast));
  });

  it('前に行く作戦がいない（ペースが遅い）レースでは、逃げが追い込みより残る', () => {
    const slow: Tactic[] = ['jizai', 'jizai', 'jizai', 'sashi', 'sashi', 'jizai', 'jizai'];
    expect(avgPlace('nige', slow)).toBeLessThan(avgPlace('oikomi', slow));
  });

  it('大逃げは、前半で先頭に立つことが先行より多い', () => {
    const others: Tactic[] = ['senko', 'jizai', 'jizai', 'jizai', 'jizai', 'jizai', 'jizai'];
    let lead = { oonige: 0, senko: 0 };
    for (const t of ['oonige', 'senko'] as const)
      for (let s = 1; s <= 200; s++) {
        const r = simulateRace(field(t, others), s, COURSES[0]!, 'hare', true, 'ryo', 3);
        const mid = r.track.find((row) => Math.max(...row) >= 150);
        if (mid?.indexOf(Math.max(...mid)) === 0) lead = { ...lead, [t]: lead[t] + 1 };
      }
    expect(lead.oonige).toBeGreaterThan(lead.senko);
  });

  it('版3の日の出走表の CPU は、新しい作戦も使う。版2の日は前の3つだけ', () => {
    const seen3 = new Set<Tactic>();
    const seen2 = new Set<Tactic>();
    for (let k = 0; k < 40; k++) {
      const c3 = { ...newCareer('2026-11-23', `t${k}`), stage: 'yosen' as const };
      const c2 = { ...newCareer('2026-11-21', `t${k}`), stage: 'yosen' as const };
      for (const e of nextField(c3, `t${k}`, 'run').field) if (!e.isPlayer && e.tactic) seen3.add(e.tactic);
      for (const e of nextField(c2, `t${k}`, 'run').field) if (!e.isPlayer && e.tactic) seen2.add(e.tactic);
    }
    expect(seen3.has('oonige') || seen3.has('nige') || seen3.has('oikomi')).toBe(true);
    expect([...seen2].every((t) => tacticsFor(2).includes(t))).toBe(true);
  });

  it('作戦の目安: 前に行くカモが3羽以上なら追い込み、いなければ逃げ', () => {
    const memo = { traits: [] } as unknown as Parameters<typeof tacticAdvice>[1];
    expect(tacticAdvice(field('jizai', ['oonige', 'nige', 'senko', 'jizai', 'jizai', 'jizai', 'jizai']), memo, 3).pick).toBe('oikomi');
    expect(tacticAdvice(field('jizai', ['jizai', 'jizai', 'sashi', 'jizai', 'jizai', 'jizai', 'jizai']), memo, 3).pick).toBe('nige');
  });
});
