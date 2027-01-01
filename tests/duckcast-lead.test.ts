/**
 * 実況と、順位の帯の食いちがい（D459 の7周目。src/core/duckcast.ts・src/web/duck/talkqueue.ts・camera.ts）のテスト。
 * 辛口レビューの「字は『11番が先頭をうばった』、帯の先頭は6番。どっちだ」。
 */
import { describe, expect, it } from 'vitest';
import { castEvents, type CastEvent } from '../src/core/duckcast.ts';
import { SLOT } from '../src/core/duckslots.ts';
import { winAfter } from '../src/core/duckstory.ts';
import * as talk from '../src/core/ducktalk.ts';
import type { RaceEvent, RaceResult } from '../src/core/duckrace.ts';
import { director } from '../src/web/duck/camera.ts';
import { orderHtml } from '../src/web/duck/race-screen.ts';
import { nextTalk, pushTalk, TALK_GAP_MS, TALK_TURN_GAP_MS } from '../src/web/duck/talkqueue.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

/** コースの長さ（m。先頭は 1 tick に 1m 進む）。 */
const LEN = 100;
/** 出走表（2番が自分のカモ）。 */
const FIELD = ['アオ', 'ジブン', 'ミドリ', 'キイロ', 'シロ', 'クロ'].map((name, i) => ({ lane: i + 1, name, ...(i === 1 && { isPlayer: true }) }));
/** 見本のレース。rows は [先頭の進み（m）, 各カモの先頭との差（m）]。goals は、1着から遅れた tick。 */
function race(rows: readonly (readonly [number, readonly number[]])[], goals: readonly number[], events: RaceEvent[] = []): RaceResult {
  const track = Array.from({ length: LEN + 1 }, (_, tick) => rows.findLast(([from]) => from <= tick)![1].map((behind) => tick - behind));
  const finish = goals.map((late) => LEN + late);
  const order = [...finish.keys()].toSorted((a, b) => finish[a]! - finish[b]!);
  return { track, lat: [], order, finish, splits: [], table: [], events, effects: [], obstacles: [] };
}
/** 画面に出す実況。 */
const cast = (result: RaceResult, seed = 1): CastEvent[] => castEvents(result, FIELD, LEN, seed);

describe('だれが先頭かを言う行に、そのカモの印をつける', () => {
  it('先頭の名前を言う行は、lead に先頭のカモを持つ', () => {
    const rows = [
      [0, [0, 12, 3, 6, 9, 15]],
      [70, [9, 12, 0, 6, 9, 15]],
    ] as const;
    const events: RaceEvent[] = [{ tick: 40, who: 'kuma', text: talk.PACE_TALK.slow }];
    const lines = cast(race(rows, [6, 12, 0, 4, 8, 14], events));
    expect(lines.find((line) => line.tick === 40)?.lead).toBe(0);
    expect(lines.find((line) => line.cue === 'turn')?.lead).toBe(2);
  });

  it('出すときに先頭が替わっていたら、その行は出さない', () => {
    const late = pushTalk({ wait: [], lastAt: -Infinity }, { html: 'old', key: true, lead: 3 }, 0);
    expect(nextTalk(late, 100, 5).show).toBeNull();
    expect(nextTalk(late, 100, 3).show?.html).toBe('old');
    expect(nextTalk(late, 100).show?.html).toBe('old');
  });
});

/** スタートの様子の行（自分のカモ）。 */
const start = (text: string, toward: 1 | -1): RaceEvent => ({ tick: 10, who: 'kuma', text: `2番 ジブン、${text}`, i: 1, stat: 'temper', dir: toward });
/** その並びのレースで、その行が出るか。 */
const said = (rows: readonly (readonly [number, readonly number[]])[], event: RaceEvent): boolean =>
  cast(race(rows, [0, 2, 4, 6, 8, 10], [event])).some((line) => line.text === event.text);

describe('自分のカモを、うそでけなさない', () => {
  it('順位を上げているあいだは「下がっていく」と言わない', () => {
    const rows = [
      [0, [0, 3, 6, 9, 12, 15]],
      [60, [0, 20, 6, 9, 12, 15]],
      [72, [0, 10, 6, 9, 12, 15]],
    ] as const;
    const turns = cast(race(rows, [0, 6, 2, 4, 8, 10])).filter((line) => line.cue === 'turn' && line.tick >= 72);
    expect(turns.filter((line) => /かわされ|下がって/.test(line.text))).toEqual([]);
  });

  it('線の手前では、下がった自分のカモより、先頭の争いを言う（勝つカモの名前が、ゴールまで一度も出なかった）', () => {
    const rows = [
      [0, [0, 3, 6, 9, 12, 15]],
      [85, [0, 20, 6, 9, 12, 15]],
    ] as const;
    const last = cast(race(rows, [0, 12, 2, 4, 6, 8])).findLast((line) => line.cue === 'turn');
    expect(last?.text).toMatch(/1番 アオ/);
    expect(last?.text).not.toMatch(/ジブン/);
  });

  it('うしろのほうにいるのに「気合十分の飛び出し」、前にいるのに「おっとりしたスタート」と言わない', () => {
    const [fast, slow] = [start('気合十分の飛び出し！', 1), start('おっとりしたスタート', -1)];
    const back = [[0, [0, 15, 3, 6, 9, 12]]] as const;
    const front = [[0, [3, 0, 6, 9, 12, 15]]] as const;
    expect([said(back, fast), said(front, fast)]).toEqual([false, true]);
    expect([said(back, slow), said(front, slow)]).toEqual([true, false]);
  });
});

