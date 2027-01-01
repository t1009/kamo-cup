/**
 * 実績をいくつも解除したときの見出し（D459 の6周目。辛口レビューの「G1 を勝った日に『はじめての勝利 ほか』」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { proudest } from '../src/core/ducktitles.ts';

/** 解除した人の割合つきの実績。 */
const fresh = (...ids: string[]) => ids.map((id) => ({ id, rate: 50 }));

describe('いちばん誇れる実績', () => {
  it('解除した人がいちばん少ないもの', () => {
    expect(
      proudest([
        { id: 'g1win', rate: 20 },
        { id: 'rain3', rate: 5 },
      ]).id,
    ).toBe('rain3');
  });

  it('割合が同じ（人が少ないうち）なら、大きな勝ちから', () => {
    expect(proudest(fresh('win1', 'reachL', 'graded1', 'g1run', 'g1win', 'long15')).id).toBe('g1win');
    expect(proudest(fresh('win1', 'g1win', 'derby1')).id).toBe('derby1');
    expect(proudest(fresh('win1', 'reachL', 'graded1')).id).toBe('graded1');
  });

  it('大きな勝ちがなければ、はじめての勝利より、ほかの実績を', () => {
    expect(proudest(fresh('win1', 'reachL')).id).toBe('reachL');
    expect(proudest(fresh('win1')).id).toBe('win1');
  });

  it('まだだれも解除していなかったもの（割合 0）を、ほかより先に言わない', () => {
    expect(
      proudest([
        { id: 'g1win', rate: 20 },
        { id: 'win1', rate: 0 },
      ]).id,
    ).toBe('g1win');
  });
});
