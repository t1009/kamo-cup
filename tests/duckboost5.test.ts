/**
 * ときどき調教で大きく伸びる（会心の調教。D294。版5の卵から）のテスト。持ち主の「たまに調教でかなり成長するようにもしてほしいね」。
 */
import { describe, expect, it } from 'vitest';
import { advance, newCareer, type RaceRecord, type Training } from '../src/core/duckrace.ts';
import { BOOST } from '../src/core/duckwonder.ts';

/** 1戦の記録。 */
const rec = (training: Training): RaceRecord => ({ stage: 'maiden', place: 4, training, food: 'pan', splits: [1, 1, 1] });

/** その日の卵を、走りこみで1戦ずつ走らせた記録（会心の調教が起きたか、伸びた量）。 */
function runs(date: string, n = 400) {
  const out: { boost: boolean; gain: number }[] = [];
  for (let i = 0; i < n; i++) {
    const c = newCareer(date, `boost-${i}`, 0);
    const a = advance(c, rec('run'));
    out.push({ boost: a.races.at(-1)?.boost === true, gain: a.ability.run - c.ability.run });
  }
  return out;
}

describe('会心の調教（D294）', () => {
  it('版5は、ときどき（5〜20%）起きて、伸びが大きい（ふつうの2倍より大きい）', () => {
    const r = runs('2026-11-25');
    const hit = r.filter((x) => x.boost);
    expect(hit.length / r.length).toBeGreaterThan(0.05);
    expect(hit.length / r.length).toBeLessThan(0.2);
    const avg = (xs: { gain: number }[]) => xs.reduce((s, x) => s + x.gain, 0) / xs.length;
    expect(avg(hit)).toBeGreaterThan(avg(r.filter((x) => !x.boost)) * 2);
    expect(BOOST.mult).toBeGreaterThan(2);
  });

  it('ひと休み・ふれあいでは起きない。版4まで（11/23 の卵）では起きない', () => {
    for (let i = 0; i < 200; i++) {
      const c = newCareer('2026-11-25', `boost-${i}`, 0);
      expect(advance(c, rec('rest')).races.at(-1)?.boost).toBeUndefined();
    }
    expect(runs('2026-11-23').some((x) => x.boost)).toBe(false);
  });

  it('同じカモ・同じ戦目なら、いつも同じ（サーバーと画面で同じになる）', () => {
    const c = newCareer('2026-11-25', 'boost-same', 0);
    expect(advance(c, rec('run'))).toEqual(advance(c, rec('run')));
  });
});
