/**
 * 気質（体重・気性・賢さ・我慢強さ）のテスト。どれも両はしに得と損があることを、レースの結果で確かめる。
 */
import { describe, expect, it } from 'vitest';
import {
  COURSES,
  makeAbility,
  newCareer,
  rng,
  simulateRace,
  STATS,
  statOf,
  type Ability,
  type Entrant,
  type Stat,
  type Tactic,
  type Weather,
} from '../src/core/duckrace.ts';
import { readMemo, TRUST_MAX } from '../src/core/duckmemo.ts';
import { playTurn } from '../src/core/duckturn.ts';

/** 能力のそろった6羽。0番だけ気質を変える。 */
function field(stat: Stat, value: number, seed: number, tactic: Tactic = 'jizai', othersTactic: Tactic = 'jizai'): Entrant[] {
  return Array.from({ length: 6 }, (_, i) => {
    const base: Ability = {
      ...makeAbility(rng(seed * 11 + i), 1),
      run: 5,
      swim: 5,
      fly: 5,
      stamina: 5,
      quirk: 'majime',
      quirk2: undefined,
      weight: 0,
      temper: 0,
      wits: 0,
      grit: 0,
    };
    const ability = i === 0 ? { ...base, [stat]: value } : base;
    return { name: `カモ${i}`, lane: i + 1, ability, cond: 0, look: i, isPlayer: i === 0, tactic: i === 0 ? tactic : othersTactic };
  });
}

/** 0番の平均着順。 */
function avgPlace(stat: Stat, value: number, opts: { course?: string; weather?: Weather; tactic?: Tactic; othersTactic?: Tactic } = {}): number {
  const course = COURSES.find((c) => c.id === (opts.course ?? 'ike'))!;
  let sum = 0;
  const N = 500;
  for (let k = 0; k < N; k++) {
    const res = simulateRace(field(stat, value, k, opts.tactic, opts.othersTactic), 500 + k, course, opts.weather ?? 'hare');
    sum += res.order.indexOf(0) + 1;
  }
  return sum / N;
}

describe('気質: 両はしに得と損がある', () => {
  it('卵には4つの気質があり、どれも -2〜+2', () => {
    for (let d = 10; d < 30; d++) {
      const a = newCareer(`2026-11-${d}`, 'x').ability;
      for (const s of STATS) expect(Math.abs(statOf(a, s))).toBeLessThanOrEqual(2);
    }
  });

  it('体重: かるいと空の長いコースで有利、おもいと風の日に有利', () => {
    expect(avgPlace('weight', -2, { course: 'okujo' })).toBeLessThan(avgPlace('weight', 2, { course: 'okujo' }));
    expect(avgPlace('weight', 2, { course: 'saka', weather: 'kaze' })).toBeLessThan(avgPlace('weight', -2, { course: 'saka', weather: 'kaze' }));
  });

  it('気性: どちらが有利かはコースの長さしだいだが、気が強いとスタートで前に出る', () => {
    const course = COURSES.find((c) => c.id === 'ike')!;
    let fiery = 0;
    let calm = 0;
    for (let k = 0; k < 200; k++) {
      const a = simulateRace(field('temper', 2, k), 900 + k, course, 'hare', true);
      const b = simulateRace(field('temper', -2, k), 900 + k, course, 'hare', true);
      fiery += a.track[15]![0]!;
      calm += b.track[15]![0]!;
    }
    expect(fiery).toBeGreaterThan(calm);
  });

  it('賢さ: 作戦が当たると、賢いほど得が大きい（先行がいないときの先行）', () => {
    expect(avgPlace('wits', 2, { tactic: 'senko' })).toBeLessThan(avgPlace('wits', -2, { tactic: 'senko' }));
  });

  it('賢さ: 作戦を外しても、賢いほど損が小さい（先行だらけの中の先行）', () => {
    expect(avgPlace('wits', 2, { tactic: 'senko', othersTactic: 'senko' })).toBeLessThan(avgPlace('wits', -2, { tactic: 'senko', othersTactic: 'senko' }));
  });

  it('賢さの損: 大きくリードすると手を抜くので、勝ち方の差が小さくなる', () => {
    const course = COURSES.find((c) => c.id === 'ike')!;
    const margin = (wits: number) => {
      let sum = 0;
      for (let k = 0; k < 200; k++) {
        const f = field('wits', wits, k);
        f[0] = { ...f[0]!, ability: { ...f[0]!.ability, run: 9, swim: 9, fly: 9 } };
        const r = simulateRace(f, 700 + k, course, 'hare');
        sum += r.finish[r.order[1]!]! - r.finish[0]!;
      }
      return sum / 200;
    };
    expect(margin(2)).toBeLessThan(margin(-2));
  });

  it('読みメモに、実況で見えた気質の向きがたまる', () => {
    let seen = 0;
    for (let k = 0; k < 30; k++) {
      const c = newCareer('2026-11-14', `m${k}`);
      const out = playTurn(c, `m${k}`, { option: 0, training: 'run', food: 'pan' });
      const memo = readMemo([out.career.races[0]!.clues ?? {}], TRUST_MAX);
      for (const s of STATS) {
        const v = memo.stats[s];
        if (v !== 0) {
          seen++;
          // 見えた向きは、本当の気質と同じ向き
          expect(Math.sign(v)).toBe(Math.sign(statOf(c.ability, s)));
        }
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
});
