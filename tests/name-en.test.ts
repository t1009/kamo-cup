/** 英語の画面の名前の案（D454。「初期名が日本語で、読めない」）。 */
import { describe, expect, it } from 'vitest';
import { DUCK_NAME_MAX } from '../src/core/duckname.ts';
import { ENGLISH_NAMES, englishName } from '../src/core/ducknames-en.ts';

describe('英語の名前の案', () => {
  it('どれも英字だけで、名前の長さに収まり、重ならない', () => {
    for (const name of ENGLISH_NAMES) expect(name).toMatch(new RegExp(`^[A-Z][a-z]{2,${String(DUCK_NAME_MAX - 1)}}$`));
    expect(new Set(ENGLISH_NAMES).size).toBe(ENGLISH_NAMES.length);
  });
  it('同じ数なら同じ名前。もう見せた名前は避ける。全部見せたら、はじめから', () => {
    expect(englishName(7)).toBe(englishName(7));
    const seen = new Set(ENGLISH_NAMES.slice(1));
    expect(englishName(12, seen)).toBe(ENGLISH_NAMES[0]);
    expect(ENGLISH_NAMES).toContain(englishName(3, new Set(ENGLISH_NAMES)));
  });
});
