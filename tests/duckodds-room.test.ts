/**
 * みんなで予想（D244）の倍率のテスト: 選んだ人が少ないほど高く、1倍より下がらない。
 */
import { describe, expect, it } from 'vitest';
import { parimutuelOdds } from '../src/core/duckrace.ts';

describe('みんなで予想の倍率（パリミュチュエル）', () => {
  it('だれも選んでいなければ、どれも同じ', () => {
    expect(parimutuelOdds([0, 0, 0])).toEqual([3, 3, 3]);
  });

  it('選んだ人が少ないほど高く、0.1倍で丸める', () => {
    expect(parimutuelOdds([900, 0])).toEqual([1.1, 11]);
    expect(parimutuelOdds([300, 0, 0])).toEqual([1.5, 6, 6]);
  });

  it('1つに集まっても、1倍より下がらない', () => {
    expect(parimutuelOdds([1_000_000, 0])[0]).toBe(1);
  });
});
