/**
 * レースのペース（D327。版8の卵と、11/27 からの予想レースなど）のテスト。
 * 持ち主の声（2026-11-26）:「レースの展開のアヤが表現されればいい。競馬みたいに。ペースによって勝ち負けが影響したり」「逆もしかり。ペース配分的なところも」。
 * 版7は 85% が写真判定で、前に行くカモの数で勝つ作戦が変わらなかった（docs/reviews/race-2026-11-26）。
 */
import { describe, expect, it } from 'vitest';
import {
  ALL_TACTICS,
  VARIED_COURSES,
  courseLen,
  cpuTactic,
  makeAbility,
  predictPace,
  raceTacticAt,
  raceTacticOn,
  rng,
  simulateRace,
  type Entrant,
  type Pace,
  type Tactic,
} from '../src/core/duckrace.ts';

const FRONT: readonly Tactic[] = ['oonige', 'nige', 'senko'];
const BACK: readonly Tactic[] = ['sashi', 'oikomi'];

/** ふつうの出走表（8羽・CPU と同じ作戦の配り方）で n レース走らせて、ペースごとの勝ちと、ゴールの差を数える。 */
function paceStats(rules: number, n: number) {
  const by: Record<Pace, { races: number; fw: number; bw: number; fr: number; br: number }> = {
    slow: { races: 0, fw: 0, bw: 0, fr: 0, br: 0 },
    mid: { races: 0, fw: 0, bw: 0, fr: 0, br: 0 },
    high: { races: 0, fw: 0, bw: 0, fr: 0, br: 0 },
  };
  const wins: Partial<Record<Tactic, number>> = {};
  const runs: Partial<Record<Tactic, number>> = {};
  let close = 0;
  let wide = 0;
  let maxSpread = 0;
  let paces = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: cpuTactic(rules, r()),
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const len = courseLen(course);
    const res = simulateRace(field, 5000 + k, course, (['hare', 'ame', 'kaze'] as const)[k % 3]!, true, 'ryo', rules);
    if (res.pace) paces++;
    const w = field[res.order[0]!]!.tactic!;
    wins[w] = (wins[w] ?? 0) + 1;
    field.forEach((e) => (runs[e.tactic!] = (runs[e.tactic!] ?? 0) + 1));
    const row = res.track.find((x) => Math.max(...x) >= len) ?? res.track[res.track.length - 1]!;
    // ゴールの瞬間の1着と2着の差（m）。0.15秒の差は、このゲームの速さでは約4m にあたり、写真判定の物差しにならない
    const s = [...row].sort((a, b) => b - a);
    if (s[0]! - s[1]! < 1) close++;
    if (s[0]! - s[1]! >= 5) wide++;
    maxSpread = Math.max(maxSpread, Math.max(...row) - Math.min(...row));
    const b = by[res.pace ?? 'mid'];
    b.races++;
    b.fr += field.filter((e) => FRONT.includes(e.tactic!)).length;
    b.br += field.filter((e) => BACK.includes(e.tactic!)).length;
    if (FRONT.includes(w)) b.fw++;
    if (BACK.includes(w)) b.bw++;
  }
  /** 公平な取り分（出た数 ÷ 8）の何倍勝ったか。 */
  const ratio = (wn: number, rn: number) => wn / Math.max(1, rn / 8);
  const share = Object.fromEntries(ALL_TACTICS.map((t) => [t, ratio(wins[t] ?? 0, runs[t] ?? 0)])) as Record<Tactic, number>;
  return {
    share,
    front: { slow: ratio(by.slow.fw, by.slow.fr), high: ratio(by.high.fw, by.high.fr) },
    back: { slow: ratio(by.slow.bw, by.slow.br), high: ratio(by.high.bw, by.high.br) },
    races: { slow: by.slow.races, mid: by.mid.races, high: by.high.races },
    close: close / n,
    wide: wide / n,
    maxSpread,
    paces,
  };
}

describe('レースのペース（D327）', () => {
  it('予想ペースは、前に行く作戦の多さで決まる（前がいなければスロー、逃げが多ければハイ）', () => {
    expect(predictPace(['jizai', 'sashi', 'oikomi', 'sashi', 'jizai', 'senko', 'oikomi', 'jizai'])).toBe('slow');
    expect(predictPace(['nige', 'sashi', 'senko', 'jizai', 'oikomi', 'oikomi', 'sashi', 'jizai'])).toBe('mid');
    expect(predictPace(['oonige', 'nige', 'nige', 'senko', 'senko', 'oikomi', 'sashi', 'jizai'])).toBe('high');
  });

  it('版8は、スローなら前に行く作戦が、ハイなら後ろで控える作戦が勝つ（1.3 倍以上と 0.85 倍以下）', () => {
    const s = paceStats(8, 2000);
    expect(s.paces).toBe(2000);
    expect(s.races.slow).toBeGreaterThan(300);
    expect(s.races.high).toBeGreaterThan(300);
    expect(s.front.slow).toBeGreaterThan(1.3);
    expect(s.back.slow).toBeLessThan(0.85);
    expect(s.back.high).toBeGreaterThan(1.3);
    expect(s.front.high).toBeLessThan(0.85);
  }, 300_000);

  it('版8でも、ならすと作戦ごとの勝ちはつり合い、ゴールで1m未満の差は4割未満・5m以上は2割以上、開きは 70m 未満', () => {
    const s = paceStats(8, 2000);
    for (const t of ALL_TACTICS) {
      expect(s.share[t], t).toBeGreaterThan(0.6);
      expect(s.share[t], t).toBeLessThan(1.5);
    }
    expect(s.close).toBeLessThan(0.4);
    expect(s.wide).toBeGreaterThan(0.2);
    // 版7は1m未満が46%（ゴールで団子）
    expect(paceStats(7, 400).close).toBeGreaterThan(0.4);
    expect(s.maxSpread).toBeLessThan(70);
  }, 300_000);

  it('版7（11/26 の卵）と、11/26 までの予想レースなどは前のまま（ペースなし）', () => {
    expect(paceStats(7, 50).paces).toBe(0);
    expect(raceTacticAt(Date.parse('2026-11-26T23:59:00+09:00'))).toBe(7);
    expect(raceTacticAt(Date.parse('2026-11-27T00:00:00+09:00'))).toBe(8);
    expect(raceTacticAt(Date.parse('2026-11-25T23:00:00+09:00'))).toBe(0);
    expect(raceTacticOn('2026-11-27')).toBe(8);
  });
});
