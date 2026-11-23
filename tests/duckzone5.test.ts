/**
 * くいしんぼうのパンくず・まいごの迷子を、区間の途中でも起こす（D296。版5の卵から）のテスト。
 * 持ち主の「パンくずへ一直線とか迷子になるのって、ゾーンの途中で発生してもいいんじゃないか」。
 * 版4までは、水・空の区間の入り口（境目）だけで起きていて、水から始まるコースや水だけのコースでは、パンくずが起きなかった。
 */
import { describe, expect, it } from 'vitest';
import { ALL_COURSES, boundaries, makeAbility, rng, simulateRace, type Entrant } from '../src/core/duckrace.ts';

/** 性格 quirk のカモ1羽と、ふつうのカモ5羽の出走表。 */
const field = (quirk: 'kuishinbo' | 'maigo', k: number): Entrant[] =>
  Array.from({ length: 6 }, (_, i) => ({
    name: `k${i}`,
    lane: i + 1,
    ability: { ...makeAbility(rng(k * 10 + i), 1), ...(i === 0 ? { quirk } : { quirk: 'majime' as const }) },
    cond: 0,
    look: i,
    tactic: 'jizai' as const,
  }));

/** そのコースで、性格のハプニングが起きた位置（m。区間の入り口からの距離）を集める。 */
function happenAt(courseId: string, quirk: 'kuishinbo' | 'maigo', rules: number): number[] {
  const course = ALL_COURSES.find((c) => c.id === courseId)!;
  const starts = [0, ...boundaries(course).slice(0, -1)];
  const kind = quirk === 'kuishinbo' ? 'pan' : 'maigo';
  const out: number[] = [];
  for (let k = 0; k < 150; k++) {
    const res = simulateRace(field(quirk, k), 1000 + k, course, 'hare', true, 'ryo', rules);
    for (const e of res.effects.filter((x) => x.i === 0 && x.kind === kind)) {
      const p = res.track[Math.floor(e.from)]![0]!;
      out.push(Math.min(...starts.map((s) => (p >= s ? p - s : Infinity))));
    }
  }
  return out;
}

describe('区間の途中のハプニング（D296）', () => {
  it('版5は、水だけのコースでもパンくずが起き、区間の途中（入り口から 20m より先）でも起きる', () => {
    const at = happenAt('oike', 'kuishinbo', 5);
    expect(at.length).toBeGreaterThan(10);
    expect(at.some((m) => m > 20)).toBe(true);
  });

  it('版5は、迷子も空の区間の途中で起きる', () => {
    expect(happenAt('ike', 'maigo', 5).some((m) => m > 20)).toBe(true);
  });

  it('版4は前のまま（水だけのコースではパンくずが起きない）', () => {
    expect(happenAt('oike', 'kuishinbo', 4).length).toBe(0);
  });
});
