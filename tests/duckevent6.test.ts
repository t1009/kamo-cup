/**
 * ハプニング（出遅れ・パンくず・迷子・転ぶ）が致命的にならない（D307。版6と、11/25 からの予想レースなど）のテスト。
 * 持ち主の声（2026-11-24）:「出遅れとパンはかなり致命的ですね。出遅れのインパクトはでかすぎる。もうちょっとインパクト小さくてもいい」。
 * 版5で能力の差を縮めた（D287・D305）のに、ハプニングで止まる・遅くなる分はそのままだったので、ハプニングに当たったカモはほとんど勝てなかった。
 */
import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, VARIED_COURSES, makeAbility, rng, simulateRace, type EffectKind, type Entrant } from '../src/core/duckrace.ts';

const WEATHERS = ['hare', 'ame', 'kaze'] as const;

/**
 * ふつうの出走表でたくさん走らせ、ハプニングの種類ごとに、当たったカモの勝率と平均の着順を数える。
 * 1回走らせて全部の種類を数え、同じ引数なら覚えておく（前は種類ごとに走らせ、1つのテストが40秒止まって vitest の見張りが時間切れのエラーを出した）。
 */
function hitStatsAll(rules: number, gap?: number, cap?: boolean): Map<EffectKind, { win: number; place: number }> {
  const key = JSON.stringify([rules, gap, cap]);
  const hit0 = hitCache.get(key);
  if (hit0) return hit0;
  const sum = new Map<EffectKind, { n: number; win: number; place: number }>();
  for (let k = 0; k < 1500; k++) {
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 97 + i * 13 + 7), 0),
      cond: 0,
      look: i,
      tactic: ALL_TACTICS[(k + i) % ALL_TACTICS.length]!,
    }));
    const res = simulateRace(field, 1000 + k, VARIED_COURSES[k % VARIED_COURSES.length]!, WEATHERS[k % WEATHERS.length]!, true, 'ryo', rules, gap, cap);
    for (const kind of new Set(res.effects.map((e) => e.kind))) {
      const hit = new Set(res.effects.filter((e) => e.kind === kind).map((e) => e.i));
      const c = sum.get(kind) ?? { n: 0, win: 0, place: 0 };
      res.order.forEach((i, p) => {
        if (!hit.has(i)) return;
        c.n++;
        c.place += p + 1;
        if (p === 0) c.win++;
      });
      sum.set(kind, c);
    }
  }
  const out = new Map([...sum].map(([k, c]) => [k, { win: c.win / c.n, place: c.place / c.n }] as const));
  hitCache.set(key, out);
  return out;
}

/** hitStatsAll の覚え（引数ごと）。 */
const hitCache = new Map<string, Map<EffectKind, { win: number; place: number }>>();

/** そのハプニングに当たったカモの勝率と平均の着順。 */
function hitStats(kind: EffectKind, rules: number, gap?: number, cap?: boolean): { win: number; place: number } {
  return hitStatsAll(rules, gap, cap).get(kind) ?? { win: 0, place: Infinity };
}

describe('ハプニングの重さ（D307）', () => {
  it('版6は、ねぼすけの出遅れ・パンくず・迷子・転ぶに当たっても、ときどき勝てる（勝率 3% 以上・平均の着順 6着より前）', () => {
    for (const kind of ['zzz', 'pan', 'maigo', 'trip'] as const) {
      const s = hitStats(kind, 6);
      expect(s.win, kind).toBeGreaterThanOrEqual(0.03);
      expect(s.place, kind).toBeLessThan(6);
    }
  }, 120_000);

  it('11/25 からの予想レースなど（版1で開きを縮め、頭打ちにして走る）も同じ', () => {
    for (const kind of ['zzz', 'pan'] as const) {
      const s = hitStats(kind, 1, 0.3, true);
      expect(s.win, kind).toBeGreaterThanOrEqual(0.03);
      expect(s.place, kind).toBeLessThan(6);
    }
  }, 120_000);

  it('ハプニングに当たらないほうが有利なのは変わらない（当たると、平均より半分の着以上うしろ）', () => {
    const s = hitStats('pan', 6);
    expect(s.place).toBeGreaterThan(4.5 + 0.5);
  }, 120_000);
});
