/**
 * 英語のお別れの言葉（D459 のレビュー）のテスト。「the the Sunny Spot Stakes」になっていた。
 */
import { describe, expect, it, vi } from 'vitest';
import type { Memory } from '../src/core/duckending.ts';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { setItem: () => 0 });
const { memoryText, whenText } = await import('../src/web/duck/ending-view.ts');

/** ふつうのレースで終わったカモの、最後の1戦。 */
const last: Memory = { key: 'final', n: 4, stage: 'yosen', title: 1, place: 2, margin: 0.05, gap: 0.3 };

describe('英語の、何戦目の見出し', () => {
  it('文に「race 〇」とある行には、つけない', () => {
    for (const memory of [
      { key: 'reach', n: 5, label: 'L' },
      { key: 'firstWin', n: 4, losses: 3 },
      { key: 'awake', n: 6, place: 1, stage: 'maiden' },
    ] as Memory[])
      expect(whenText(memory, memoryText(memory, null)), memory.key).toBe('');
  });
  it('1つの日の話でない行（まだこれから・G1 に何回も挑んだ・結び）にも、つけない', () => {
    for (const memory of [{ key: 'notYet' }, { key: 'g1tries', n: 9, places: [8, 9] }, { key: 'races', n: 9, wins: 2 }] as Memory[])
      expect(whenText(memory, memoryText(memory, null)), memory.key).toBe('');
  });
  it('レースの名前だけの行には、つける', () => {
    const memory: Memory = { key: 'photoLoss', n: 7, stage: 'yosen', title: 1 };
    expect(whenText(memory, memoryText(memory, null))).toBe('race 7');
  });
});

describe('英語の、最後の1戦', () => {
  it('the を重ねない。名前のないレースは、ただ「the final race」', () => {
    expect(memoryText(last, null)).toMatch(/^Finished 2nd in the final race, the (?!the )/);
    const { title, ...plain } = last;
    expect(title).toBe(1);
    expect(memoryText({ ...plain, stage: 'maiden' }, null)).toMatch(/^Finished 2nd in the final race, just 0\.3s behind/);
  });
});
