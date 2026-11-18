/**
 * カモの名前（src/core/duckname.ts）のテスト。使える字・長さ・NG ワード・カードに描けるかを確かめる。
 */
import { describe, expect, it } from 'vitest';
import wordsJson from '../content/words.json';
import { checkDuckName } from '../src/core/duckname.ts';
import { missingChars } from '../src/pixel/text.ts';
import { DUCK_NAMES } from '../src/core/duckrace.ts';

const ng = (wordsJson as { ng: string[] }).ng;
/** NG ワードと、ドット文字で描けない字を使って、名前を調べる。 */
const check = (s: string) => checkDuckName(s, ng, missingChars);

describe('カモの名前', () => {
  it('デフォルトの名前はすべて使える（カードに描ける）', () => {
    for (const n of DUCK_NAMES) expect(check(n), n).toEqual({ ok: true, name: n });
  });

  it('ひらがな・カタカナ・漢字で8文字まで。空白は詰める', () => {
    expect(check(' しろ まる ')).toEqual({ ok: true, name: 'しろまる' });
    expect(check('大穴号')).toEqual({ ok: true, name: '大穴号' });
    expect(check('ガーガー丸々')).toEqual({ ok: true, name: 'ガーガー丸々' });
    // 英字の名前もよい（英語で遊ぶ人のため。カードのドット文字に英字がある）
    expect(check('Gary')).toEqual({ ok: true, name: 'Gary' });
    expect(check('Goldie')).toEqual({ ok: true, name: 'Goldie' });
  });

  it.each([
    ['', '入れて'],
    ['あいうえおかきくけ', '8文字'],
    ['duck_1', 'ひらがな'],
    ['かも123', 'ひらがな'],
    ['見てhttp', '使えません'],
    ['Fuckduck', '使えません'],
    ['かも♪', 'ひらがな'],
    ['バカモ', '使えません'],
    ['ｂａｋａ', 'ひらがな'],
  ])('「%s」は断る', (name, reason) => {
    const r = check(name);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain(reason);
  });

  it('カードに描けない漢字は断る', () => {
    const r = check('鷭');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('カードに描けない');
  });
});
