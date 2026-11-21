/**
 * コースの障害物（D198）のテスト。持ち主の「障害物に転んだ、という演出がほしい」。
 * 障害物は決まりの版2（2026-11-23 の卵から）の育成レースだけ。版1のレースは前と同じ。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, boundaries, newCareer, nextField, rulesFor, simulateRace, WEATHERS, type RaceResult } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';

/** 決まった n レースを、その版で走らせる。 */
function races(n: number, rules: number): RaceResult[] {
  return Array.from({ length: n }, (_, k) => {
    const c = newCareer('2026-11-23', `o${k}`);
    const course = COURSES[k % COURSES.length]!;
    const { field, option } = nextField(c, `o${k}`, 'run', { course, weather: WEATHERS[k % 3]!, seed: 500 + k * 11 });
    return simulateRace(field, option.seed, course, option.weather, false, 'ryo', rules);
  });
}

describe('障害物', () => {
  it('決まりの版2は 2026-11-23（月曜）の卵から', () => {
    expect(rulesFor('2026-11-22')).toBe(1);
    expect(rulesFor('2026-11-23')).toBe(2);
  });

  it('版1のレースには障害物がない', () => {
    for (const res of races(10, 1)) {
      expect(res.obstacles).toEqual([]);
      expect(res.effects.some((e) => e.kind === 'trip' || e.kind === 'hop')).toBe(false);
    }
  });

  it('版2: 陸と水の区間に1つずつ、区間のまん中あたりに置く（同じ種なら同じ場所）', () => {
    const k = 3;
    const course = COURSES[k % COURSES.length]!;
    const res = races(k + 1, 2)[k]!;
    const bounds = [0, ...boundaries(course)];
    const want = course.segments.filter((g) => g.kind !== 'fly').length;
    expect(res.obstacles.length).toBe(want);
    for (const ob of res.obstacles) {
      const s = course.segments.findIndex((_, i) => ob.pos >= bounds[i]! && ob.pos < bounds[i + 1]!);
      const seg = course.segments[s]!;
      expect(ob.kind).toBe(seg.kind === 'run' ? 'ishi' : 'ryuboku');
      expect(ob.pos).toBeGreaterThanOrEqual(bounds[s]! + seg.len * 0.25);
      expect(ob.pos).toBeLessThanOrEqual(bounds[s]! + seg.len * 0.75);
      expect(Number.isInteger(ob.lat)).toBe(true);
    }
    expect(races(k + 1, 2)[k]!.obstacles).toEqual(res.obstacles);
  });

  it('版2: 障害物のレーンを通ったカモは、飛びこえるか、転ぶ。転んだら実況がハプニングとして言う', () => {
    const all = races(60, 2);
    const trips = all.flatMap((res) => res.effects.filter((e) => e.kind === 'trip').map((e) => ({ res, e })));
    expect(trips.length).toBeGreaterThan(5);
    expect(all.some((res) => res.effects.some((e) => e.kind === 'hop'))).toBe(true);
    for (const { res, e } of trips) {
      const ev = res.events.find((x) => x.hap === 'trip' && x.i === e.i && x.tick === e.from);
      expect(ev?.text).toMatch(/つまず|ぶつか/);
    }
  });

  it('くせや天気のハプニングの実況にも、何がおきたかの印がつく（画面で絵を出す）', () => {
    const haps = new Set(races(60, 1).flatMap((res) => res.events.map((e) => e.hap).filter(Boolean)));
    expect(haps.has('pan') || haps.has('slip') || haps.has('gust') || haps.has('maigo')).toBe(true);
  });

  it('育成レースは、カモの日付の版で走る（版2の日は障害物あり）', () => {
    const choice = { option: 0, training: 'run' as const, food: 'pan' as const };
    expect(playTurn(newCareer('2026-11-22', 'p'), 'p', choice).result.obstacles).toEqual([]);
    expect(playTurn(newCareer('2026-11-23', 'p'), 'p', choice).result.obstacles.length).toBeGreaterThan(0);
  });
});
