/**
 * 卵の画面と、今日のカモの画面の見出しのテスト（D449）: 「1月1日の今日の2羽目の卵」のように、日付と「今日」を重ねない。
 */
import { describe, expect, it } from 'vitest';
import { duckTitle, eggTitle } from '../src/web/duck/top-view.ts';

describe('卵の画面の見出し', () => {
  it('日付と、2羽目からは何羽目かを言う', () => {
    expect(eggTitle('1月1日', 0, false)).toBe('1月1日の卵');
    expect(eggTitle('1月1日', 1, false)).toBe('1月1日の2羽目の卵');
    expect(eggTitle('Jan 1', 0, true)).toBe("Today's egg · Jan 1");
    expect(eggTitle('Jan 1', 2, true)).toBe("Today's egg #3 · Jan 1");
  });
  it('今日のカモの画面も、日付と「今日」を重ねない', () => {
    expect(duckTitle('1月1日', 0, false)).toBe('1月1日のカモ');
    expect(duckTitle('1月1日', 1, false)).toBe('1月1日の2羽目');
    expect(duckTitle('Jan 1', 0, true)).toBe("Today's duck · Jan 1");
    expect(duckTitle('Jan 1', 2, true)).toBe("Today's duck #3 · Jan 1");
  });
});
