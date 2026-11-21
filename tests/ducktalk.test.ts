/**
 * 実況の言いまわし（D197）のテスト。持ち主の「実況のボキャブラリーが少ない」。
 * 言いまわしは増やすが、レースの結果（着順・区間のタイム・実況の出る時と話し手）は変えないことを確かめる。
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { COURSES, newCareer, nextField, simulateRace, WEATHERS } from '../src/core/duckrace.ts';
import { pickTalk } from '../src/core/ducktalk.ts';

/** 決まった30レースを走らせる。 */
function races() {
  return Array.from({ length: 30 }, (_, k) => {
    const c = newCareer('2026-11-14', `g${k}`);
    const course = COURSES[k % COURSES.length]!;
    const { field, option } = nextField(c, `g${k}`, 'run', { course, weather: WEATHERS[k % 3]!, seed: 1000 + k * 7 });
    return simulateRace(field, option.seed, course, option.weather);
  });
}

describe('実況の言いまわし', () => {
  it('同じ種と鍵なら同じ言いまわし。種がちがえば、いろいろな言いまわしが出る', () => {
    const pool = ['a', 'b', 'c', 'd'] as const;
    expect(pickTalk(pool, 5, 'lead', 3)).toBe(pickTalk(pool, 5, 'lead', 3));
    const seen = new Set(Array.from({ length: 200 }, (_, k) => pickTalk(pool, k, 'lead', 3)));
    expect(seen.size).toBe(pool.length);
  });

  it('レースの結果は、言いまわしを増やす前と同じ（着順・区間のタイム・実況の出る時と話し手）', () => {
    const skeleton = races().map((res) => [res.order, res.splits, res.events.map((e) => [e.tick, e.who, e.i ?? null, e.trait ?? null, e.stat ?? null])]);
    // 言いまわしを増やす前（D196 の時点）のコードで取った値を、D200 で取り直した（横の動きを変えて、前がふさがる・ふらふらの実況の時が変わった。
    // 着順・タイムが変わっていないことは tests/ducklane.test.ts が確かめる）
    expect(createHash('sha256').update(JSON.stringify(skeleton)).digest('hex')).toBe('8f8b1f46e26ef0d95ffab586939c95ea2dd1819f8e1f546566a08d8a1f09e274');
  });

  it('先頭が替わったときの実況は、30レースで4通り以上の言いまわしがある', () => {
    const lead = new Set<string>();
    for (const res of races())
      for (const e of res.events)
        if (e.text.includes('先頭') && !e.text.startsWith('先頭が') && !e.text.includes('最後の直線'))
          lead.add(e.text.replace(/^\d+番 [^、が]+/, '').replace(/\d+番 [^、が]+/, 'X'));
    expect(lead.size).toBeGreaterThanOrEqual(4);
  });

  it('1着のゴールの実況は、30レースで3通り以上の言いまわしがある', () => {
    const goal = new Set<string>();
    for (const res of races()) {
      const last = res.events.at(-1)!;
      goal.add(last.text.replace(/^\d+番 [^、]+/, ''));
    }
    expect(goal.size).toBeGreaterThanOrEqual(3);
  });
});
