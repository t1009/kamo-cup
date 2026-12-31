/**
 * 天気の読み（D450）: 着順だけから読むので、当たるのは半分ほど。言い切らず、いちばんよい天気1つだけを「得意かも」と言う。苦手な天気は、決まりにない。
 */
import { describe, expect, it } from 'vitest';
import { readMemo, TRUST_MAX, type Clues } from '../src/core/duckmemo.ts';
import type { Weather } from '../src/core/duckrace.ts';
import { memoHtml } from '../src/web/duck/memo-view.ts';

/** 天気 weather の日の着順 places（6羽のレース）の手がかり。 */
const days = (weather: Weather, places: number[]): Clues[] => places.map((place) => ({ sectionRanks: [3, 3, 3], size: 6, weather, place }));
/** その手がかりの、読みメモの画面の文字。 */
const text = (clues: Clues[]): string =>
  memoHtml(readMemo(clues, TRUST_MAX), TRUST_MAX, '', true)
    .split('<')
    .map((x) => x.slice(x.indexOf('>') + 1).trim())
    .filter(Boolean)
    .join(' ');

describe('天気の読み', () => {
  it('よい着順が続いた天気が2つあっても、「得意かも」は1つだけ。「得意」と言い切らない', () => {
    const said = text([...days('hare', [1, 1]), ...days('ame', [2, 2])]);
    expect(said).toContain('晴れ 得意かも');
    expect(said).not.toContain('雨 ふつう');
    // 1つに決まったら、ほかの天気を「まだ分からない（走るほど見えてきます）」に残さない
    expect(said).not.toMatch(/まだ分からない：[^ ]*[雨風]/);
    expect(said).not.toMatch(/(晴れ|雨|風) 得意(?!かも)/);
  });
  it('同じくらいなら、まだ決めない', () => {
    expect(text([...days('hare', [2, 2]), ...days('ame', [2, 2])])).not.toContain('得意かも');
  });
  it('負けが続いた天気も、苦手とも「ふつう」とも言わず、まだ分からないと言う（「ふつう」の32%が、本当は得意だった。D454）', () => {
    const said = text(days('kaze', [6, 6]));
    expect(said).not.toMatch(/風 (ふつう|苦手)/);
    expect(said).toMatch(/まだ分からない：[^ ]*風/);
  });
});
