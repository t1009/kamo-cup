/**
 * 録画の時刻の読み方（D346。scripts/rec-marks.ts。ロング動画・ショート・Remotion の材料で同じものを使う）。
 */
import { describe, expect, it } from 'vitest';
import { TALK_GOAL } from '../src/core/ducktalk.ts';
import { clockOffset, fitFrames, frameAt, GOAL_TALK, localTimes, markTime, raceRectFor, type RecFrame, type RecMark } from '../scripts/rec-marks.ts';

/** 届いた時刻（w）が、描いた時刻（t）より 0.5秒おそい録画。 */
const frames: RecFrame[] = [
  { file: 'a.jpg', t: 10, w: 10.5 },
  { file: 'b.jpg', t: 10.1, w: 10.6 },
  { file: 'c.jpg', t: 10.4, w: 10.9 },
];
const marks: RecMark[] = [
  { name: 'race', w: 10.6 },
  { name: 'race', w: 20.6 },
];

describe('録画の時刻の読み方（D346）', () => {
  it('印（手元の時計）をコマの時刻にずらして、plus 秒足す。負の番号は後ろから', () => {
    expect(clockOffset(frames)).toBeCloseTo(-0.5, 9);
    expect(clockOffset([])).toBe(0);
    expect(markTime(frames, marks, 'race')).toBeCloseTo(10.1, 9);
    expect(markTime(frames, marks, 'race', 0, -0.1)).toBeCloseTo(10, 9);
    expect(markTime(frames, marks, 'race', 1)).toBeCloseTo(20.1, 9);
    expect(markTime(frames, marks, 'race', -1)).toBeCloseTo(20.1, 9);
    expect(() => markTime(frames, marks, 'nai')).toThrow('見どころの印がありません');
  });

  it('その時刻に画面に出ていたコマ（その時刻より前で、いちばん新しいもの）', () => {
    expect(frameAt(frames, 9)).toBe('a.jpg');
    expect(frameAt(frames, 10.1)).toBe('b.jpg');
    expect(frameAt(frames, 10.39)).toBe('b.jpg');
    expect(frameAt(frames, 99)).toBe('c.jpg');
  });

  it('コマの時刻から数えた出力のコマごとの時刻を、手元の時計（印や自分のカモの記録と同じ物差し）にもどす（D359）', () => {
    // 印 race（手元の 10.6）から作ったコマの時刻 10.1 → 手元の時計では 10.6・10.7（10コマ／秒）
    const local = localTimes(frames, markTime(frames, marks, 'race'), 2, 10);
    expect(local[0]).toBeCloseTo(10.6, 9);
    expect(local[1]).toBeCloseTo(10.7, 9);
  });

  it('レースの絵の場所は、その印より前にスタートした、いちばん新しいレースのもの（レースごとに残す。D365）。なければ raceRect', () => {
    const a = { x: 0, y: 190, width: 360, height: 224 };
    const b = { x: 0, y: 196, width: 360, height: 224 };
    const session = {
      frames,
      marks: [...marks, { name: 'goal', w: 25 }],
      raceRect: b,
      raceRects: [
        { w: 10, rect: a },
        { w: 20, rect: b },
      ],
    };
    expect(raceRectFor(session, 'race')).toEqual(a);
    expect(raceRectFor(session, 'race', 1)).toEqual(b);
    expect(raceRectFor(session, 'goal')).toEqual(b);
    expect(raceRectFor({ frames, marks, raceRect: b }, 'race')).toEqual(b);
  });
});

describe('ゴールの印をとる実況の行（6回目のレビュー: CPU のカモの名前「ゴールイン」で早まらない）', () => {
  it('1着のゴールの言いまわしだけに合う', () => {
    expect(GOAL_TALK.test('ガー子、くちばしの差で1着！')).toBe(true);
    expect(GOAL_TALK.test('ガー子、先頭でゴールイン！')).toBe(true);
    expect(GOAL_TALK.test('ゴールイン、好スタート！')).toBe(false);
    expect(GOAL_TALK.test('先頭はゴールイン、2番手にガー子')).toBe(false);
  });

  it('実況の1着のゴールの言いまわしは、どれも合う（言いまわしを足して録画が止まらないように）', () => {
    for (const say of Object.values(TALK_GOAL).flat()) expect(GOAL_TALK.test(say('ゴールイン'))).toBe(true);
  });
});

describe('コマを届いた時刻どおりの長さで並べる（scripts/rec-marks.ts の fitFrames。ロング動画）', () => {
  it('全体を sec 秒にそろえ、足りなければ最後のコマをのばす', () => {
    expect(
      fitFrames(
        [
          { file: 'a', t: 0 },
          { file: 'b', t: 0.5 },
        ],
        2,
      ),
    ).toEqual([
      { file: 'a', sec: 0.5 },
      { file: 'b', sec: 1.5 },
    ]);
  });

  it('時刻が前後したコマがあっても、そこで止めず、時刻の順に並べて、それぞれ実際の時刻の幅だけ出す（7回目の作りなおしで、ふれあうのアニメが前の画面のままになった。D371）', () => {
    const got = fitFrames(
      [
        { file: 'old', t: 0 },
        { file: 'x', t: 0.45 },
        { file: 'y', t: 0.43 },
        { file: 'z', t: 0.6 },
      ],
      1,
    );
    expect(got.map((f) => f.file)).toEqual(['old', 'y', 'x', 'z']);
    // z が出はじめるのは、実際の時刻の 0.6秒（前後した分だけ前のコマがのびない。別の目のレビュー）
    expect(got.slice(0, -1).reduce((sum, f) => sum + f.sec, 0)).toBeCloseTo(0.6, 9);
    expect(got.reduce((sum, f) => sum + f.sec, 0)).toBeCloseTo(1, 9);
  });
});
