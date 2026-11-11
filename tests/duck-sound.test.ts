/**
 * 効果音の譜面のテスト（音の高さが読めること、長すぎないこと）。
 */
import { describe, expect, it } from 'vitest';
import { SFX, noteFreq, sfxLength } from '../src/web/duck/sound-data.ts';

describe('効果音の譜面', () => {
  it('音の名前を周波数にする（A4 = 440Hz、1オクターブ上で2倍）', () => {
    expect(noteFreq('A4')).toBeCloseTo(440);
    expect(noteFreq('A5')).toBeCloseTo(880);
    expect(noteFreq('C4')).toBeCloseTo(261.63, 1);
    expect(noteFreq('C#4')).toBeCloseTo(277.18, 1);
    expect(noteFreq('-')).toBe(0);
  });

  it('すべての音が読め、どの効果音も1.5秒以内、音量は1以下', () => {
    for (const [name, s] of Object.entries(SFX)) {
      for (const [n, d] of s.notes) {
        if (n !== '-') expect(noteFreq(n), `${name} ${n}`).toBeGreaterThan(0);
        expect(d).toBeGreaterThan(0);
      }
      expect(sfxLength(s), name).toBeLessThanOrEqual(1.5);
      expect(s.vol).toBeLessThanOrEqual(1);
    }
  });
});
