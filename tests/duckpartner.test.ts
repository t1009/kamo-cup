/**
 * いっしょに走る調教（D160）のテスト: 段の差での効き方・性格・同じ相手は1日1回・休む日はだめ。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, partnerAvailable, partnerEffect, type Career, type Quirk } from '../src/core/duckrace.ts';
import { playTurn, validChoice } from '../src/core/duckturn.ts';

/** テスト用の卵（気質とがまん強さを決められる）。 */
const base = (q?: Quirk, grit = 0): Career => {
  const c = { ...newCareer('2026-11-13', 'p1'), name: 'ガー子' };
  return { ...c, ability: { ...c.ability, quirk: q ?? 'nebosuke', quirk2: undefined, grit } };
};

describe('いっしょに走る調教（D160）', () => {
  it('格上は伸び1.5倍で疲れる（がまん強いと平気）・同じ段は1.25倍・格下はふつう', () => {
    expect(partnerEffect(base(), { id: 1, step: 3 })).toMatchObject({ grow: 1.5, cond: -0.02 });
    expect(partnerEffect(base(undefined, 1), { id: 1, step: 3 }).cond).toBe(0);
    expect(partnerEffect(base(), { id: 1, step: 0 })).toMatchObject({ grow: 1.25, cond: 0 });
    expect(partnerEffect({ ...base(), peak: 2 }, { id: 1, step: 1 })).toMatchObject({ grow: 1, cond: 0 });
    expect(partnerEffect(base(), undefined)).toMatchObject({ grow: 1, mot: 0 });
  });

  it('性格: 負けず嫌いは格上に燃え、さびしがりは相手がいるとうれしく、お調子者は格下に先輩気分', () => {
    expect(partnerEffect(base('makezugirai'), { id: 1, step: 3 }).mot).toBe(1);
    expect(partnerEffect(base('makezugirai'), { id: 1, step: 0 }).mot).toBe(0);
    expect(partnerEffect(base('sabishigari'), { id: 1, step: 0 }).mot).toBe(1);
    expect(partnerEffect({ ...base('ochoshi'), peak: 2 }, { id: 1, step: 0 }).mot).toBe(1);
  });

  it('休む日はだめ・同じ相手は1日1回・今日の卵だけ。走ると記録に残り、調教がよく伸びる', () => {
    const c = base();
    expect(partnerAvailable(c, { id: 5, step: 3 }, 'rest')).toBe(false);
    expect(validChoice(c, 'p1', { option: 0, training: 'run', food: 'pan', partner: { id: 5, step: 3 } })).toBe(true);
    expect(validChoice({ ...c, eggNo: 1 }, 'p1', { option: 0, training: 'run', food: 'pan', partner: { id: 5, step: 3 } })).toBe(false);
    const withP = playTurn(c, 'p1', { option: 0, training: 'run', food: 'pan', partner: { id: 5, step: 3 } }).career;
    const without = playTurn(c, 'p1', { option: 0, training: 'run', food: 'pan' }).career;
    expect(withP.races[0]!.partner).toEqual({ id: 5, step: 3 });
    expect(withP.ability.run - c.ability.run).toBeGreaterThan(without.ability.run - c.ability.run);
    expect(validChoice(withP, 'p1', { option: 0, training: 'swim', food: 'pan', partner: { id: 5, step: 3 } })).toBe(false);
    expect(validChoice(withP, 'p1', { option: 0, training: 'swim', food: 'pan', partner: { id: 6, step: 3 } })).toBe(true);
  });
});
