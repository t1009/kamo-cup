/**
 * カモの名前の案を、ワンパターンでなくする（D326。持ち主の「ランダムの名前はもっとバリエーション欲しい。ワンパターンだわ」）のテスト。
 * 版2の表（D220）は約980通りのうち8割強が「頭＋しっぽ」（ポチャ丸・ヨチ太…）で、いつもの名前も「ほかの案」も、ほとんどがこの形だった。
 */
import { describe, expect, it } from 'vitest';
import wordsJson from '../content/words.json';
import { checkDuckName } from '../src/core/duckname.ts';
import { DUCK_NAMES, DUCK_NAMES_V3, NAMES_V3_FROM, duckNamesFor, isComboName } from '../src/core/ducknames.ts';
import { STARS } from '../src/core/duckstars.ts';
import { newCareer } from '../src/core/duckrace.ts';
import { missingChars } from '../src/pixel/text.ts';

const ng = (wordsJson as { ng: string[] }).ng;

describe('名前の案の版3（D326）', () => {
  it('組み合わせの名前（頭＋しっぽ）は3割以下で、1語の名前が450以上ある', () => {
    const combos = DUCK_NAMES_V3.filter(isComboName).length;
    expect(combos / DUCK_NAMES_V3.length).toBeLessThanOrEqual(0.3);
    expect(DUCK_NAMES_V3.length - combos).toBeGreaterThanOrEqual(450);
    // 版2は8割強が組み合わせだった
    expect(DUCK_NAMES.filter(isComboName).length / DUCK_NAMES.length).toBeGreaterThan(0.8);
  });

  it('重ならず、どれも名前のきまりに合い、名物のカモと重ならない', () => {
    expect(new Set(DUCK_NAMES_V3).size).toBe(DUCK_NAMES_V3.length);
    for (const n of DUCK_NAMES_V3) expect(checkDuckName(n, ng, missingChars), n).toEqual({ ok: true, name: n });
    const stars = new Set(STARS.map((s) => s.name));
    expect(DUCK_NAMES_V3.filter((n) => stars.has(n))).toEqual([]);
  });

  it('11/27 の卵から版3。200人のいつもの名前は、組み合わせが3割ほどまで・150通り以上ちがう', () => {
    const names = Array.from({ length: 200 }, (_, i) => newCareer(NAMES_V3_FROM, `p${i}`).name);
    expect(names.filter(isComboName).length / names.length).toBeLessThanOrEqual(0.35);
    expect(new Set(names).size).toBeGreaterThanOrEqual(150);
  });

  it('11/26 までの卵と出走表は、版2の名前のまま（再現を変えない）', () => {
    expect(NAMES_V3_FROM).toBe('2026-11-27');
    expect(duckNamesFor('2026-11-26')).toBe(DUCK_NAMES);
    expect(duckNamesFor(NAMES_V3_FROM)).toBe(DUCK_NAMES_V3);
    expect(DUCK_NAMES).toContain(newCareer('2026-11-26', 'p1').name);
  });
});
