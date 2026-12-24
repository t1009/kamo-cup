/**
 * KAMO CUP のコースを3種類・どれも500mにする（D389。決まりの版13）のテスト。
 * 持ち主の「KAMO CUP のコースは3種類で距離を500mにしておいてほしい」。ふだんのレースのコースと、前の日までの KAMO CUP は変えない。
 */
import { describe, expect, it } from 'vitest';
import {
  KAMO_CUP_FIELD,
  SECTIONS,
  courseById,
  courseLength,
  coursesFor,
  kamoCupCoursesFor,
  lengthTip,
  newCareer,
  nextField,
  predictPace,
  raceOptions,
  simulateRace,
  type Career,
  type RaceOption,
} from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const V13 = rulesFrom(13);
const BEFORE = dayBeforeRules(13);
/** KAMO CUP の長さ（m）。 */
const CUP_LEN = 500;
/** G1 を勝って、KAMO CUP の出走権があるカモ。 */
const winner = (date: string, key: string): Career => ({
  ...newCareer(date, key),
  stage: 'kessho',
  races: [{ stage: 'kessho', place: 1, training: 'rest', splits: [1, 1, 1] }],
});
/** その日の KAMO CUP の札（1つ目）と、いつもの札。 */
function cards(date: string, key: string): { cup: RaceOption; others: RaceOption[] } {
  const [cup, ...others] = raceOptions(winner(date, key), key);
  expect(cup!.cup).toBe(0);
  return { cup: cup!, others };
}
const KEYS = Array.from({ length: 60 }, (_, k) => `cup13-${String(k)}`);

describe('KAMO CUP のコース（版13。D389）', () => {
  it('コースは3種類で、どれも500m・陸水空が1回ずつ', () => {
    const list = kamoCupCoursesFor(V13);
    expect(list).toHaveLength(3);
    for (const c of list) {
      expect(courseLength(c)).toBe(CUP_LEN);
      expect(c.segments).toHaveLength(SECTIONS.length);
      expect(new Set(c.segments.map((g) => g.kind))).toEqual(new Set(SECTIONS));
    }
  });

  it('3つを合わせると、始まりと終わりの区間がすべてちがい、陸・水・空の長さの合計が同じ（得意で損をしない）', () => {
    const list = kamoCupCoursesFor(V13);
    expect(new Set(list.map((c) => c.segments[0]!.kind)).size).toBe(3);
    expect(new Set(list.map((c) => c.segments.at(-1)!.kind)).size).toBe(3);
    const total = (kind: string) => list.flatMap((c) => c.segments).reduce((a, g) => a + (g.kind === kind ? g.len : 0), 0);
    for (const s of SECTIONS) expect(total(s)).toBe(CUP_LEN);
  });

  it('KAMO CUP の札は3つのどれかで、どれも出る。いつもの札には出ない', () => {
    const ids = new Set(kamoCupCoursesFor(V13).map((c) => c.id));
    const seen = new Set<string>();
    for (const key of KEYS) {
      const { cup, others } = cards(V13, key);
      expect(ids.has(cup.course.id)).toBe(true);
      seen.add(cup.course.id);
      for (const o of others) expect(ids.has(o.course.id)).toBe(false);
    }
    expect(seen).toEqual(ids);
  });

  it('前の日までの KAMO CUP は、その日のいつものコースのまま', () => {
    expect(rulesFor(BEFORE)).toBeLessThan(13);
    expect(kamoCupCoursesFor(BEFORE)).toBe(coursesFor(BEFORE));
    for (const key of KEYS) expect(coursesFor(BEFORE)).toContain(cards(BEFORE, key).cup.course);
  });

  it('名前の番号で引け、英語の名前と説明がある', () => {
    for (const c of kamoCupCoursesFor(V13)) {
      expect(courseById(c.id)).toBe(c);
      expect(EN[c.name]).toBeTruthy();
      expect(EN[c.note]).toBeTruthy();
    }
  });

  it('500mでも、前に行くカモの数で予想ペースが変わる（長いというだけでスローにならず、大逃げを選ぶだけで勝てるレースにしない）', () => {
    expect(predictPace(['jizai', 'sashi', 'oikomi'], CUP_LEN)).toBe('slow');
    expect(predictPace(['nige', 'jizai', 'sashi'], CUP_LEN)).toBe('mid');
    expect(predictPace(['nige', 'senko', 'senko'], CUP_LEN)).toBe('high');
    expect(lengthTip(CUP_LEN)).toContain('前に行くカモの数');
    expect(EN[lengthTip(CUP_LEN)]).toBeTruthy();
    // いつものコースのひとことは前のまま
    expect(lengthTip(420)).toBe('長いコースは、ペースが落ち着きがち');
    expect(predictPace(['nige', 'jizai', 'sashi'], 420)).toBe('slow');
  });

  it('遊び方の「どれも500m」は、版13の日から出る', () => {
    for (const en of [false, true]) {
      const line = en ? 'three courses, all 500 m' : 'コースは3つで、どれも500m';
      expect(pageHtml('how', '', '', en, V13)).toContain(line);
      expect(pageHtml('how', '', '', en, BEFORE)).not.toContain(line);
    }
  });

  it('10羽が500mを走りきる', () => {
    for (const key of KEYS.slice(0, 6)) {
      const { cup } = cards(V13, key);
      const { field } = nextField(winner(V13, key), key, 'rest', cup);
      expect(field).toHaveLength(KAMO_CUP_FIELD);
      const result = simulateRace(field, cup.seed, cup.course, cup.weather, true, cup.going ?? 'ryo', rulesFor(V13));
      expect(result.len).toBe(CUP_LEN);
      expect(result.finish.every((f) => Number.isFinite(f))).toBe(true);
    }
  });
});
