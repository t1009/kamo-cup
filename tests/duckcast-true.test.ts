/**
 * 実況が、すんだことや、起きていないことを言わない（D460 の5周目。src/core/duckcast.ts・duckmoves.ts）のテスト。
 * 辛口レビューの「『先頭を守りきれず3着！』。一度も先頭に立っていない」「『ぐんと伸びる』の字が出たまま、5番手に下がっている」「ずっと4番手なのに『下がっていく……』」。
 */
import { describe, expect, it } from 'vitest';
import { castEvents, type CastEvent } from '../src/core/duckcast.ts';
import { ownMoves } from '../src/core/duckmoves.ts';
import type { RaceEvent, RaceResult } from '../src/core/duckrace.ts';
import * as talk from '../src/core/ducktalk.ts';

/** コースの長さ（m。先頭は 1 tick に 1m 進む）と、先頭がゴールしたあとも記録がつづく時間（tick）。 */
const LEN = 100;
const AFTER = 20;
/** 出走表（2番が自分のカモ）。 */
const FIELD = ['アオ', 'ジブン', 'ミドリ', 'キイロ', 'シロ', 'クロ'].map((name, i) => ({ lane: i + 1, name, ...(i === 1 && { isPlayer: true }) }));
/** 並び: [先頭の進み（m）, 各カモの先頭との差（m）]。 */
type Rows = readonly (readonly [number, readonly number[]])[];
/** 見本のレース。ゴールしたカモは、線の上で止まる（本物の記録と同じ）。 */
function race(rows: Rows, goals: readonly number[], events: RaceEvent[] = []): RaceResult {
  const track = Array.from({ length: LEN + AFTER }, (_, tick) => rows.findLast(([from]) => from <= tick)![1].map((behind) => Math.min(LEN, tick - behind)));
  const finish = goals.map((late) => LEN + late);
  const order = [...finish.keys()].toSorted((a, b) => finish[a]! - finish[b]!);
  return { track, lat: [], order, finish, splits: [], table: [], events, effects: [], obstacles: [] };
}
/** 画面に出す実況。 */
const cast = (result: RaceResult): CastEvent[] => castEvents(result, FIELD, LEN, 1);

describe('起きていないことを言わない', () => {
  it('一度も先頭に立っていないカモに「先頭を守りきれず」と言わない（1着がゴールしたあとの並びは、見ない）', () => {
    const own = cast(race([[0, [9, 3, 0, 12, 15, 18]]], [9, 3, 0, 12, 15, 18])).find((line) => line.cue === 'own')!;
    expect(own.text).toBe('2番 ジブン、2着でゴール！');
  });
  it('順位も上がらず、差もつまらないカモに「ぐんと伸びる」と言わない', () => {
    const spurt: RaceEvent = { tick: 66, who: 'kuma', i: 1, text: talk.TALK_SPURT[0]!('2番 ジブン') };
    const rows = [
      [0, [0, 9, 3, 6, 12, 15]],
      [92, [0, 5, 3, 6, 12, 15]],
    ] as const;
    expect(cast(race(rows, [0, 5, 3, 6, 12, 15], [spurt])).some(({ text }) => text === spurt.text)).toBe(false);
  });
  it('ずっと前に上がってきたカモを「うしろから来た」と言わない', () => {
    const rows = [
      [0, [0, 15, 3, 6, 12, 9]],
      [52, [0, 15, 3, 6, 2, 9]],
    ] as const;
    const said = cast(race(rows, [0, 15, 3, 6, 2, 9])).filter(({ tick, text }) => tick > 70 && text.includes('シロ') && text.includes('うしろから'));
    expect(said).toEqual([]);
  });
  it('すぐに変わる順位を、いまの順位として言わない', () => {
    const rows = [
      [0, [0, 6, 3, 9, 12, 15]],
      [32, [0, 10, 3, 9, 12, 15]],
    ] as const;
    const said = cast(race(rows, [0, 10, 3, 9, 12, 15])).filter(({ tick, spot }) => spot && tick >= 24 && tick < 32);
    expect(said).toEqual([]);
  });
});

describe('すんだ動きを、あとから言わない', () => {
  /** 45 で3番手から5番手へ下がったまま。 */
  const fell: Rows = [
    [0, [0, 5, 3, 6, 9, 15]],
    [45, [0, 12, 3, 6, 9, 15]],
  ];
  it('下がったときに大事な行があって言えなかったら、あとから「かわされた」と言わない', () => {
    const { track } = race(fell, [0, 12, 3, 6, 9, 15]);
    expect(ownMoves({ track, me: 1, from: 20, to: 94, busy: (tick) => tick < 52 })).toEqual([]);
    expect(ownMoves({ track, me: 1, from: 20, to: 94, busy: (tick) => tick < 48 }).map(({ tick }) => tick)).toEqual([48]);
  });
  it('「〇羽まとめて」は、いま抜いた数だけを数える', () => {
    const rows: Rows = [
      [0, [0, 16, 3, 6, 9, 12]],
      [30, [0, 10, 3, 6, 9, 12]],
      [60, [0, 2, 3, 6, 9, 12]],
    ];
    const { track } = race(rows, [0, 2, 3, 6, 9, 12]);
    const last = ownMoves({ track, me: 1, from: 20, to: 94 }).at(-1)!;
    expect(last.was.rank[1]! - last.now.rank[1]!).toBe(3);
  });
});

describe('先頭争いより先に、後ろのカモのひとことを言わない', () => {
  it('天気を楽しむ後ろのカモは、自分のカモの行に近ければ、ゆずる', () => {
    const fan: RaceEvent = { tick: 24, who: 'kuma', text: '6番 クロ、雨なのに気持ちよさそう！' };
    const lines = cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 6, 3, 9, 12, 15], [fan]));
    expect(lines.some(({ text }) => text === fan.text)).toBe(false);
  });
});
