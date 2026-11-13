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

describe('BGM の楽譜', () => {
  it('どの曲も、旋律とベースの長さがそろい、音がすべて読める', async () => {
    const { BGM, parseScore, noteFreq } = await import('../src/web/duck/sound-data.ts');
    for (const [name, b] of Object.entries(BGM)) {
      const m = parseScore(b.melody);
      const bass = parseScore(b.bass);
      const len = (xs: Array<[string, number]>) => xs.reduce((a, [, d]) => a + d, 0);
      expect(len(m), name).toBe(len(bass));
      expect(len(m) % 8, name).toBe(0);
      for (const [n, d] of [...m, ...bass]) {
        if (n !== '-') expect(noteFreq(n), `${name} ${n}`).toBeGreaterThan(0);
        expect(d).toBeGreaterThan(0);
      }
    }
  });
});
