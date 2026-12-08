/**
 * 版11の作戦の目安（おまかせの作戦。D375）のテスト。
 * 最後の区間が陸のコース（D327。陸は脚を使って差せる）では、前に行く作戦がばてやすい。未勝利戦で同じレースを作戦だけ変えて走らせると、
 * 最後が陸のコースは、前に行くカモが何羽でも差し・追い込みの勝ちがいちばん多かった（先行 22% に対して差し 39%）。
 * 版10までの目安は最後の区間を見ずに逃げ・先行をすすめ、最後が陸のコースを足した版11で、未勝利のまま引退するカモが増えていた。
 */
import { describe, expect, it } from 'vitest';
import { makeAbility, rng, type Entrant, type Tactic } from '../src/core/duckrace.ts';
import { tacticAdvice } from '../src/core/duckmemo.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';

/** 版11と版10。 */
const V11 = rulesFor(rulesFrom(11));
const V10 = rulesFor(dayBeforeRules(11));
/** 手がかりの性格がまだ見えていない読みメモ。 */
const MEMO = { traits: [] } as unknown as Parameters<typeof tacticAdvice>[1];

/** 自分のカモ（0番）と、ほかの7羽のうち、前に行く作戦（先行）のカモが front 羽の出走表。 */
function field(front: number): Entrant[] {
  return Array.from({ length: 8 }, (_, i) => {
    const tactic: Tactic = i > 0 && i <= front ? 'senko' : 'jizai';
    return { name: `d${String(i)}`, lane: i + 1, ability: makeAbility(rng(i + 1), 0), cond: 0, look: i, tactic, ...(i === 0 ? { isPlayer: true } : {}) };
  });
}

describe('版11: 作戦の目安は、最後の区間が陸なら後ろから（D375）', () => {
  it('最後が陸なら、前に行くカモが0〜2羽で差し、3羽以上で追い込み。理由に最後の陸を書く', () => {
    for (const front of [0, 1, 2]) {
      const advice = tacticAdvice(field(front), MEMO, V11, 'run');
      expect(advice.pick, `前に行くカモ ${String(front)} 羽`).toBe('sashi');
      expect(advice.text).toContain('最後が陸');
    }
    expect(tacticAdvice(field(3), MEMO, V11, 'run').pick).toBe('oikomi');
  });

  it('最後が空・水なら、前のまま（いなければ逃げ・1羽なら先行）', () => {
    for (const last of ['fly', 'swim'] as const) {
      expect(tacticAdvice(field(0), MEMO, V11, last).pick).toBe('nige');
      expect(tacticAdvice(field(1), MEMO, V11, last).pick).toBe('senko');
    }
  });

  it('版10の日は、最後が陸でも前のまま（最後の区間を見ない）', () => {
    expect(tacticAdvice(field(0), MEMO, V10, 'run').pick).toBe('nige');
    expect(tacticAdvice(field(1), MEMO, V10, 'run').pick).toBe('senko');
  });
});
