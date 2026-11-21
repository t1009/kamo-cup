/**
 * 横の動き（D200）とふりかえり（D201）のテスト。
 * 持ち主の「フリーレーンでみんなが上（内）に寄っていくのはどうか。まっすぐ走れないカモがいるはず」
 * 「ふりかえりは、そこまで書かなくてもいい」。
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { raceReview } from '../src/core/duckmemo.ts';
import { COURSES, hasTrait, newCareer, nextField, simulateRace, WEATHERS, type Course, type Entrant, type RaceResult } from '../src/core/duckrace.ts';

/** 決まった n レースを、位置を残して走らせる。 */
function races(n: number, prefix: string, seed0: number): { field: Entrant[]; res: RaceResult; course: Course }[] {
  return Array.from({ length: n }, (_, k) => {
    const c = newCareer('2026-11-14', `${prefix}${k}`);
    const course = COURSES[k % COURSES.length]!;
    const { field, option } = nextField(c, `${prefix}${k}`, 'run', { course, weather: WEATHERS[k % 3]!, seed: seed0 + k * 7 });
    return { field, course, res: simulateRace(field, option.seed, course, option.weather, true) };
  });
}

describe('横の動き', () => {
  it('着順・区間タイム・ゴールの時刻は、横の動きを変える前と同じ（横の位置は速さに効かない）', () => {
    const out = races(30, 'g', 1000).map(({ res }) => [res.order, res.splits, res.finish]);
    expect(createHash('sha256').update(JSON.stringify(out)).digest('hex')).toBe('917099f82a834ee159861a7bc83c7b86ee5f934be1079ce0c8a166dfc8ba7e4b');
  });

  it('終盤に、みんなが内（いちばん上）に寄ってしまわない（6羽中、平均3羽まで）', () => {
    const rs = races(200, 'w', 3);
    const inner = rs.reduce((a, { res }) => a + res.lat[Math.floor(res.track.length * 0.8)]!.filter((l) => l < 0.5).length, 0);
    expect(inner / rs.length).toBeLessThanOrEqual(3);
  });

  it('迷子・気まぐれのカモは、ほかのカモより横にふらふらする（まっすぐ走れない）', () => {
    const sway = { wobbly: [] as number[], others: [] as number[] };
    for (const { field, res } of races(200, 's', 11)) {
      field.forEach((e, i) => {
        if (e.tactic === 'senko') return;
        let moved = 0;
        for (let t = 1; t < res.lat.length; t++) moved += Math.abs(res.lat[t]![i]! - res.lat[t - 1]![i]!);
        (hasTrait(e.ability, 'maigo') || hasTrait(e.ability, 'kimagure') ? sway.wobbly : sway.others).push(moved);
      });
    }
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(sway.wobbly.length).toBeGreaterThan(10);
    expect(avg(sway.wobbly)).toBeGreaterThan(avg(sway.others) * 2);
  });
});

describe('ふりかえり', () => {
  it('区間の順位は1行にまとめ、「得意かも」「苦手かも」とは書かない（読むのはプレイヤー）', () => {
    for (const { field, res, course } of races(20, 'r', 50)) {
      const me = field.findIndex((e) => e.isPlayer);
      const lines = raceReview(field, res, me, course, 'hare', 'run');
      expect(lines.filter((l) => l.startsWith('区間の順位：')).length).toBe(1);
      for (const l of lines) expect(l).not.toMatch(/得意かも|苦手かも/);
    }
  });
});
