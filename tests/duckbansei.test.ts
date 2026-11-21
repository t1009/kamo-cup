/**
 * 晩成のカモの手直し（D235）のテスト。持ち主の「成長型が晩成だと未勝利のまま終わりやすいね。そこはうまいことバランス調整してね」。
 * 決まりの版3（2026-11-23 の卵）から。晩成は未勝利戦を長く走れて（9戦。ふつうは8戦）、生まれつきの弱さも小さめ。ふつうは少し強く生まれる。版2までは前のまま。
 */
import { describe, expect, it } from 'vitest';
import { bornShift, growthOf, maidenLimit, newCareer, retireNote, SEASON_RACES, type Career, type GrowthType } from '../src/core/duckrace.ts';

/** 成長の型を決めた、その日の卵のカモ（型は見た目などで決まるので、合うものをさがす）。 */
function careerOf(date: string, g: GrowthType): Career {
  for (let k = 0; k < 500; k++) {
    const c = newCareer(date, `b${k}`);
    if (growthOf(c) === g) return c;
  }
  throw new Error('見つからない');
}

describe('晩成のカモの手直し（D235）', () => {
  it('版3の晩成は、未勝利戦を9戦まで、ふつうは8戦まで走れる。早熟は7戦のまま', () => {
    const b = careerOf('2026-11-23', 'bansei');
    expect(maidenLimit(b)).toBe(9);
    const f = careerOf('2026-11-23', 'futsu');
    expect(maidenLimit(f)).toBe(8);
    expect(maidenLimit(careerOf('2026-11-23', 'soujuku'))).toBe(SEASON_RACES);
  });

  it('版2の日は、どの型も未勝利戦は7戦（前のまま）', () => {
    for (let k = 0; k < 60; k++) expect(maidenLimit(newCareer('2026-11-22', `v2-${k}`))).toBe(SEASON_RACES);
  });

  it('版3の晩成は、生まれつきの弱さが版2より小さい', () => {
    expect(bornShift('2026-11-23', 'bansei')).toBeGreaterThan(bornShift('2026-11-22', 'bansei'));
    expect(bornShift('2026-11-23', 'bansei')).toBeLessThan(0);
    expect(bornShift('2026-11-23', 'soujuku')).toBe(bornShift('2026-11-22', 'soujuku'));
    // ふつうは少し強く生まれる（早熟と晩成のあいだ）
    expect(bornShift('2026-11-23', 'futsu')).toBeGreaterThan(bornShift('2026-11-22', 'futsu'));
    expect(bornShift('2026-11-23', 'futsu')).toBeLessThan(bornShift('2026-11-23', 'soujuku'));
  });

  it('引退の文は、そのカモの未勝利戦の上限で書く', () => {
    const b = careerOf('2026-11-23', 'bansei');
    const races = Array.from({ length: 9 }, () => ({ stage: 'maiden' as const, place: 5 }));
    const done = { ...b, stage: 'retired' as const, endReason: 'mishori' as const, races } as Career;
    expect(retireNote(done)).toContain('未勝利戦を9戦で');
  });
});
