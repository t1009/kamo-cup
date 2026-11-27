/**
 * コースの種類を増やす（D216）のテスト。持ち主の「コース形態がこれでいいのか。バリエーションあっているのか。空がないコースがあってもいい。オール水とかも」。
 * 新しいコースは決まりの版3（2026-11-23 の卵）から。版2までの日は、前の5コースのまま（今日までの記録の再現が変わらない）。
 */
import { describe, expect, it } from 'vitest';
import { ALL_COURSES, COURSES, RACE_LEN, coursesFor, newCareer, raceOptions, rulesFor, simulateRace, nextField, type Career } from '../src/core/duckrace.ts';

describe('コースの種類', () => {
  it('決まりの版3は 2026-11-22 から。版2の日は前の5コース、版3の日は新しいコースも', () => {
    expect(rulesFor('2026-11-21')).toBe(2);
    expect(rulesFor('2026-11-22')).toBe(3);
    expect(coursesFor('2026-11-21')).toEqual(COURSES);
    expect(coursesFor('2026-11-23').length).toBeGreaterThan(COURSES.length + 4);
  });

  it('どのコースも全長は同じ。水だけ・陸だけのコース、空のないコースがある', () => {
    for (const c of ALL_COURSES)
      expect(
        c.segments.reduce((a, s) => a + s.len, 0),
        c.id,
      ).toBe(RACE_LEN);
    const kinds = (c: (typeof ALL_COURSES)[number]) => new Set(c.segments.map((s) => s.kind));
    expect(ALL_COURSES.some((c) => kinds(c).size === 1 && kinds(c).has('swim'))).toBe(true);
    expect(ALL_COURSES.some((c) => kinds(c).size === 1 && kinds(c).has('run'))).toBe(true);
    expect(ALL_COURSES.some((c) => !kinds(c).has('fly') && kinds(c).size === 2)).toBe(true);
    expect(new Set(ALL_COURSES.map((c) => c.id)).size).toBe(ALL_COURSES.length);
  });

  it('版3の日のレース表には、新しいコースが出てくる。新しいコースでもレースが走れる', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 60; k++) {
      const day = new Date(Date.parse('2026-11-23T00:00:00Z') + k * 86_400e3).toISOString().slice(0, 10);
      const c: Career = { ...newCareer(day, `c${k}`), races: [{ stage: 'maiden', place: 3, training: 'run', splits: [1, 1, 1] }] };
      // 版5からは「元の番号-長さ」のコース（D293）なので、元の番号で数える
      for (const o of raceOptions(c, `c${k}`)) seen.add(o.course.id.replace(/-\d+$/, ''));
    }
    const extra = ALL_COURSES.filter((c) => !COURSES.includes(c));
    expect(extra.filter((c) => seen.has(c.id)).length).toBeGreaterThan(extra.length / 2);
    for (const course of extra) {
      const { field, option } = nextField(newCareer('2026-11-23', 'x'), 'x', 'run', { course, weather: 'hare', seed: 7 });
      const res = simulateRace(field, option.seed, course, 'hare', false, 'ryo', 3);
      expect(res.order.length).toBe(field.length);
    }
  });
});
