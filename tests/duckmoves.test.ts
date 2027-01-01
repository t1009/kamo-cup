/**
 * 実況が、自分のカモの順位の動きを落とさない（D460 の1周目。src/core/duckmoves.ts）のテスト。
 * 辛口レビューの「5羽抜きの最中に、字は『抜かれて火がついた！』のまま」「3番手を10秒守ったのに、実況は一度も呼ばない」。
 */
import { describe, expect, it } from 'vitest';
import { castEvents, type CastEvent } from '../src/core/duckcast.ts';
import { ownMoves } from '../src/core/duckmoves.ts';
import type { RaceEvent, RaceResult } from '../src/core/duckrace.ts';
import { SLOT } from '../src/core/duckslots.ts';
import * as talk from '../src/core/ducktalk.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

/** コースの長さ（m。先頭は 1 tick に 1m 進む）。 */
const LEN = 100;
/** 出走表（2番が自分のカモ）。 */
const FIELD = ['アオ', 'ジブン', 'ミドリ', 'キイロ', 'シロ', 'クロ'].map((name, i) => ({ lane: i + 1, name, ...(i === 1 && { isPlayer: true }) }));
/** 並び: [先頭の進み（m）, 各カモの先頭との差（m）]。 */
type Rows = readonly (readonly [number, readonly number[]])[];
/** 見本のレース。goals は、1着から遅れた tick。 */
function race(rows: Rows, goals: readonly number[], events: RaceEvent[] = []): RaceResult {
  const track = Array.from({ length: LEN + 1 }, (_, tick) => rows.findLast(([from]) => from <= tick)![1].map((behind) => tick - behind));
  const finish = goals.map((late) => LEN + late);
  const order = [...finish.keys()].toSorted((a, b) => finish[a]! - finish[b]!);
  return { track, lat: [], order, finish, splits: [], table: [], events, effects: [], obstacles: [] };
}
/** 画面に出す実況。 */
const cast = (result: RaceResult, seed = 1): CastEvent[] => castEvents(result, FIELD, LEN, seed);
/** 自分のカモの行のうち、from から to までのもの。 */
const mine = (events: readonly CastEvent[], from: number, to: number): string[] =>
  events.filter((event) => event.i === 1 && event.tick >= from && event.tick <= to).map((event) => event.text);

/** 41 より前は、もっと大事な行でいっぱい。 */
const crowded = (tick: number): boolean => tick < 41;

describe('自分のカモの順位が動いたとき', () => {
  it('動いて、そのままになった時刻を見つける。一瞬だけ入れ替わったのは数えない', () => {
    const steps: Rows = [
      [0, [0, 9, 3, 6, 12, 15]],
      [40, [0, 5, 3, 6, 12, 15]],
      [60, [0, 2, 3, 6, 12, 15]],
      [61, [0, 5, 3, 6, 12, 15]],
    ];
    const { track } = race(steps, [0, 2, 1, 3, 4, 5]);
    expect(ownMoves({ track, me: 1, from: 20, to: 94 }).map(({ tick }) => tick)).toEqual([40]);
  });

  it('直線の前でも、前の3番手までに上がったら、すぐ言う', () => {
    const steps: Rows = [
      [0, [0, 12, 3, 6, 9, 15]],
      [45, [0, 5, 3, 6, 9, 15]],
    ];
    expect(mine(cast(race(steps, [0, 2, 1, 3, 4, 5])), 45, 47).join('')).toMatch(/2番 ジブン.*3番手/);
  });

  it('前の3番手から下がったら、直線の前でも言う', () => {
    const steps: Rows = [
      [0, [0, 2, 3, 6, 9, 15]],
      [45, [0, 12, 3, 6, 9, 15]],
    ];
    expect(mine(cast(race(steps, [0, 5, 1, 2, 3, 6])), 45, 47).join('')).toMatch(/ジブン.*(かわされ|下がって)/);
  });

  it('言えなかった動きのせいで、次の動きまで黙らない', () => {
    const steps: Rows = [
      [0, [0, 24, 3, 6, 9, 15]],
      [30, [0, 12, 3, 6, 9, 15]],
      [32, [0, 8, 3, 6, 9, 15]],
      [41, [0, 5, 3, 6, 9, 15]],
      [55, [0, 2, 3, 6, 9, 15]],
    ];
    const { track } = race(steps, [0, 1, 2, 3, 4, 5]);
    expect(ownMoves({ track, me: 1, from: 20, to: 94, busy: crowded }).map(({ tick }) => tick)).toEqual([41, 55]);
  });

  it('後ろのほうで1つ入れ替わっただけなら、言わない', () => {
    const steps: Rows = [
      [0, [0, 12, 3, 6, 9, 15]],
      [45, [0, 16, 3, 6, 9, 15]],
    ];
    expect(mine(cast(race(steps, [0, 6, 1, 2, 3, 5])), 45, 47)).toEqual([]);
  });
});

