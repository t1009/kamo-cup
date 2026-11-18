/**
 * 成績表（近走）のテスト（D101）。だれが見ても同じで、本当の得意が読み取れること。
 */
import { describe, expect, it } from 'vitest';
import { bestSection, dailyFinal, SECTIONS } from '../src/core/duckrace.ts';
import { formRead, pastRuns, FORM_RUNS, COURSE_SHORT } from '../src/core/duckform.ts';
import { EN } from '../src/web/duck/strings-en.ts';

describe('成績表（近走）', () => {
  it('同じ日・同じカモなら同じ近走（だれが見ても同じ）。3走あり、着順と区間の順位は1〜6', () => {
    const { field } = dailyFinal('2026-11-14');
    for (const e of field) {
      const a = pastRuns(e, '2026-11-14');
      expect(pastRuns(e, '2026-11-14')).toEqual(a);
      expect(a).toHaveLength(FORM_RUNS);
      for (const p of a) {
        expect(p.place).toBeGreaterThanOrEqual(1);
        expect(p.place).toBeLessThanOrEqual(6);
        for (const r of Object.values(p.ranks)) expect(r! >= 1 && r! <= 6).toBe(true);
      }
    }
  });

  it('近走の区間の順位から読んだ得意は、本当のいちばん得意な区間と、でたらめより よく合う', () => {
    let hit = 0;
    let n = 0;
    for (let k = 0; k < 200; k++) {
      const date = new Date(Date.parse('2026-01-01T00:00:00Z') + k * 86400e3).toISOString().slice(0, 10);
      for (const e of dailyFinal(date).field) {
        const f = formRead(pastRuns(e, date));
        const known = SECTIONS.filter((s) => f[s] !== null);
        if (known.length < 3) continue;
        const read = known.reduce((x, s) => (f[s]! < f[x]! ? s : x));
        n++;
        if (read === bestSection(e.ability)) hit++;
      }
    }
    // でたらめなら 1/3
    expect(hit / n).toBeGreaterThan(0.5);
  });

  it('コースの短い名前は英語の辞書にある', () => {
    expect(Object.values(COURSE_SHORT).filter((x) => !(x in EN))).toEqual([]);
  });
});
