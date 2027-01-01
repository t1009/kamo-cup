/**
 * 英語のお別れの言葉（D459 のレビュー）のテスト。「the the Sunny Spot Stakes」になっていた。
 */
import { describe, expect, it, vi } from 'vitest';
import type { Memory } from '../src/core/duckending.ts';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { setItem: () => 0 });
const { memoryText } = await import('../src/web/duck/ending-view.ts');

/** ふつうのレースで終わったカモの、最後の1戦。 */
const last: Memory = { key: 'final', n: 4, stage: 'yosen', title: 1, place: 2, margin: 0.05, gap: 0.3 };

describe('英語の、最後の1戦', () => {
  it('the を重ねない。名前のないレースは、ただ「the final race」', () => {
    expect(memoryText(last, null)).toMatch(/^Finished 2nd in the final race, the (?!the )/);
    const { title, ...plain } = last;
    expect(title).toBe(1);
    expect(memoryText({ ...plain, stage: 'maiden' }, null)).toMatch(/^Finished 2nd in the final race, just 0\.3s behind/);
  });
});