describe('動きのないあいだも、自分のカモを忘れない', () => {
  it('まんなかで、いまの順位を言う。前の3番手なら「いい位置」', () => {
    const near = cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 2, 1, 3, 4, 5]));
    expect(mine(near, 25, 70).some((text) => text.includes('3番手'))).toBe(true);
    const far = cast(race([[0, [0, 14, 3, 6, 9, 15]]], [0, 4, 1, 2, 3, 5]));
    expect(mine(far, 25, 70).some((text) => text.includes('5番手'))).toBe(true);
  });

  it('自分のカモの行が近くにあれば、足さない', () => {
    const own: RaceEvent[] = [30, 45, 60].map((tick) => ({ tick, who: 'kuma', text: `2番 ジブン、石につまずいた${String(tick)}`, i: 1, hap: 'trip' }));
    const lines = cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 2, 1, 3, 4, 5], own));
    expect(mine(lines, 25, 70)).toEqual(own.map((event) => event.text));
  });
});

describe('絵と食いちがう行', () => {
  it('抜かれていないのに「抜かれて火がついた」と言わない', () => {
    const fire: RaceEvent = { tick: 44, who: 'kuma', text: '4番 キイロ、抜かれて火がついた！', i: 3, trait: 'makezugirai', hap: 'fire' };
    const texts = (rows: Rows) => cast(race(rows, [0, 2, 1, 3, 4, 5], [fire])).map((event) => event.text);
    expect(texts([[0, [0, 6, 3, 9, 12, 15]]])).not.toContain(fire.text);
    const passed: Rows = [
      [0, [0, 10, 3, 9, 12, 15]],
      [35, [0, 6, 3, 9, 12, 15]],
    ];
    expect(texts(passed)).toContain(fire.text);
  });

  it('すぐあとに順位を上げるのに「ひるんでしまった」と言わない', () => {
    const scared: RaceEvent = { tick: 40, who: 'kitsune', text: '2番 ジブン、競り合いで、ひるんでしまった……', i: 1, stat: 'grit', dir: -1 };
    const rising: Rows = [
      [0, [0, 9, 3, 6, 12, 15]],
      [46, [0, 2, 3, 6, 12, 15]],
    ];
    expect(cast(race(rising, [0, 1, 2, 3, 4, 5], [scared])).map((event) => event.text)).not.toContain(scared.text);
  });

  it('「くちばしの差」は、写真判定になる差のときだけ言う（0.3秒差の勝ちでも言っていた）', () => {
    const win: RaceEvent = { tick: LEN, who: 'kuma', text: talk.TALK_GOAL.close[0]!('1番 アオ') };
    const last = (late: number) => cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 3, late, 4, 5, 6], [win])).find((event) => event.tick === LEN)?.text;
    expect(last(0.3)).toMatch(/くちばしの差/);
    expect(last(0.9)).toMatch(/^1番 アオ、3番 ミドリを(おさえて|ふりきって)1着！$/);
  });

  it('空の区間でも使う「内」の行に、「ラチ」と言わない', () => {
    const rail = talk.TALK_RAIL.map((say, k): RaceEvent => ({ tick: 30 + k * SLOT, who: 'kuma', text: say('2番 ジブン'), i: 1 }));
    const texts = cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 2, 1, 3, 4, 5], rail)).map((event) => event.text);
    expect(texts.filter((text) => text.includes('ラチ'))).toEqual([]);
    expect(texts.filter((text) => text.includes('内'))).toHaveLength(2);
  });
});

describe('英語', () => {
  it('足した言いまわしが、どれも英語になる', () => {
    const [a, b] = ['3番 モナカ', '12番 クルリ'];
    const lines = [
      ...talk.TALK_SIDE.map((say) => say(a, b)),
      ...talk.TALK_UP.map((say) => say(a, b)),
      ...talk.TALK_GOOD_SPOT.map((say) => say(a, 3, b)),
      ...talk.TALK_SPOT.map((say) => say(a, 6, b)),
      ...talk.TALK_LEADING.map((say) => say(a)),
      ...Object.values(talk.TALK_NARROW).flatMap((pool) => pool.flatMap((say) => [say(a, b), talk.TALK_MY_WIN(say(a, b))])),
      talk.TALK_LED_GOAL(a, 2),
      '3番 モナカ、内につけた',
      '3番 モナカ、内をするする進む',
    ];
    for (const text of lines) expect(toEnglish(text).replace('モナカ', '').replace('クルリ', ''), text).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });
});
