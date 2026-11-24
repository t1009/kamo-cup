/**
 * 作戦の位置どりを見せる（D319。版7の卵と、11/26 からの予想レースなど）のテスト。
 * 持ち主の声（2026-11-25）:「戦略によって動きが全く見えなくなった」。版6は、どの作戦もみんなの平均から ±2m ほどを走っていた。
 */
import { describe, expect, it } from 'vitest';
import {
  ALL_TACTICS,
  VARIED_COURSES,
  courseLen,
  makeAbility,
  raceTacticAt,
  raceTacticOn,
  rng,
  simulateRace,
  type Entrant,
  type Tactic,
} from '../src/core/duckrace.ts';

/** ふつうの出走表で走らせ、先頭が3割まで来たときの、作戦ごとの平均の位置（みんなの平均からの m）と、作戦ごとの勝ち（公平な取り分を1とした割合）。 */
function shapeStats(rules: number, n = 1200): { at30: Record<Tactic, number>; win: Record<Tactic, number> } {
  const sum: Partial<Record<Tactic, number[]>> = {};
  const wins: Partial<Record<Tactic, number>> = {};
  const runs: Partial<Record<Tactic, number>> = {};
  for (let k = 0; k < n; k++) {
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 97 + i * 13 + 7), 0),
      cond: 0,
      look: i,
      tactic: ALL_TACTICS[(k * 3 + i) % ALL_TACTICS.length]!,
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const len = courseLen(course);
    const res = simulateRace(field, 1000 + k, course, (['hare', 'ame', 'kaze'] as const)[k % 3]!, true, 'ryo', rules);
    const w = field[res.order[0]!]!.tactic!;
    wins[w] = (wins[w] ?? 0) + 1;
    field.forEach((e) => (runs[e.tactic!] = (runs[e.tactic!] ?? 0) + 1));
    const row = res.track.find((r) => Math.max(...r) >= len * 0.3)!;
    const mean = row.reduce((a, b) => a + b, 0) / row.length;
    row.forEach((x, i) => (sum[field[i]!.tactic!] ??= []).push(x - mean));
  }
  const at30 = {} as Record<Tactic, number>;
  const win = {} as Record<Tactic, number>;
  for (const t of ALL_TACTICS) {
    const a = sum[t] ?? [];
    at30[t] = a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    win[t] = (wins[t] ?? 0) / Math.max(1, (runs[t] ?? 0) / 8);
  }
  return { at30, win };
}

describe('作戦の位置どり（D319）', () => {
  it('版7は、前半で大逃げが前・追い込みが後ろを走る（3割のところで 12m 以上ちがう）', () => {
    const { at30 } = shapeStats(7);
    expect(at30.oonige - at30.oikomi).toBeGreaterThan(12);
    expect(at30.nige).toBeGreaterThan(at30.senko);
    expect(at30.sashi).toBeLessThan(at30.jizai);
  }, 120_000);

  it('版7でも、作戦ごとの勝ちはつり合う（どれも公平な取り分の 0.6〜1.4 倍）', () => {
    const { win } = shapeStats(7);
    for (const t of ALL_TACTICS) {
      expect(win[t], t).toBeGreaterThan(0.6);
      expect(win[t], t).toBeLessThan(1.4);
    }
  }, 120_000);

  it('版6（11/25 の卵）と、11/25 までの予想レースなどは前のまま（走ったレースを同じに再現する）', () => {
    const { at30 } = shapeStats(6, 300);
    expect(at30.oonige - at30.oikomi).toBeLessThan(5);
    expect(raceTacticAt(Date.parse('2026-11-25T23:00:00+09:00'))).toBe(false);
    expect(raceTacticAt(Date.parse('2026-11-26T00:00:00+09:00'))).toBe(true);
    expect(raceTacticOn('2026-11-25')).toBe(false);
    expect(raceTacticOn('2026-11-26')).toBe(true);
  }, 120_000);
});
