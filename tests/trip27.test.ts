/**
 * 転ぶことの重さと起こりやすさ（決まりの版27。D421）のテスト。
 * 持ち主の「コケたりしたときのペナルティが少ない気がする」「ハプニングが起こる可能性と、うまいこと調整したら」。
 * D307 で出遅れ・パンくずを軽くしたとき、転ぶ分まで軽くなり、転んでも半分以上のレースで着順が変わらなかった。
 */
import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, VARIED_COURSES, makeAbility, rng, simulateRace, type Entrant } from '../src/core/duckrace.ts';
import { rulesFor, TRIP_RULES } from '../src/core/duckrules.ts';
import { tripChance, tripSoft } from '../src/core/ducktrip.ts';

/** 数えるレースの数（1つの版で）。 */
const RACES = 1500;
/** ハプニングに当たったカモの、のべの数・勝率・平均の着順。 */
interface Hit {
  n: number;
  win: number;
  place: number;
}

/** 数えた成績の覚え（版ごと）。 */
const cache = new Map<number, Record<'trip' | 'pan', Hit>>();

/** 決まった出走表をその版で走らせ、転んだカモと、パンくずに寄ったカモの成績を数える（同じ版は1回だけ走らせる）。 */
function hitStats(rules: number): Record<'trip' | 'pan', Hit> {
  const known = cache.get(rules);
  if (known) return known;
  const sum = { trip: { n: 0, win: 0, place: 0 }, pan: { n: 0, win: 0, place: 0 } };
  for (let k = 0; k < RACES; k++) {
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${String(i)}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 97 + i * 13 + 7), 0),
      cond: 0,
      look: i,
      tactic: ALL_TACTICS[(k + i) % ALL_TACTICS.length]!,
    }));
    const result = simulateRace(field, 1000 + k, VARIED_COURSES[k % VARIED_COURSES.length]!, 'hare', false, 'ryo', rules);
    for (const kind of ['trip', 'pan'] as const) {
      for (const i of new Set(result.effects.filter((effect) => effect.kind === kind).map((effect) => effect.i))) {
        const place = result.order.indexOf(i) + 1;
        sum[kind].n++;
        sum[kind].place += place;
        if (place === 1) sum[kind].win++;
      }
    }
  }
  const rate = ({ n, win, place }: Hit): Hit => ({ n, win: win / n, place: place / n });
  const stats = { trip: rate(sum.trip), pan: rate(sum.pan) };
  cache.set(rules, stats);
  return stats;
}

describe('転ぶことの重さと起こりやすさ（版27）', () => {
  it('2026-12-28 の卵から', () => {
    expect(rulesFor('2026-12-27')).toBeLessThan(TRIP_RULES);
    expect(rulesFor('2026-12-28')).toBeGreaterThanOrEqual(TRIP_RULES);
  });

  it('転ぶ見込みは版26までの半分。賢いカモほど転びにくいのは同じ', () => {
    for (const wits of [-2, 0, 2]) expect(tripChance(TRIP_RULES, wits)).toBeCloseTo(tripChance(TRIP_RULES - 1, wits) / 2);
    expect(tripChance(TRIP_RULES, 2)).toBeLessThan(tripChance(TRIP_RULES, -2));
  });

  it('転んで止まる重さは 0.15 → 0.35。版26までは、ほかのハプニングと同じ重さのまま', () => {
    expect(tripSoft(TRIP_RULES, 0.15)).toBeCloseTo(0.35);
    expect(tripSoft(TRIP_RULES - 1, 0.15)).toBeCloseTo(0.15);
    expect(tripSoft(1, 1)).toBe(1);
  });

  it('走らせると、転ぶ数はおよそ半分になり、転んだカモの着順は前よりはっきり落ちる。それでも、ときどき勝てる', () => {
    const [now, old] = [hitStats(TRIP_RULES).trip, hitStats(TRIP_RULES - 1).trip];
    expect(now.n / old.n).toBeGreaterThan(0.4);
    expect(now.n / old.n).toBeLessThan(0.6);
    expect(now.place).toBeGreaterThan(old.place + 0.2);
    expect(now.win).toBeLessThan(old.win);
    expect(now.win).toBeGreaterThan(0.02);
  }, 120_000);

  it('出遅れ・パンくず・迷子の重さは変えない（「出遅れとパンはかなり致命的」で軽くしたもの。D307）', () => {
    const [now, old] = [hitStats(TRIP_RULES).pan, hitStats(TRIP_RULES - 1).pan];
    expect(Math.abs(now.place - old.place)).toBeLessThan(0.2);
  }, 120_000);
});
