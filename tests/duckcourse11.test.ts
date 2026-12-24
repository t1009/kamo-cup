/**
 * 版11のコースの偏りを直す（D374）のテスト。持ち主の「コースづくりに問題あるかもね」（着地上手の「空から陸」のコースが1つもなかった）。
 * 版10までのコースは同じ（今日までの記録の再現が変わらない）。版11（2026-12-21 の卵）から、空から始まるコース・空から陸へ降りるコース・
 * 水から陸へ上がって終わるコースを足し、始まりと終わりの区間と、区間の境目の種類の偏りを小さくする。
 * イベントの週に、そのコースを多く出す寄せ方（版5でコースの名前の番号が「okujo-360」になってから効いていなかった）も、版11から直す。
 */
import { describe, expect, it } from 'vitest';
import { eventCourse } from '../src/core/duckcourse.ts';
import { weekEvent } from '../src/core/duckevent.ts';
import {
  SECTIONS,
  VARIED_COURSES,
  courseById,
  courseLength,
  coursesFor,
  newCareer,
  nextField,
  raceOptions,
  simulateRace,
  type Course,
  type RaceRecord,
} from '../src/core/duckrace.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';

/** 版11の始まる日と、その前の日（日を動かしても、テストと道具はここから読む）。 */
const V11 = rulesFrom(11);
const V10 = dayBeforeRules(11);
/** コースの区間の種類の並び。 */
const kinds = (c: Course): string[] => c.segments.map((g) => g.kind);
/** 1戦目の記録（2戦目の札を見るため）。 */
const DEBUT: RaceRecord = { stage: 'maiden', place: 3, training: 'run', splits: [1, 1, 1] };
/** 版11で足したコース。 */
const added = (): Course[] => coursesFor(V11).filter((c) => !VARIED_COURSES.includes(c));

/** その日のおかわりの卵（人ごとのレース表）の2戦目の札（1戦目は札が1枚で、寄せない）で、イベントのコースが出た割合。 */
const share = (day: string): number => {
  const ids = weekEvent(day).courses ?? [];
  let hit = 0;
  let n = 0;
  for (let k = 0; k < 400; k++)
    for (const o of raceOptions({ ...newCareer(day, `ev${String(k)}`, 1), races: [DEBUT] }, `ev${String(k)}`)) {
      n++;
      if (ids.some((id) => o.course.id.startsWith(`${id}-`))) hit++;
    }
  return hit / n;
};

describe('版11のコースの偏りを直す（D374）', () => {
  it('版の始まる日と、その前の日を、決まりの表から引ける', () => {
    expect(rulesFor(V11)).toBe(11);
    expect(rulesFor(V10)).toBe(10);
    expect(rulesFrom(11) > dayBeforeRules(11)).toBe(true);
  });

  it('版10の日は、前のコースのまま', () => {
    expect(coursesFor(V10)).toEqual(VARIED_COURSES);
  });

  it('版11は、区間の境目の6種類（空から陸も）がすべてある', () => {
    const edges = new Set(
      coursesFor(V11).flatMap((c) =>
        kinds(c)
          .slice(1)
          .map((k, i) => `${kinds(c)[i]!}>${k}`),
      ),
    );
    for (const a of SECTIONS) for (const b of SECTIONS) if (a !== b) expect(edges.has(`${a}>${b}`), `${a}>${b}`).toBe(true);
    // 版10には、空から陸へ降りるコースがなかった
    expect(VARIED_COURSES.some((c) => kinds(c).join('>').includes('fly>run'))).toBe(false);
  });

  it('版11は、どの区間から始まるコースも、どの区間で終わるコースも4つ以上', () => {
    for (const s of SECTIONS) {
      expect(coursesFor(V11).filter((c) => kinds(c)[0] === s).length, `始まり ${s}`).toBeGreaterThanOrEqual(4);
      expect(coursesFor(V11).filter((c) => kinds(c).at(-1) === s).length, `終わり ${s}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('足したコースは、名前の番号で引け、番号は重ならず、距離は版5と同じ 240〜420m。名前と説明に英語がある', () => {
    const pool = coursesFor(V11);
    expect(added().length).toBeGreaterThan(0);
    expect(new Set(pool.map((c) => c.id)).size).toBe(pool.length);
    for (const c of added()) {
      expect(courseById(c.id)).toBe(c);
      expect(courseLength(c)).toBeGreaterThanOrEqual(240);
      expect(courseLength(c)).toBeLessThanOrEqual(420);
      expect(c.name in EN && c.note in EN, c.name).toBe(true);
    }
  });

  it('足したコースでもレースが走れる', () => {
    for (const course of added()) {
      const { field, option } = nextField(newCareer(V11, 'x'), 'x', 'run', { course, weather: 'hare', seed: 7 });
      const result = simulateRace(field, option.seed, course, 'hare', false, 'ryo', 11);
      expect(result.order).toHaveLength(field.length);
    }
  });

  it('イベントの週は、版11ならそのコースが多く出る（版10では寄っていなかった）', () => {
    // 版11だけの週（12/21）はコースを寄せるイベントではないので、版11の寄せ方は、寄せるコースの引き方で確かめる（12/28 からの版14の週は duckcourse14.test.ts）
    expect(eventCourse(coursesFor(V11), 'okujo', 11, 0)?.id).toMatch(/^okujo-/);
    expect(eventCourse(coursesFor(V10), 'okujo', 10, 0)).toBeUndefined();
    // コースは12。版10の 11/30 の週（用水路と川下りの2つ）は、寄せなければ 1/6 ほど
    expect(share('2026-11-30')).toBeLessThan(0.2);
  });
});
