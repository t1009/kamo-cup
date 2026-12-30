/**
 * 40m きざみの距離（決まりの版31。D435）のテスト。
 * 持ち主の「距離に関しては40m間隔にして、KAMOCUPを320mで、KAMODERBYを240mに」「G1は120-240まで。重賞、オープンもその間隔で」。
 */
import { describe, expect, it } from 'vitest';
import { g1CourseOf } from '../src/core/duckgoal.ts';
import { courseById, courseLength, coursesFor, kamoCupCoursesFor, newCareer, raceOptions, type Career, type Course } from '../src/core/duckrace.ts';
import { dayBeforeRules, nextDay, rulesFor, rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';
import { DERBY_CUP, YOUNG_RACES } from '../src/core/duckyoung.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

const DAY = rulesFrom(SIDE_RULES);
const BEFORE = dayBeforeRules(SIDE_RULES);

/** 距離の種類（短い順）。 */
const lengths = (list: readonly Course[]): number[] => [...new Set(list.map((c) => courseLength(c)))].toSorted((a, b) => a - b);
/** その日の、G1 を勝ったカモの最後の1戦（raced は走った数）。 */
function lastRace(raced: number, key: string): ReturnType<typeof raceOptions>[number] {
  const won = { stage: 'kessho', place: 1, training: 'rest', splits: [] } satisfies Career['races'][number];
  const c: Career = { ...newCareer(DAY, key), stage: 'kessho', races: Array.from({ length: raced }, () => won) };
  return raceOptions(c, key)[0]!;
}

describe('40m きざみの距離（版31）', () => {
  it('2026-12-31 の卵から', () => {
    expect(rulesFor('2026-12-30')).toBe(SIDE_RULES - 1);
    expect(rulesFor('2026-12-31')).toBeGreaterThanOrEqual(SIDE_RULES);
  });
  it('未勝利戦は 80・120m、L・重賞・G1 は 120〜240m', () => {
    expect(lengths(coursesFor(DAY, 'maiden'))).toEqual([80, 120]);
    for (const stage of ['yosen', 'junkessho', 'kessho']) expect(lengths(coursesFor(DAY, stage))).toEqual([120, 160, 200, 240]);
    expect(lengths(coursesFor(BEFORE, 'maiden'))).toEqual([60, 120]);
  });
  it('KAMO DERBY は 240m、KAMO CUP は 320m（はじめの区間に、もう一度もどる）', () => {
    expect(lengths(kamoCupCoursesFor(DAY, true))).toEqual([240]);
    expect(lengths(kamoCupCoursesFor(DAY, false))).toEqual([320]);
    for (const c of kamoCupCoursesFor(DAY, false)) {
      expect(new Set(c.segments.map((g) => g.kind)).size).toBe(3);
      expect(c.segments.at(-1)!.kind).toBe(c.segments[0]!.kind);
    }
    expect(lengths(kamoCupCoursesFor(BEFORE, false))).toEqual([240]);
    const [derby, cup] = [lastRace(YOUNG_RACES, 'last'), lastRace(YOUNG_RACES + 1, 'last')];
    expect([derby.cup, courseLength(derby.course)]).toEqual([DERBY_CUP, 240]);
    expect([cup.cup, courseLength(cup.course)]).toEqual([0, 320]);
  });
  it('どのコースも、番号で引くと同じコースが返り、説明に英語がある', () => {
    const all = ['maiden', 'kessho'].flatMap((stage) => coursesFor(DAY, stage));
    for (const c of [...all, ...kamoCupCoursesFor(DAY, true), ...kamoCupCoursesFor(DAY, false)]) {
      expect(courseById(c.id), c.id).toEqual(c);
      for (const text of [c.name, c.note]) expect(toEnglish(text), text).not.toBe(text);
    }
  });
  it('最後の1戦のコースの説明は、本当に最後の区間', () => {
    const label = { run: '陸', swim: '水', fly: '空' };
    for (const c of [...kamoCupCoursesFor(DAY, true), ...kamoCupCoursesFor(DAY, false)]) expect(c.note).toBe(`最後は${label[c.segments.at(-1)!.kind]}`);
  });
  it('今日の G1 は、ひとめぐりするまで同じコースが出ない', () => {
    const pool = coursesFor(DAY, 'kessho');
    let day = DAY;
    const seen = new Set<string>();
    while (!seen.has(g1CourseOf(day).id)) {
      seen.add(g1CourseOf(day).id);
      day = nextDay(day);
    }
    expect(seen.size).toBe(pool.length);
  });
});
