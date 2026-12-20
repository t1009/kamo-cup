/**
 * 名前の表の版4（D385。持ち主の「チビ丸も表から外してください」）のテスト。
 * 版3の表に、実在のキャラクターに似た「チビ丸」があった。今日までのレースの再現を変えないよう、次の日の卵とレースから版4にする。
 */
import { describe, expect, it } from 'vitest';
import { DUCK_NAMES_V3, DUCK_NAMES_V4, NAMES_V4_FROM, duckNamesFor } from '../src/core/ducknames.ts';
import { newCareer, nextField } from '../src/core/duckrace.ts';

/** はじめの名前を調べる人数（表は約690通りなので、2000人いればチビ丸を引く人がいる）。 */
const KEYS = 2000;

/** その日の、KEYS 人のはじめの名前。 */
function names(date: string): string[] {
  return Array.from({ length: KEYS }, (_, i) => newCareer(date, `p${i}`).name);
}

describe('名前の表の版4（D385）', () => {
  it('版4は 2026-12-22 の卵とレースから。前の日までは版3のまま（出走表とレースの再現を変えない）', () => {
    expect(NAMES_V4_FROM).toBe('2026-12-22');
    expect(duckNamesFor('2026-12-21')).toBe(DUCK_NAMES_V3);
    expect(duckNamesFor(NAMES_V4_FROM)).toBe(DUCK_NAMES_V4);
  });

  it('版4は、版3から「チビ丸」だけを外した表（ほかの名前と並びはそのまま）', () => {
    expect(DUCK_NAMES_V4).not.toContain('チビ丸');
    expect(DUCK_NAMES_V4).toEqual(DUCK_NAMES_V3.filter((n) => n !== 'チビ丸'));
  });

  it('版4の日の、はじめの名前と CPU のカモの名前は、版4の表から（前の日は2000人の中にチビ丸がいて、版4の日はいない）', () => {
    expect(names('2026-12-21')).toContain('チビ丸');
    expect(names(NAMES_V4_FROM)).not.toContain('チビ丸');
    for (const entry of nextField(newCareer(NAMES_V4_FROM, 'n1'), 'n1', 'run').field) if (!entry.isPlayer) expect(DUCK_NAMES_V4).toContain(entry.name);
  });
});
