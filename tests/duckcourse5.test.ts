/**
 * コースによって距離が変わる（D293。版5の卵から）のテスト。持ち主の声（2026-11-23）:
 * 「距離に関しては、コースによって距離が変わるようにするべきかなとはおもいます。距離を書いててもいいかとはおもう」。
 * 版4まではどのコースも 300m。版5は、同じコースの形のまま 240〜420m にする（過去の記録は前のコースで再現する）。
 */
import { describe, expect, it } from 'vitest';
import { ALL_COURSES, courseById, courseLength, coursesFor, newCareer, nextField, raceOptions, simulateRace } from '../src/core/duckrace.ts';

describe('コースの距離（D293）', () => {
  it('版5のコースは、コースごとに 240〜420m（3つ以上の距離がある）。版4まで（11/23 の卵）は全部 300m', () => {
    const v5 = coursesFor('2026-11-25');
    const lens = new Set(v5.map(courseLength));
    expect(lens.size).toBeGreaterThanOrEqual(3);
    expect(Math.min(...lens)).toBeGreaterThanOrEqual(240);
    expect(Math.max(...lens)).toBeLessThanOrEqual(420);
    expect(coursesFor('2026-11-23').every((c) => courseLength(c) === 300)).toBe(true);
  });

  it('同じコースの形（区間の順と割合）のまま、名前で前のコースも新しいコースも引ける', () => {
    for (const c of coursesFor('2026-11-25')) {
      const base = ALL_COURSES.find((x) => c.id.startsWith(`${x.id}-`))!;
      expect(c.name).toBe(base.name);
      expect(c.segments.map((s) => s.kind)).toEqual(base.segments.map((s) => s.kind));
      c.segments.forEach((s, k) => expect(Math.abs(s.len / courseLength(c) - base.segments[k]!.len / 300)).toBeLessThan(0.02));
      expect(courseById(c.id)).toBe(c);
    }
    expect(courseById('ike')?.id).toBe('ike');
  });

  it('長いコースは、その距離でゴールする', () => {
    const long = coursesFor('2026-11-25').find((c) => courseLength(c) === 420)!;
    const c = newCareer('2026-11-25', 'len', 0);
    const opt = { ...raceOptions(c, 'len')[0]!, course: long };
    const { field } = nextField(c, 'len', 'run', opt);
    const res = simulateRace(field, opt.seed, long, opt.weather, true, 'ryo', 5);
    expect(res.len).toBe(420);
    const lastRow = res.track[res.track.length - 1]!;
    expect(Math.max(...lastRow)).toBeGreaterThanOrEqual(420);
  });
});
