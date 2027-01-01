/**
 * 最後のレース（引退する日）の言葉と、読み当ての手がかり（D460）のテスト: 次のレースがあるような言い方をしない・集めた読みメモを、問いの横に出す。
 */
import { describe, expect, it } from 'vitest';
import { memoOf } from '../src/core/duckplan.ts';
import { FACT, vary, varyLast } from '../src/core/duckreasonwords.ts';
import type { Memo } from '../src/core/duckmemo.ts';
import { newCareer, QUIRK_NAME } from '../src/core/duckrace.ts';
import { quizClues } from '../src/web/duck/memo-view.ts';

/** 言いかえを、ぜんぶ出すだけの種の数。 */
const SEEDS = 40;
/** これからがあるカモへの言い方。 */
const LATER = /まだ力が足りない|次こそ|ほしい|足りなくても/;
/** 何も走っていないカモのメモ。 */
const EMPTY = memoOf(newCareer('2027-01-02', 'last-words'));

describe('引退する日の、わけの1行', () => {
  it('どのわけも、次のレースがあるような言い方をしない', () => {
    const said = Object.values(FACT).flatMap((x) => Array.from({ length: SEEDS }, (_, k) => varyLast(x, k)));
    expect(said.filter((x) => LATER.test(x))).toEqual([]);
  });
  it('言いなおす文がなければ、いつもの言い方', () => {
    expect(varyLast(FACT.winBoth, 3)).toBe(vary(FACT.winBoth, 3));
  });
});

describe('読み当ての手がかり', () => {
  it('まだ何も読めていなければ、そう言う', () => {
    const clues = quizClues(EMPTY);
    expect(clues.trait).toContain('まだ見ていない');
    expect(clues.weather).toContain('晴れ まだ');
  });
  it('集めた区間の順位・天気ごとの着順・見えた性格を出す（答えではなく、手がかりを見せる）', () => {
    const memo: Memo = {
      ...EMPTY,
      sections: { ...EMPTY.sections, swim: { grade: '◎', notes: [], ranks: [1, 1], sure: true } },
      weather: { ...EMPTY.weather, ame: { grade: '◎', places: [1] }, kaze: { grade: '△', places: [4, 6] } },
      likelyWeather: 'ame',
      traits: [{ trait: 'nebosuke', count: 2 }],
    };
    const clues = quizClues(memo);
    expect(clues.section).toContain('水 1・1位');
    expect(clues.section).not.toContain('得意');
    expect(clues.weather).toContain('雨 1.0着（1戦）');
    expect(clues.weather).toContain('風 5.0着（2戦）');
    expect(clues.weather).toContain('晴れ まだ');
    expect(clues.weather).not.toContain('得意');
    expect(clues.trait).toContain(`${QUIRK_NAME.nebosuke} ×2`);
  });
});
