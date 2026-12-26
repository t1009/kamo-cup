/**
 * 成長の型（早熟・ふつう・晩成）を、読めたあとはいつも見せる（D400。持ち主の「成長タイプが1回しか出ない」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { growthOf, newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { growthLine, growthNewsHtml, growthText } from '../src/web/duck/growth-view.ts';

const DAY = rulesFrom(19);
/** n 戦走ったカモ。 */
const raced = (n: number, key = 'g'): Career => ({
  ...newCareer(DAY, key),
  races: Array.from({ length: n }, (): RaceRecord => ({ stage: 'maiden', place: 2, training: 'run', splits: [], plan: 'win' })),
});
/** 晩成のカモの鍵。 */
const LATE = Array.from({ length: 50 }, (_, k) => `g${String(k)}`).find((key) => growthOf(newCareer(DAY, key)) === 'bansei')!;

describe('成長の型の見せ方（D400）', () => {
  it('読めるようになる（6戦）までは出さない。そのあとは、いつも出す', () => {
    expect(growthLine(raced(5))).toBe('');
    for (const n of [6, 7, 12]) expect(growthLine(raced(n))).toContain('data-growth');
  });

  it('いちばん強い戦目もいっしょに言う', () => {
    expect(growthText(raced(6, LATE))).toBe('晩成（いちばん強いのは14戦目ごろ）');
  });

  it('引退したカモは、何戦でも出す', () => {
    expect(growthLine({ ...raced(3), stage: 'retired' })).toContain('data-growth');
  });

  it('読めるようになったレースの結果で、1回だけ知らせる', () => {
    expect(growthNewsHtml(raced(5), raced(6))).toContain('成長の型が読めた');
    expect(growthNewsHtml(raced(6), raced(7))).toBe('');
    expect(growthNewsHtml(raced(4), raced(5))).toBe('');
    // そのレースで引退したら、知らせない（答え合わせの画面に出る）
    expect(growthNewsHtml(raced(5), { ...raced(6), stage: 'retired' })).toBe('');
  });
});
