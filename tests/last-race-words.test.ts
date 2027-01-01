/**
 * 最後のレース（引退する日）の言葉（D460）のテスト: 次のレースがあるような言い方をしない。
 */
import { describe, expect, it } from 'vitest';
import { FACT, vary, varyLast } from '../src/core/duckreasonwords.ts';

/** 言いかえを、ぜんぶ出すだけの種の数。 */
const SEEDS = 40;
/** これからがあるカモへの言い方。 */
const LATER = /まだ力が足りない|次こそ|ほしい|足りなくても/;

describe('引退する日の、わけの1行', () => {
  it('どのわけも、次のレースがあるような言い方をしない', () => {
    const said = Object.values(FACT).flatMap((x) => Array.from({ length: SEEDS }, (_, k) => varyLast(x, k)));
    expect(said.filter((x) => LATER.test(x))).toEqual([]);
  });
  it('言いなおす文がなければ、いつもの言い方', () => {
    expect(varyLast(FACT.winBoth, 3)).toBe(vary(FACT.winBoth, 3));
  });
});
