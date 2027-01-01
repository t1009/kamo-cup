/**
 * 戦績（D239）のテスト。持ち主の「戦績が何戦何勝みたいなかんじがいい。主な勝ち〜みたいな表示がいい」。
 * 何戦何勝と、主な勝ち（いちばん上の格で勝ったレース。同じ格なら新しいほう）。
 */
import { describe, expect, it } from 'vitest';
import { careerRecord, recordLine, recordParts, type RaceRecord, type Stage } from '../src/core/duckrace.ts';

/** 1戦の記録。 */
const r = (stage: Stage, place: number, title?: number): RaceRecord => ({
  stage,
  place,
  training: 'run',
  splits: [10],
  ...(title === undefined ? {} : { title }),
});

describe('戦績（D239）', () => {
  it('何戦何勝と、いちばん上の格の勝ち', () => {
    const rec = careerRecord({ races: [r('maiden', 3), r('maiden', 1), r('yosen', 1, 4), r('junkessho', 2, 5), r('junkessho', 1, 7)] });
    expect(rec.runs).toBe(5);
    expect(rec.wins).toBe(3);
    expect(rec.main).toEqual({ stage: 'junkessho', title: 7 });
  });

  it('同じ格の勝ちが2つなら、新しいほう', () => {
    expect(careerRecord({ races: [r('yosen', 1, 2), r('yosen', 1, 9)] }).main).toEqual({ stage: 'yosen', title: 9 });
    // G2 を勝ったあとに G3 を勝っても、主な勝ちは G2（D460。「G2 勝ち」の下に「主な勝ち 風車賞(G3)」と出ていた）
    expect(careerRecord({ races: [r('g2', 1, 3), r('junkessho', 1, 2)] }).main).toEqual({ stage: 'g2', title: 3 });
  });

  it('勝っていなければ、主な勝ちはない', () => {
    const rec = careerRecord({ races: [r('maiden', 2), r('maiden', 5)] });
    expect(rec).toEqual({ runs: 2, wins: 0, main: null, recent: [5, 2] });
  });

  it('1行の文: 「5戦3勝・主な勝ち 〇〇」。未勝利戦だけの勝ちは「未勝利戦」。勝ちがなければ戦数だけ', () => {
    expect(recordLine({ races: [r('maiden', 1)] })).toBe('1戦1勝・主な勝ち 未勝利戦');
    expect(recordLine({ races: [r('maiden', 2), r('maiden', 4)] })).toBe('2戦0勝');
    expect(recordLine({ races: [r('maiden', 1), r('yosen', 1, 0)] })).toMatch(/^2戦2勝・主な勝ち .+/);
    expect(recordLine({ races: [r('maiden', 1), r('yosen', 1, 0)] })).not.toContain('未勝利戦');
  });
});

describe('カードの戦績（D241）', () => {
  it('戦績を「何戦何勝」と「主な勝ち」の2つに分ける（カードでは2行で書く）。着順の帯（レース名の番号つき）からも作れる', () => {
    expect(recordParts({ races: [{ stage: 'maiden', place: 1 }] })).toEqual({ head: '1戦1勝', main: '主な勝ち 未勝利戦' });
    expect(recordParts({ races: [{ stage: 'maiden', place: 2 }] })).toEqual({ head: '1戦0勝', main: null });
    expect(recordParts({ races: [{ stage: 'maiden', place: 1 }] }, true)).toEqual({ head: '1 start, 1 win', main: 'Best win: Maiden race' });
  });
});
