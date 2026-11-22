/**
 * くせと得意が食い違わない（D259）のテスト。仮想ユーザーのレビュー（2026-11-22 深夜。4組）:
 * 「くせが『雨ぎらい』なのに、答え合わせは『得意な天気：雨』、わざは『雨巧者』」。
 * 2026-11-23 の卵から: 雨が得意なカモには雨ぎらいをつけない。雨ぎらいのカモは雨巧者を覚えない。前の日の卵は前のまま（再現のため）。
 */
import { describe, expect, it } from 'vitest';
import { KUSE_FIT_FROM, learnWaza, newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';

/** 雨のレースで1着の記録。 */
const rainWin: RaceRecord = { stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1], weather: 'ame' };

/** その日の卵を、たくさんの人の分つくる。 */
const eggs = (date: string): Career[] => Array.from({ length: 3000 }, (_, i) => newCareer(date, `kusefit-${i}`));

describe('くせと得意が食い違わない（D259）', () => {
  it('2026-11-23 の卵からは、雨が得意なカモに雨ぎらいがつかない', () => {
    expect(KUSE_FIT_FROM).toBe('2026-11-23');
    const bad = eggs('2026-11-23').filter((c) => c.ability.weather === 'ame' && c.kuse?.includes('amegirai'));
    expect(bad).toEqual([]);
  });

  it('前の日の卵は、前のまま（食い違うカモもいる。走った記録を同じに再現するため）', () => {
    const old = eggs('2026-11-22').filter((c) => c.ability.weather === 'ame' && c.kuse?.includes('amegirai'));
    expect(old.length).toBeGreaterThan(0);
  });

  it('2026-11-23 の卵からは、雨ぎらいのカモは雨巧者を覚えない（前の日の卵は前のまま）', () => {
    const c = (date: string): Career => ({ ...newCareer(date, 'kusefit-w'), kuse: ['amegirai'], waza: [] });
    expect(learnWaza(c('2026-11-23'), rainWin)).not.toContain('amekosha');
    expect(learnWaza(c('2026-11-22'), rainWin)).toContain('amekosha');
  });
});
