/**
 * 覚えるわざをばらけさせる（D295。版5の卵から）のテスト。持ち主の「おぼえるわざが一辺倒すぎる」。
 * 版4までは、条件を満たしたわざのうち、並びの先頭（ラストスパート・スタートダッシュなど条件のゆるいもの）を毎回覚えていた。
 */
import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, WAZA, learnWaza, newCareer, raceOptions, type RaceRecord, type Waza } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';

/** どのわざの条件も満たす1戦（雨・最後と最初の区間がいちばん速い・0.1秒差で1着・G1）。 */
const rich: RaceRecord = { stage: 'kessho', place: 1, training: 'run', splits: [1, 1, 1], weather: 'ame', lastBest: true, firstBest: true, margin: 0.1 };

/** 卵をかえて、その1戦で覚えたわざを数える。 */
function learned(date: string, n = 600): Map<Waza | 'none', number> {
  const out = new Map<Waza | 'none', number>();
  for (let i = 0; i < n; i++) {
    const w = learnWaza(newCareer(date, `waza-${i}`, 0), rich)[0] ?? 'none';
    out.set(w, (out.get(w) ?? 0) + 1);
  }
  return out;
}

describe('覚えるわざ（D295）', () => {
  it('版5は、条件を満たしたわざの中からばらけて選ぶ（1つのわざが半分をこえない）。覚えない回もある', () => {
    const m = learned('2026-11-25');
    const got = [...m.entries()].filter(([w]) => w !== 'none');
    expect(got.length).toBeGreaterThanOrEqual(4);
    const total = got.reduce((a, [, n]) => a + n, 0);
    for (const [, n] of got) expect(n / total).toBeLessThan(0.5);
    expect(m.get('none') ?? 0).toBeGreaterThan(0);
  });

  it('版4は前のまま（ほとんどが並びの先頭のわざ。雨ぎらいのカモは雨巧者を覚えない）', () => {
    const m = learned('2026-11-23', 50);
    expect((m.get(WAZA[0]!) ?? 0) / 50).toBeGreaterThan(0.8);
  });
});

describe('引退までのわざのばらけ（D304）', () => {
  it('版6（11/25 の卵から。D305・D306）は、引退までに覚えるわざがばらける（どのわざも、覚えるカモが45%以下）', () => {
    const F = ['pan', 'sakana', 'aona'] as const;
    const T = ['run', 'swim', 'fly', 'rest'] as const;
    const N = 120;
    const cnt = new Map<Waza, number>();
    for (let i = 0; i < N; i++) {
      const key = `wzd${i}`;
      let c = newCareer('2026-11-25', key, 0);
      for (let r = 0; c.stage !== 'retired' && r < 25; r++) {
        const opts = raceOptions(c, key);
        c = playTurn(c, key, {
          option: (i + r) % opts.length,
          training: T[(i * 3 + r) % 4]!,
          food: F[(i + r) % 3]!,
          ...(c.stage !== 'maiden' ? { tactic: ALL_TACTICS[(i + r) % 6]! } : {}),
        }).career;
      }
      for (const w of c.waza ?? []) cnt.set(w, (cnt.get(w) ?? 0) + 1);
    }
    for (const [w, n] of cnt) expect(n / N, w).toBeLessThanOrEqual(0.45);
    // ひらめき: 条件のないわざも、ときどき覚える
    expect(cnt.size).toBeGreaterThanOrEqual(8);
  }, 120_000);
});
