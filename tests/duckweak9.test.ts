/**
 * 苦手を鍛える意味（版9。D331。持ち主の「得意じゃないものに関しても調教する重要性みたいなのがこのゲームであるといい」）のテスト。
 * これまでは、得意な区間も苦手な区間も、調教で同じだけ伸び、レースでも同じように効いた（苦手を鍛える理由がなかった）。
 * - 版9: 適性の低い区間では、低いぶんだけ余計に遅れる（苦手が長いコースほど大きく負ける）
 * - 当日の調教（+1）で、苦手の遅れが減る（苦手な区間が長いコースなら、その区間を鍛える意味がある）
 * - 苦手な区間ほど、調教で残る伸びが大きい（伸びしろ）
 * - 版8までのレースと伸びは前のまま
 */
import { describe, expect, it } from 'vitest';
import {
  VARIED_COURSES,
  cpuTactic,
  grow,
  makeAbility,
  raceTacticAt,
  rng,
  rulesFor,
  simulateRace,
  train,
  type Ability,
  type Course,
  type Entrant,
  type Training,
} from '../src/core/duckrace.ts';

/** 空の区間がいちばん長いコース（苦手の空が効くコース）。 */
const FLY_HEAVY: Course[] = VARIED_COURSES.filter((c) => {
  const len = (k: string) => c.segments.filter((g) => g.kind === k).reduce((a, g) => a + g.len, 0);
  return len('fly') > len('run') && len('fly') > len('swim');
});

/** 自分のカモ（0番）の能力を差しかえて、n レースの平均の着順（1着が 1）。 */
function avgPlace(me: Ability, rules: number, n: number, training: Training | null = null): number {
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: i === 0 ? (training ? train(me, training) : me) : makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: i === 0 ? 'jizai' : cpuTactic(8, r()),
      isPlayer: i === 0,
    }));
    const res = simulateRace(field, 5000 + k, FLY_HEAVY[k % FLY_HEAVY.length]!, 'hare', true, 'ryo', rules);
    sum += res.order.indexOf(0) + 1;
  }
  return sum / n;
}

/** 空だけが苦手（2）で、陸と水が得意（8）のカモ。 */
const weakFly = (): Ability => ({ ...makeAbility(rng(42), 0), run: 8, swim: 8, fly: 2, stamina: 6 });

describe('苦手を鍛える意味（版9。D331）', () => {
  it('版9は 2026-11-28 の卵から。予想レースなども 11/28 0時から', () => {
    expect(rulesFor('2026-11-27')).toBe(8);
    expect(rulesFor('2026-11-28')).toBe(9);
    expect(raceTacticAt(Date.parse('2026-11-27T23:59:00+09:00'))).toBe(8);
    expect(raceTacticAt(Date.parse('2026-11-28T00:00:00+09:00'))).toBe(9);
  });

  it('版9は、苦手（空2）のカモが空の長いコースで、版8より大きく負ける', () => {
    expect(FLY_HEAVY.length).toBeGreaterThan(0);
    const fine: Ability = { ...weakFly(), fly: 5 };
    const lose8 = avgPlace(weakFly(), 8, 400) - avgPlace(fine, 8, 400);
    const lose9 = avgPlace(weakFly(), 9, 400) - avgPlace(fine, 9, 400);
    expect(lose9 - lose8).toBeGreaterThan(0.6);
  }, 300_000);

  it('版9は、苦手な空を当日に鍛える（飛びこみ）と、得意の陸を鍛える（走りこみ）より、版8よりはっきり着順がよくなる', () => {
    const gain8 = avgPlace(weakFly(), 8, 400, 'run') - avgPlace(weakFly(), 8, 400, 'fly');
    const gain9 = avgPlace(weakFly(), 9, 400, 'run') - avgPlace(weakFly(), 9, 400, 'fly');
    expect(gain9 - gain8).toBeGreaterThan(0.25);
  }, 300_000);

  it('版9は、苦手な区間ほど調教で残る伸びが大きい（伸びしろ）。版8までは同じ', () => {
    const a = weakFly();
    const up = (ab: Ability, s: 'run' | 'fly', v9: boolean) => grow(ab, s, 1, v9)[s] - ab[s];
    expect(up(a, 'fly', true)).toBeGreaterThan(up(a, 'run', true) * 1.4);
    expect(up(a, 'fly', false)).toBeCloseTo(up(a, 'run', false), 6);
  });
});

describe('版9のつり合い（D331）', () => {
  it('ふつうの出走表で、開きの平均は 300m に直して 33m 以下（版8は約25m）。作戦ごとの勝ちは公平な取り分の 0.6〜1.5 倍', () => {
    const wins: Partial<Record<string, number>> = {};
    const runs: Partial<Record<string, number>> = {};
    let spread = 0;
    const n = 1500;
    for (let k = 0; k < n; k++) {
      const r = rng(k * 7919 + 13);
      const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
        name: `d${i}`,
        lane: i + 1,
        ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
        cond: 0,
        look: i,
        tactic: cpuTactic(9, r()),
      }));
      const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
      const len = course.segments.reduce((a, g) => a + g.len, 0);
      const res = simulateRace(field, 5000 + k, course, 'hare', true, 'ryo', 9);
      const w = field[res.order[0]!]!.tactic!;
      wins[w] = (wins[w] ?? 0) + 1;
      for (const e of field) runs[e.tactic!] = (runs[e.tactic!] ?? 0) + 1;
      const row = res.track.find((x) => Math.max(...x) >= len) ?? res.track[res.track.length - 1]!;
      spread += ((Math.max(...row) - Math.min(...row)) / len) * 300;
    }
    expect(spread / n).toBeLessThan(33);
    for (const t of Object.keys(runs)) {
      const share = (wins[t] ?? 0) / Math.max(1, runs[t]! / 8);
      expect(share, t).toBeGreaterThan(0.6);
      expect(share, t).toBeLessThan(1.5);
    }
  }, 300_000);
});
