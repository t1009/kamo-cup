/**
 * エサの効き目を見せる（D333。持ち主の「餌の効能が見えないよね」2026-11-28）。
 * エサでの調教の伸びの倍率を1つの関数にまとめ、サーバー（伸びの計算）と画面（エサの札・あげたあとの1行）で同じ数を使う。
 */
import { describe, expect, it } from 'vitest';
import { advance, foodGrow, newCareer, type Food, type RaceRecord, type Training } from '../src/core/duckrace.ts';

/** 版4（11/23 の卵）と、版5より後の日。 */
const V4 = '2026-11-23';
const V9 = '2026-11-28';

describe('エサでの調教の伸びの倍率（foodGrow）', () => {
  it('いつものエサと同じ区間の調教は 1.4倍（版5から）', () => {
    expect(foodGrow(V9, 'pan', 'fly')).toBe(1.4);
    expect(foodGrow(V9, 'sakana', 'swim')).toBe(1.4);
    expect(foodGrow(V9, 'aona', 'run')).toBe(1.4);
  });

  it('区間が違えば 1倍。版4までは、そろえても 1倍', () => {
    expect(foodGrow(V9, 'pan', 'run')).toBe(1);
    expect(foodGrow(V4, 'pan', 'fly')).toBe(1);
  });

  it('とくべつなエサは、サイダー半分・木の実 1.5倍・プロテイン 3倍', () => {
    expect(foodGrow(V9, 'cider', 'fly')).toBe(0.5);
    expect(foodGrow(V9, 'kinomi', 'run')).toBe(1.5);
    expect(foodGrow(V9, 'protein', 'swim')).toBe(3);
    expect(foodGrow(V9, 'donguri', 'swim')).toBe(1);
  });

  it('伸びの計算（advance）と同じ倍率: そろえたほうが、そろえないより伸びる', () => {
    const c = newCareer(V9, 'foodgrow-1', 1);
    const rec = (training: Training, food: Food): RaceRecord => ({ stage: 'maiden', place: 5, training, food, splits: [1, 1, 1] });
    const matched = advance(c, rec('fly', 'pan')).ability.fly - c.ability.fly;
    const plain = advance(c, rec('fly', 'sakana')).ability.fly - c.ability.fly;
    expect(matched).toBeCloseTo(plain * foodGrow(V9, 'pan', 'fly'), 6);
  });
});
