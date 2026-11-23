/**
 * 覚えるわざをばらけさせる（D295。版5の卵から）のテスト。持ち主の「おぼえるわざが一辺倒すぎる」。
 * 版4までは、条件を満たしたわざのうち、並びの先頭（ラストスパート・スタートダッシュなど条件のゆるいもの）を毎回覚えていた。
 */
import { describe, expect, it } from 'vitest';
import { WAZA, learnWaza, newCareer, type RaceRecord, type Waza } from '../src/core/duckrace.ts';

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
