/**
 * 実況を、起きたその時に言う（D460 の2周目。src/core/duckslots.ts・src/core/duckcast.ts）のテスト。
 * 辛口レビューの「6番手から2番手へ上がる一生の見せ場に、実況は、もうすんだ追い抜きを順に言っている」
 * 「勝ったカモの名前を、ゴールするまで一度も呼ばない」「作戦を忘れたことを、レース中はひとことも言わない」。
 */
import { describe, expect, it } from 'vitest';
import { castEvents, type CastEvent } from '../src/core/duckcast.ts';
import type { RaceEvent, RaceResult } from '../src/core/duckrace.ts';
import { SLOT, spread } from '../src/core/duckslots.ts';
import * as talk from '../src/core/ducktalk.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

/** コースの長さ（m。先頭は 1 tick に 1m 進む）。 */
const LEN = 100;
/** 出走表（2番が自分のカモ）。 */
const FIELD = ['アオ', 'ジブン', 'ミドリ', 'キイロ', 'シロ', 'クロ'].map((name, i) => ({ lane: i + 1, name, ...(i === 1 && { isPlayer: true }) }));
/** 並び: [先頭の進み（m）, 各カモの先頭との差（m）]。 */
type Rows = readonly (readonly [number, readonly number[]])[];
/** 見本のレースに足すもの。 */
type More = Partial<Pick<RaceResult, 'events' | 'effects'>>;
/** 見本のレース。goals は、1着から遅れた tick。 */
function race(rows: Rows, goals: readonly number[], more: More = {}): RaceResult {
  const track = Array.from({ length: LEN + 1 }, (_, tick) => rows.findLast(([from]) => from <= tick)![1].map((behind) => tick - behind));
  const finish = goals.map((late) => LEN + late);
  const order = [...finish.keys()].toSorted((a, b) => finish[a]! - finish[b]!);
  return { track, lat: [], order, finish, splits: [], table: [], events: [], effects: [], obstacles: [], ...more };
}
/** 画面に出す実況。 */
const cast = (result: RaceResult, seed = 1): CastEvent[] => castEvents(result, FIELD, LEN, seed);
/** その時刻のあいだの実況の文。 */
const between = (events: readonly CastEvent[], from: number, to: number): string =>
  events
    .filter(({ tick }) => tick >= from && tick <= to)
    .map(({ text }) => text)
    .join('／');
/** 並びの変わらないレース（自分のカモは5番手）。 */
const STILL: Rows = [[0, [0, 12, 3, 6, 9, 15]]];
const STILL_GOALS = [0, 5, 1, 2, 3, 6];

describe('行を、読める間をあけて置く', () => {
  it('近い行どうしは、大事なほうだけを残す。遅らせて出すことはしない', () => {
    const lines = [
      { tick: 20, rank: 1, id: 'chat' },
      { tick: 20 + SLOT - 1, rank: 5, id: 'move' },
      { tick: 20 + SLOT * 2, rank: 2, id: 'other' },
    ];
    expect(spread(lines, ({ rank }) => rank).map(({ id }) => id)).toEqual(['move', 'other']);
  });

  it('同じ大事さなら、先の行を残し、時刻の順に返す', () => {
    const lines = [
      { tick: 30, id: 'b' },
      { tick: 25, id: 'a' },
      { tick: 60, id: 'c' },
    ];
    expect(spread(lines, () => 1).map(({ id }) => id)).toEqual(['a', 'c']);
  });
});

describe('レースを動かしたカモの名前を呼ぶ', () => {
  it('うしろから先頭に立ったカモを、立ったその時に言う', () => {
    const steps: Rows = [
      [0, [0, 12, 3, 6, 9, 15]],
      [80, [2, 12, 3, 6, 9, 0]],
    ];
    expect(between(cast(race(steps, [1, 5, 2, 3, 4, 0])), 80, 82)).toMatch(/6番 クロ.*先頭/);
  });

  it('2番手・3番手に上がったら、何番手かを言う', () => {
    const steps: Rows = [
      [0, [0, 12, 3, 6, 9, 15]],
      [45, [0, 2, 3, 6, 9, 15]],
    ];
    expect(between(cast(race(steps, [0, 1, 2, 3, 4, 5])), 45, 47)).toMatch(/2番 ジブン.*2番手/);
  });
});

