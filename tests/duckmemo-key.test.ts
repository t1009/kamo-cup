/**
 * 結果の画面の「決め手」の1行（D315）のテスト。辛口レビュー（2026-11-24）の「選んだことが効いたのか、負けた理由が見えない」。
 * 区間の順位から、いちばん良かった区間（決め手）と、いちばん悪かった区間（足りなかった）を1行にし、調教した区間が決め手なら「効いた」と書く。
 */
import { describe, expect, it } from 'vitest';
import { keySection, raceKeyLine } from '../src/core/duckmemo.ts';
import type { Course } from '../src/core/duckrace.ts';

/** 陸・水・空が1つずつのコース。 */
const course = {
  segments: [
    { kind: 'run', len: 100 },
    { kind: 'swim', len: 150 },
    { kind: 'fly', len: 50 },
  ],
} as Pick<Course, 'segments'>;

/** 8羽の区間タイム（陸・水・空の順）。0番が自分。mine の区間の順位になるように、ほかの7羽を並べる。 */
function splitsFor(rank: [number, number, number]): number[][] {
  return Array.from({ length: 8 }, (_, j) => (j === 0 ? [10, 10, 10] : rank.map((r) => (j < r ? 9 : 11))));
}

describe('決め手の1行（D315）', () => {
  it('水の区間で1位・空で7位、調教が泳ぎこみ: 決め手は水（調教が効いた）、足りなかったのは空', () => {
    const line = raceKeyLine({ splits: splitsFor([4, 1, 7]) }, 0, course, 'swim', 8);
    expect(line).toBe('決め手は水の区間（1位）。泳ぎこみが効いた。足りなかったのは空の区間（7位）');
  });

  it('調教した区間が決め手でなければ「効いた」とは書かない', () => {
    const line = raceKeyLine({ splits: splitsFor([2, 4, 3]) }, 0, course, 'fly', 8);
    expect(line).toBe('決め手は陸の区間（2位）');
  });

  it('良い区間も悪い区間もなければ、何も書かない（中くらいばかりのときに文を足さない）', () => {
    expect(raceKeyLine({ splits: splitsFor([4, 4, 4]) }, 0, course, 'run', 8)).toBe('');
  });

  it('コースにない区間は数えない', () => {
    const runOnly = { segments: [{ kind: 'run', len: 300 }] } as Pick<Course, 'segments'>;
    expect(raceKeyLine({ splits: splitsFor([8, 1, 1]) }, 0, runOnly, 'run', 8)).toBe('足りなかったのは陸の区間（8位）');
  });
});

describe('負けたレースの1行（D330。辛口レビュー第5回の「6着なのに『決め手は』」）', () => {
  it('1着でなければ「決め手」と言わず「よかったのは」。調教が効いたことは書く', () => {
    const line = raceKeyLine({ splits: splitsFor([1, 4, 6]) }, 0, course, 'run', 8, 6);
    expect(line).toBe('よかったのは陸の区間（1位）。走りこみが効いた。足りなかったのは空の区間（6位）');
  });

  it('1着なら、これまでどおり「決め手」', () => {
    expect(raceKeyLine({ splits: splitsFor([1, 4, 4]) }, 0, course, 'swim', 8, 1)).toBe('決め手は陸の区間（1位）');
  });
});

describe('決め手の区間（結果の画面の行と、動画のカモを探す道具が同じものを使う。6回目のレビュー）', () => {
  it('区間の順位がいちばんよい区間（コースにない区間の 0 は数えない。同じ順位なら前の区間）', () => {
    expect(keySection([0, 2, 5])).toBe('swim');
    expect(keySection([2, 2, 0])).toBe('run');
  });

  it('いちばんよくても KEY_GOOD_RANK 位より下なら、行が出ないので、なし', () => {
    expect(keySection([4, 5, 6])).toBeUndefined();
    expect(keySection([0, 0, 0])).toBeUndefined();
    expect(keySection([])).toBeUndefined();
  });
});
