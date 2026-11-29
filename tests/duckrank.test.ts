/**
 * 引退カードの順位の言葉（D342）: 本物のプレイヤーが30人に届かない日も、3人からは「7人中 2位」を大きく出す。
 * でたらめに育てたカモ（ゴースト）との比べは、どこにも出さない（D211）。
 */
import { describe, expect, it } from 'vitest';
import { MIN_REAL_FOR_PLACE, rankWords } from '../src/core/duckrank.ts';

describe('引退の順位の言葉（D342）', () => {
  it('本物の30人以上と比べたときは「上位〇%」', () => {
    const w = rankWords({ real: true, topPercent: 3, trials: 120, place: { n: 4, of: 120 } }, false);
    expect(w).toEqual({ big: '上位 3%', of: '120人の中で', short: '120人中 上位3%', share: '今日の120人中 上位3%', note: '今日の卵を育てた 120人中 上位3%' });
  });

  it('30人に届かない日は、本物の人数で「〇人中 △位」', () => {
    const w = rankWords({ real: false, topPercent: 40, trials: 300, place: { n: 2, of: 7 } }, false);
    expect(w).toEqual({ big: '7人中 2位', of: '同じ卵を育てた中で', short: '7人中 2位', share: '今日の7人中 2位', note: '今日の卵を育てた 7人中 2位' });
  });

  it('本物が3人に届かない日と、順位のないカモ（2羽目からの卵）は出さない（ゴーストの%も出さない）', () => {
    expect(MIN_REAL_FOR_PLACE).toBe(3);
    expect(rankWords({ real: false, topPercent: 40, trials: 300, place: { n: 1, of: 2 } }, false)).toBeNull();
    expect(rankWords({ real: false, topPercent: 40, trials: 300, place: null }, false)).toBeNull();
    expect(rankWords({ real: false, topPercent: 40, trials: 300 }, false)).toBeNull();
  });

  it('英語', () => {
    expect(rankWords({ real: true, topPercent: 3, trials: 1200, place: null }, true)).toEqual({
      big: 'Top 3%',
      of: 'of 1,200 players',
      short: 'Top 3% of 1,200 players',
      share: 'Top 3% of 1,200 players today',
      note: "Top 3% of 1,200 players who raised today's egg",
    });
    expect(rankWords({ real: false, topPercent: 40, trials: 300, place: { n: 2, of: 7 } }, true)).toEqual({
      big: '#2 of 7',
      of: 'Same-egg players',
      short: '#2 of 7 players',
      share: '#2 of 7 players today',
      note: "#2 of 7 players who raised today's egg",
    });
  });
});
