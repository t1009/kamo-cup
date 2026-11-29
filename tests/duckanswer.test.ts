/**
 * 引退カードに載せる答え（D355。隠れていた得意な区間・得意な天気・性格）。答え合わせの画面とカードで、同じ求め方を使う。
 */
import { describe, expect, it } from 'vitest';
import { answerText, answerWords } from '../src/core/duckanswer.ts';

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
});