describe('結果に出る負けのわけを、レースの中で言う', () => {
  it('作戦を忘れた行は、同じころに様子の行があっても残す', () => {
    const events: RaceEvent[] = [
      { tick: 10, who: 'kitsune', text: '2番 ジブン、おっとりしたスタート', i: 1, stat: 'temper', dir: -1 },
      { tick: 24, who: 'kitsune', text: '2番 ジブン、作戦（差し）を忘れて、自在で走っている', i: 1, stat: 'wits', dir: -1 },
    ];
    expect(between(cast(race(STILL, STILL_GOALS, { events })), 20, 30)).toContain('作戦を忘れて');
  });

  it('飛び立つのをためらって足が止まったら、性格の行を言ったあとでも言う', () => {
    const effects: RaceResult['effects'] = [{ i: 1, kind: 'sweat', from: 50, to: 60, slowed: true }];
    const line = cast(race(STILL, STILL_GOALS, { effects })).find(({ tick, hap }) => tick === 50 && hap === 'sweat');
    expect(line?.text).toBe('2番 ジブン、飛び立つのをためらった……');
  });
});

describe('絵と食いちがう様子の行を言わない', () => {
  it('先頭でないカモに「先頭に立ってノリノリ」と言わない', () => {
    const events: RaceEvent[] = [{ tick: 40, who: 'kuma', text: '3番 ミドリ、先頭に立ってノリノリ！', i: 2, trait: 'ochoshi' }];
    expect(between(cast(race(STILL, STILL_GOALS, { events })), 30, 50)).not.toContain('ノリノリ');
  });

  it('負けずぎらいのカモに「ひるんでしまった」と言わない', () => {
    const events: RaceEvent[] = [{ tick: 40, who: 'kitsune', text: '2番 ジブン、競り合いで、ひるんでしまった……', i: 1, stat: 'grit', dir: -1 }];
    const field = FIELD.map((duck) => ({ ...duck, ability: { quirk: 'makezugirai' as const } }));
    expect(between(castEvents(race(STILL, STILL_GOALS, { events }), field, LEN, 1), 30, 50)).not.toContain('ひるんで');
  });

  it('ずっといちばん後ろのカモに「前をうかがう」「まだ、あせらない」と言わない', () => {
    const last: Rows = [[0, [0, 15, 3, 6, 9, 12]]];
    const texts = [1, 2, 3, 4].map((seed) => between(cast(race(last, [0, 6, 1, 2, 3, 4]), seed), 25, 70));
    expect(texts.join('')).not.toMatch(/うかがう|あせらない/);
    expect(texts.join('')).toMatch(/いちばん後ろ/);
  });
});

describe('ゴールの一言', () => {
  it('線の手前でかわして上がったら、そのことを言う', () => {
    const steps: Rows = [
      [0, [0, 4, 3, 6, 9, 15]],
      [LEN - 3, [0, 2, 3, 6, 9, 15]],
    ];
    expect(cast(race(steps, [0, 2, 3, 4, 5, 6])).find(({ cue }) => cue === 'own')?.text).toBe('2番 ジブン、ゴール前でかわして2着！');
  });
});

describe('英語', () => {
  it('新しい言いまわしは、どれも英語になる', () => {
    const [me, rival] = ['2番 Jibun', '3番 Midori'];
    const lines = [
      ...talk.TALK_CLIMB.second.map((say) => say(me)),
      ...talk.TALK_CLIMB.third.map((say) => say(me)),
      ...talk.TALK_TAIL.map((say) => say(me)),
      ...talk.TALK_STUCK.map((say) => say(me, 5, rival)),
      ...talk.TALK_HEAVY.map((say) => say(me)),
      ...talk.TALK_UP.map((say) => say(me, rival)),
      talk.TALK_LATE_PASS(me, 2),
    ];
    for (const line of lines) expect(toEnglish(line), line).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });
});
