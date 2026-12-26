/**
 * 引退カードに載せる答え（D355。隠れていた得意な区間・得意な天気・性格）。答え合わせの画面とカードで、同じ求め方を使う。
 */
import { describe, expect, it } from 'vitest';
import { answerText, answerWords, careerAnswer, growthWord } from '../src/core/duckanswer.ts';
import { newCareer } from '../src/core/duckrace.ts';

describe('引退カードに載せる答え（D355）', () => {
  it('得意は、いちばん高い区間（同じ高さならどれも）と得意な天気。性格は2つあれば2つ', () => {
    const base = { run: 7, swim: 9, fly: 9, stamina: 5, weather: 'ame', quirk: 'nonbiri', quirk2: 'maigo' } as const;
    expect(answerWords(base)).toEqual({ sections: ['水', '空'], weather: '雨', nature: ['のんびり屋', 'まいご'] });
    expect(answerWords({ ...base, run: 10, quirk2: undefined, weather: 'hare' })).toEqual({ sections: ['陸'], weather: '晴れ', nature: ['のんびり屋'] });
  });
});

describe('答えをカードの形につなげる（D355）', () => {
  it('日本語は「・」、英語は「, 」で区切り、言葉は訳す', () => {
    const words = { sections: ['水'], weather: '雨', nature: ['のんびり屋', 'まいご'] };
    expect(answerText(words, (s) => s, false)).toEqual({ strong: '水・雨', nature: 'のんびり屋・まいご' });
    expect(answerText(words, (s) => `[${s}]`, true)).toEqual({ strong: '[水], [雨]', nature: '[のんびり屋], [まいご]' });
  });

  it('成長の型も答えに載せる（D401）。型のない古い卵には出さない', () => {
    const c = newCareer('2026-12-26', 'g');
    expect(['早熟', 'ふつう', '晩成']).toContain(growthWord(c));
    expect(growthWord(newCareer('2026-11-12', 'g'))).toBeUndefined();
    expect(careerAnswer(c)).toEqual({ ...answerWords(c.ability), growth: growthWord(c) });
    const words = { sections: ['水'], weather: '雨', nature: ['まいご'], growth: '晩成' };
    expect(answerText(words, (s) => s, false).growth).toBe('晩成');
    expect(answerText({ ...words, growth: undefined }, (s) => s, false)).not.toHaveProperty('growth');
  });
});
