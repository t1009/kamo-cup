/**
 * 実況が、自分のカモを忘れない（D460 の4周目。src/core/duckcast.ts）のテスト。
 * 辛口レビューの「大一番で、うちのカモは10秒も3番手にいた。実況は一度も名前を呼ばなかった」「先頭のカモが丸太でひっくり返ったのに、ふれない」「『ゴール前の競り合いを制して1着！』が4戦中3戦」。
 */
import { describe, expect, it } from 'vitest';
import { castEvents, type CastEvent } from '../src/core/duckcast.ts';
import { courseLength, newCareer, nextField, raceOptions, rulesOf, simulateRace, type RaceEvent, type RaceResult } from '../src/core/duckrace.ts';
import * as talk from '../src/core/ducktalk.ts';

/** コースの長さ（m。先頭は 1 tick に 1m 進む）。 */
const LEN = 100;
/** 出走表（2番が自分のカモ）。 */
const FIELD = ['アオ', 'ジブン', 'ミドリ', 'キイロ', 'シロ', 'クロ'].map((name, i) => ({ lane: i + 1, name, ...(i === 1 && { isPlayer: true }) }));
/** 見本のレース（rows は [先頭の進み（m）, 各カモの先頭との差（m）]）。 */
function race(rows: readonly (readonly [number, readonly number[]])[], goals: readonly number[], events: RaceEvent[] = []): RaceResult {
  const track = Array.from({ length: LEN + 1 }, (_, tick) => rows.findLast(([from]) => from <= tick)![1].map((behind) => tick - behind));
  const finish = goals.map((late) => LEN + late);
  const order = [...finish.keys()].toSorted((a, b) => finish[a]! - finish[b]!);
  return { track, lat: [], order, finish, splits: [], table: [], events, effects: [], obstacles: [] };
}
/** 画面に出す実況。 */
const cast = (result: RaceResult, seed = 1): CastEvent[] => castEvents(result, FIELD, LEN, seed);
/** 自分のカモの話か。 */
const isOwn = ({ text }: CastEvent): boolean => text.includes('ジブン');

describe('自分のカモを忘れない', () => {
  it('順位が変わらなくても、まんなかで3回は名前を呼ぶ。同じ文は2度言わない', () => {
    const lines = cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 6, 3, 9, 12, 15]))
      .filter((line) => isOwn(line) && line.tick < 80)
      .map(({ text }) => text);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(new Set(lines).size).toBe(lines.length);
  });
  it('後ろのほうのカモのひとことより、自分のカモのいまの順位を言う', () => {
    const others: RaceEvent[] = [30, 36, 42, 48, 54, 60].map((tick, k) => ({
      tick,
      who: 'kuma',
      i: 5,
      trait: k % 2 ? 'medachi' : 'kuishinbo',
      text: '6番 クロ、うれしそう',
    }));
    const lines = cast(race([[0, [0, 6, 3, 9, 12, 15]]], [0, 6, 3, 9, 12, 15], others));
    expect(lines.filter((line) => isOwn(line) && line.tick > 24 && line.tick < 70).length).toBeGreaterThanOrEqual(2);
  });
  it('40レースで、自分のカモの話がない時間は、ならして5秒より短い', () => {
    let longest = 0;
    const races = 40;
    for (let k = 0; k < races; k++) {
      const key = `own${String(k)}`;
      const c = newCareer('2027-01-02', key);
      const options = raceOptions(c, key);
      const option = options[k % options.length]!;
      const { field } = nextField(c, key, 'run', option);
      const result = simulateRace(field, option.seed, option.course, option.weather, true, 'ryo', rulesOf(c));
      const me = field.findIndex((duck) => duck.isPlayer);
      const mine = castEvents(result, field, courseLength(option.course), option.seed).filter((line) => line.text.includes(field[me]!.name));
      const ticks = [0, ...mine.map(({ tick }) => tick)];
      longest += Math.max(...ticks.slice(1).map((tick, i) => tick - ticks[i]!));
    }
    // 画面では 1秒がおよそ7 tick
    expect(longest / races).toBeLessThan(35);
  });
});

describe('レースでいちばん大きな出来事を言う', () => {
  it('先頭のカモが転んだら、ほかのカモの追い上げより、そのことを言う', () => {
    const rows = [
      [0, [0, 12, 3, 6, 9, 15]],
      [60, [6, 12, 0, 3, 9, 15]],
    ] as const;
    const trip: RaceEvent = { tick: 58, who: 'kitsune', i: 0, hap: 'trip', text: '1番 アオ、流木にぶつかって、くるりん！' };
    expect(cast(race(rows, [6, 12, 0, 3, 9, 15], [trip])).some(({ text }) => text === trip.text)).toBe(true);
  });
  it('下がっていくカモに「ぐんと伸びる」と言わない', () => {
    const rows = [
      [0, [0, 9, 3, 6, 12, 15]],
      [66, [0, 9, 3, 6, 8, 15]],
    ] as const;
    const spurt: RaceEvent = { tick: 64, who: 'kuma', i: 1, text: talk.TALK_SPURT[0]!('2番 ジブン') };
    expect(cast(race(rows, [0, 2, 3, 6, 8, 15], [spurt])).some(({ text }) => text === spurt.text)).toBe(false);
  });
});

describe('ゴールの言い方', () => {
  /** 1着のゴールの行。 */
  const goal: RaceEvent = { tick: LEN, who: 'kuma', text: talk.TALK_GOAL.close[1]!('1番 アオ') };
  it('接戦は、どう勝ったかを言う: 先頭を守った・最後にかわした', () => {
    const held = cast(race([[0, [0, 12, 1, 6, 9, 15]]], [0, 12, 1, 6, 9, 15], [goal])).find((line) => line.tick === LEN)!;
    expect(held.text).toMatch(/3番 ミドリを(おさえて|ふりきって)1着！$/);
    const rows = [
      [0, [1, 12, 0, 6, 9, 15]],
      [97, [0, 12, 1, 6, 9, 15]],
    ] as const;
    const passed = cast(race(rows, [0, 12, 1, 6, 9, 15], [goal])).find((line) => line.tick === LEN)!;
    expect(passed.text).toMatch(/最後に3番 ミドリをかわして1着！$|ゴール前で3番 ミドリをぬいて1着！$/);
  });
  it('線の手前まで先頭だった自分のカモが、かわされて2着なら、そう言う', () => {
    const rows = [
      [0, [6, 0, 3, 9, 12, 15]],
      [95, [0, 1, 3, 9, 12, 15]],
    ] as const;
    const own = cast(race(rows, [0, 1, 3, 9, 12, 15])).find((line) => line.cue === 'own')!;
    expect(own.text).toBe('2番 ジブン、先頭を守りきれず2着！');
  });
  it('空のあとでも水のあとでも合う言葉で、区間の切り替わりを言う', () => {
    const said = Object.values(talk.TALK_ENTER).flat().join('');
    expect(said).not.toMatch(/池|岸|上がった！ ここから走り/);
  });
});
