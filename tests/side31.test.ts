/**
 * 作戦の読み合い（決まりの版31。D435）のテスト。
 * 持ち主の「作戦の読み合い」「あとは性格で前につけるか、後ろを責めるかになるかなとおもいます」。
 */
import { describe, expect, it } from 'vitest';
import type { Quirk } from '../src/core/duckquirk.ts';
import type { Pace } from '../src/core/duckpace.ts';
import { courseLength, coursesFor, cpuTactic, simulateRace, type Course, type Entrant, type Section, type Tactic } from '../src/core/duckrace.ts';
import { rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';
import { fitOf, keepOf, leanOf, paceBy, paceLine, payOf, sideOffset, sideOf, type Side } from '../src/core/duckside.ts';
import { ALL_TACTICS } from '../src/core/ducktactic.ts';

const DAY = rulesFrom(SIDE_RULES);
const BEFORE = SIDE_RULES - 1;
/** 同じ出走表を走らせる回数。 */
const RUNS = 300;

/** 距離と最後の区間で、コースを1つ引く。 */
const courseOf = (total: number, last: string): Course =>
  coursesFor(DAY, 'kessho').find((c) => courseLength(c) === total && c.segments.length > 1 && c.segments.at(-1)!.kind === last)!;
/** 同じ強さのカモ。 */
const entrant = (i: number, tactic: Tactic, quirks: readonly [Quirk, Quirk] = ['majime', 'kuishinbo']): Entrant => ({
  name: `カモ${String(i)}`,
  look: i,
  lane: i + 1,
  isPlayer: i === 0,
  cond: 0,
  tactic,
  ability: { run: 6, swim: 6, fly: 6, stamina: 5.5, quirk: quirks[0], quirk2: quirks[1], weather: 'kaze', weight: 0, temper: 0, wits: 0, grit: 0 },
});
/** 自分が tactic で、相手が rivals のときの、1着になる割合。 */
function winRate(tactic: Tactic, rivals: readonly Tactic[], quirks?: readonly [Quirk, Quirk], rules = SIDE_RULES): number {
  const field = [entrant(0, tactic, quirks), ...rivals.map((t, k) => entrant(k + 1, t))];
  let wins = 0;
  for (let k = 0; k < RUNS; k++) wins += Number(simulateRace(field, k * 7919 + 11, courseOf(160, 'swim'), 'hare', false, 'ryo', rules).order[0] === 0);
  return wins / RUNS;
}

/** 性格なし・160m・最後が水のときの、ゴールでの差。 */
const plainPay = (pace: Pace, side: Side): number => payOf({ pace, side, lean: 0, lengthM: 160, last: 'swim' });
/** 平均ペースで前にいるカモの、ゴールでの差。 */
const frontPay = (lengthM: number, last: Section): number => payOf({ pace: 'mid', side: 'front', lean: 0, lengthM, last });
/** 300m のコースで、2m 前にゴールする逃げの位置どり。 */
const leadAt = (prog: number): number => sideOffset({ tactic: 'nige', prog, raceLen: 300, stamina: 5.5, last: 'swim', end: 2 });

describe('走るところと性格（版31）', () => {
  it('6つの作戦は、前・まんなか・後ろの3つに分かれる', () => {
    expect(ALL_TACTICS.map((t) => sideOf(t))).toEqual(['front', 'front', 'front', 'middle', 'back', 'back']);
    expect(sideOf(entrant(0, 'jizai').tactic)).toBe('middle');
  });
  it('前が合う性格・後ろが合う性格があり、2つの性格の足し算になる', () => {
    expect(leanOf(['ochoshi', 'medachi'])).toBe(2);
    expect(leanOf(['oikomi', 'nonbiri'])).toBe(-2);
    expect(leanOf(['makezugirai', 'kowagari'])).toBe(0);
    expect(leanOf(['majime', undefined])).toBe(0);
  });
  it('性格に合うところなら得、逆なら損。まんなかは、どちらでもない', () => {
    expect([fitOf(2, 'front'), fitOf(2, 'back'), fitOf(-1, 'back'), fitOf(-2, 'middle')]).toEqual([2, -2, 1, 0]);
  });
});

describe('ペースと、ゴールでの差（版31）', () => {
  it('前にいるカモが1羽までならスロー、2羽なら平均、3羽からハイ。運で1段ずれることがある', () => {
    const line = paceLine(SIDE_RULES, 6);
    expect([0, 1, 2, 3, 5].map((n) => paceBy(n, 0.5, line))).toEqual(['slow', 'slow', 'mid', 'high', 'high']);
    expect(
      [
        [2, 0.01],
        [2, 0.99],
        [1, 0.01],
        [3, 0.99],
      ].map(([n, luck]) => paceBy(n!, luck!, line)),
    ).toEqual(['slow', 'high', 'slow', 'high']);
  });
  it('スローなら前、ハイなら後ろが得', () => {
    expect(plainPay('slow', 'front')).toBeGreaterThan(plainPay('slow', 'middle'));
    expect(plainPay('slow', 'middle')).toBeGreaterThan(plainPay('slow', 'back'));
    expect(plainPay('high', 'back')).toBeGreaterThan(plainPay('high', 'middle'));
    expect(plainPay('high', 'middle')).toBeGreaterThan(plainPay('high', 'front'));
  });
  it('長いコースと、最後が陸のコースは、後ろが少し得', () => {
    expect(frontPay(240, 'swim')).toBeLessThan(frontPay(160, 'swim'));
    expect(frontPay(120, 'swim')).toBe(frontPay(160, 'swim'));
    expect(frontPay(160, 'run')).toBeLessThan(frontPay(160, 'swim'));
    expect(frontPay(160, 'fly')).toBeGreaterThan(frontPay(160, 'swim'));
  });
  it('性格に合わないところを走らせると、言うことを聞かないことがある', () => {
    expect(keepOf(0, 2)).toBe(keepOf(0, 0));
    expect(keepOf(0, -1)).toBeLessThan(keepOf(0, 0));
    expect(keepOf(0, -2)).toBeLessThan(keepOf(0, -1));
    expect(keepOf(2, 2)).toBe(1);
  });
  it('位置どり: スタートは横並び、直線まで作戦の位置、ゴールでは決まった差', () => {
    expect(leadAt(0)).toBe(0);
    expect(leadAt(0.5)).toBe(6);
    expect(leadAt(1)).toBeCloseTo(2);
  });
});

describe('レースの中（版31）', () => {
  const LAZY: readonly Tactic[] = ['jizai', 'jizai', 'sashi', 'sashi', 'oikomi'];
  const RUSH: readonly Tactic[] = ['nige', 'senko', 'nige', 'jizai', 'sashi'];
  it('前にだれもいなければ前へ、前が混んでいれば後ろからが勝ちやすい', () => {
    expect(winRate('nige', LAZY)).toBeGreaterThan(winRate('sashi', LAZY) + 0.05);
    expect(winRate('oikomi', RUSH)).toBeGreaterThan(winRate('senko', RUSH) + 0.05);
  });
  it('同じ相手でも、性格で合うところが変わる', () => {
    const MIXED: readonly Tactic[] = ['nige', 'jizai', 'jizai', 'sashi', 'sashi'];
    expect(winRate('senko', MIXED, ['makezugirai', 'majime'])).toBeGreaterThan(winRate('sashi', MIXED, ['makezugirai', 'majime']) + 0.05);
    expect(winRate('sashi', MIXED, ['oikomi', 'majime'])).toBeGreaterThan(winRate('senko', MIXED, ['oikomi', 'majime']) + 0.05);
  });
  it('CPU も前・まんなか・後ろに散らばる。前の版の選び方は変わらない', () => {
    const sides = Array.from({ length: 1000 }, (_, k) => sideOf(cpuTactic(SIDE_RULES, k / 1000)));
    for (const side of ['front', 'middle', 'back'] as const) expect(sides.filter((x) => x === side).length, side).toBeGreaterThan(200);
    const old = Array.from({ length: 220 }, (_, k) => cpuTactic(BEFORE, k / 220));
    expect(ALL_TACTICS.map((t) => old.filter((x) => x === t).length)).toEqual([10, 20, 20, 60, 60, 50]);
  });
});