describe('先頭を明けわたしたとき', () => {
  it('「まだ先頭！」のあとに抜かれたら、その場で「かわされた」と言う（帯は2番手なのに「ゆずらない！」が残っていた）', () => {
    const rows = [
      [0, [3, 0, 6, 9, 12, 15]],
      [82, [0, 2, 6, 9, 12, 15]],
    ] as const;
    const turns = cast(race(rows, [0, 2, 4, 6, 8, 10])).filter((line) => line.cue === 'turn');
    // すぐ前の「まだ先頭！」は、近すぎるので言わない（D460）
    expect(turns[0]).toMatchObject({ tick: 82, i: 1, lead: 0 });
    expect(turns[0]!.text).toMatch(/1番 アオにかわされた/);
    expect(turns.slice(1).some((line) => line.text.includes('かわされた'))).toBe(false);
  });
});

describe('先頭を明けわたして、取り返さなかったとき', () => {
  it('抜かれる前の先頭を、「先頭へ！」と言い直さない', () => {
    const rows = [
      [0, [3, 0, 6, 9, 12, 15]],
      [92, [0, 2, 6, 9, 12, 15]],
    ] as const;
    const turns = cast(race(rows, [0, 2, 4, 6, 8, 10])).filter((line) => line.cue === 'turn');
    expect(turns.at(-1)).toMatchObject({ tick: 92, lead: 0 });
    expect(new Set(turns.map((line) => line.tick)).size).toBe(turns.length);
  });
});

describe('作戦を忘れた行', () => {
  it('「差し」「自在」は、作戦を選ぶ画面の言葉（後ろから・まんなか・前へ）で言う', () => {
    const forgot: RaceEvent = { tick: 12, who: 'kitsune', text: '2番 ジブン、作戦（差し）を忘れて、自在で走っている', i: 1, stat: 'wits', dir: -1 };
    const text = cast(race([[0, [0, 3, 6, 9, 12, 15]]], [0, 2, 4, 6, 8, 10], [forgot])).find((line) => line.tick === 12)?.text;
    expect(text).toBe('2番 ジブン、後ろからの作戦を忘れて、まんなかを走っている');
    expect(toEnglish(text!)).toBe('#2 ジブン forgot the plan (back) and is in the middle');
  });
});

describe('作戦を忘れた行の出る時', () => {
  it('レースの計算は4tick目に言うので、スタートの行のすぐあとに言い直す（近すぎて、一度も画面に出ていなかった。D460）', () => {
    const start: RaceEvent = { tick: 0, who: 'kuma', text: '6羽のゲートが開いた！' };
    const forgot: RaceEvent = { tick: 4, who: 'kitsune', text: '2番 ジブン、作戦（差し）を忘れて、自在で走っている', i: 1, stat: 'wits', dir: -1 };
    const lines = cast(race([[0, [0, 3, 6, 9, 12, 15]]], [0, 2, 4, 6, 8, 10], [start, forgot]));
    expect(lines[0]?.tick).toBe(0);
    expect(lines[1]?.text).toContain('作戦を忘れて');
    expect(lines[1]?.tick).toBe(SLOT);
  });
});

describe('写真判定のあいだの順位の帯', () => {
  const view = { races: 3, done: false };

  it('争っている2羽を番号の順に並べ、「先頭」と言わない（答えを見せて「どっちだ」と聞いていた）', () => {
    const html = orderHtml([3, 1, 0, 2, 4, 5], FIELD, { ...view, photo: [3, 1] });
    expect(html).not.toMatch(/先頭|番手/);
    expect(html).toMatch(/判定中/);
    expect(html.indexOf('mine')).toBeLessThan(html.indexOf('ochip "'));
    expect(orderHtml([1, 3, 0, 2, 4, 5], FIELD, { ...view, photo: null })).toMatch(/先頭/);
  });
});

describe('接戦は、接戦と言う', () => {
  it('ハプニングのあったカモが、2着と同じタイムで勝ったら、くちばしの差と言う', () => {
    expect(winAfter('6番 クロ', 'trip', true)).toBe('6番 クロ、ころんでも、くちばしの差で1着！');
    const close = race([[0, [0, 3, 6, 9, 12, 15]]], [0, 0.3, 4, 6, 8, 10], [{ tick: LEN, who: 'kuma', text: '1番 アオ、1着でゴール！' }]);
    close.effects.push({ i: 0, kind: 'trip', from: 20, to: 30 });
    expect(cast(close).find((line) => line.tick === LEN)?.text).toBe('1番 アオ、ころんでも、くちばしの差で1着！');
  });
});

describe('自分のカモのハプニングの行は、読めるだけ残す', () => {
  it('順位を見て言う行も、ハプニングの行のあとは、ふつうの間をあける（転んだ行がすぐ消えて、ゴールで初めて「ころんでも」と聞いた）', () => {
    let queue = pushTalk({ wait: [], lastAt: -Infinity }, { html: 'trip', key: true, first: true }, 0);
    queue = nextTalk(queue, 0).q;
    queue = pushTalk(queue, { html: 'turn', key: true, turn: true }, 100);
    expect(nextTalk(queue, TALK_TURN_GAP_MS).show).toBeNull();
    expect(nextTalk(queue, TALK_GAP_MS).show?.html).toBe('turn');
  });
});

describe('羽数の多いレースは、大きさを変えない', () => {
  it('8羽をこえるレースでは、ハプニングにも勝ったカモにも寄らない（先頭が絵の外に出て「先頭のいないレース」だった）', () => {
    const camera = director(2, 12);
    camera.mishap(1000, 0.2);
    expect(camera.look(1000)).toBeNull();
    camera.goal(2, 9000, true);
    expect(camera.look(9000)).toBeNull();
    const few = director(2, 8);
    few.mishap(1000, 0.2);
    expect(few.look(1000)).not.toBeNull();
  });
});
