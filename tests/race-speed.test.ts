/**
 * レースを見せる速さ（D390）のテスト。短いレースはゆっくり流して、実況を読めるだけの時間をとる。
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_SEC } from '../src/core/duckclock.ts';
import { courseLength, coursesFor, kamoCupCoursesFor, newCareer, nextField, raceOptions, simulateRace, type Course } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';
import { dotsPerM, goalSlowM, playSpeed } from '../src/web/duck/race-speed.ts';

const V14 = rulesFrom(14);
const ALL: readonly Course[] = [...coursesFor(V14, 'maiden'), ...coursesFor(V14), ...kamoCupCoursesFor(V14)];
/** そのコースを、先頭がゴールするまで見る秒数（ゴール前のスローは入れない）。 */
function watchSec(course: Course): number {
  const c = newCareer(V14, 'speed');
  const option = { ...raceOptions(c, 'speed')[0]!, course };
  const { field } = nextField(c, 'speed', 'run', option);
  const result = simulateRace(field, option.seed, course, option.weather, false, 'ryo', 14);
  return Math.min(...result.finish) / TICKS_PER_SEC / playSpeed(course);
}

/** その長さのコースを見る秒数。 */
const watchM = (total: number): number => watchSec(ALL.find((c) => courseLength(c) === total)!);

describe('レースを見せる速さ（D390）', () => {
  it('いちばん短い 60m でも、ゴールまで 5秒は見せる。長くても 15秒はこえない（D412 で、間のびしないように短くした）', () => {
    for (const course of ALL) {
      const sec = watchSec(course);
      expect(sec, course.id).toBeGreaterThan(5);
      expect(sec, course.id).toBeLessThan(15);
    }
  });

  it('短いレースをゆっくり流しても、景色が流れる速さ（1秒のドット数）はどの長さでも同じ。前の日までのコースより速い（D412）', () => {
    /** 1秒に流れるドット数（カモは1秒に25mほど進む）。 */
    const flow = (course: Course): number => 25 * playSpeed(course) * dotsPerM(course);
    const old = coursesFor(dayBeforeRules(14))[0]!;
    expect(dotsPerM(old)).toBe(4);
    for (const course of ALL) {
      expect(flow(course), course.id).toBeCloseTo(flow(ALL[0]!));
      expect(flow(course), course.id).toBeGreaterThan(flow(old));
    }
  });

  it('長いレースほど、見る時間が長い', () => {
    expect(watchM(60)).toBeLessThan(watchM(120));
    expect(watchM(120)).toBeLessThan(watchM(180));
    expect(watchM(180)).toBeLessThan(watchM(240));
  });

  it('前の日までのコースは、前と同じ速さ（ゴール前のスローも 22m から）', () => {
    for (const c of coursesFor(dayBeforeRules(14))) {
      expect(playSpeed(c)).toBeCloseTo(0.8);
      expect(goalSlowM(courseLength(c))).toBe(22);
    }
  });

  it('短いレースは、ゴール前のスローも短い（60m の3分の1がスローにならない）', () => {
    expect(goalSlowM(60)).toBeLessThan(10);
    expect(goalSlowM(180)).toBeLessThanOrEqual(22);
  });
});
