/**
 * カモとの信頼（D196）のテスト。調教「ふれあう」で信頼が上がり、信頼に応じて読みメモの中身が増えることを確かめる。
 * 持ち主の「信頼度を上げる調教で信頼度が上がれば読みメモ増える」。
 */
import { describe, expect, it } from 'vitest';
import { readMemo, trustOf, TRUST_MAX, type Clues } from '../src/core/duckmemo.ts';
import { grow, train, trainingFeel, newCareer, type Training } from '../src/core/duckrace.ts';
import { TRAININGS } from '../src/core/duckturn.ts';

/** 2戦ぶんの手がかり（区間・天気・性格がそろう）。 */
const CLUES: Clues[] = [
  { feel: { section: 'swim', mark: '◎' }, sectionRanks: [6, 1, 5], weather: 'ame', place: 1, traits: ['kuishinbo'] },
  { sectionRanks: [5, 1, 5], weather: 'ame', place: 2, traits: ['kuishinbo'] },
];

/** 調教の並びを、レースの記録の形にする。 */
const races = (ts: Training[]) => ts.map((training) => ({ training }));

describe('信頼', () => {
  it('調教「ふれあう」をした数だけ上がり、TRUST_MAX で止まる', () => {
    expect(trustOf(races([]))).toBe(0);
    expect(trustOf(races(['run', 'rest', 'swim']))).toBe(0);
    expect(trustOf(races(['fureai', 'run', 'fureai']))).toBe(2);
    expect(trustOf(races(['fureai', 'fureai', 'fureai', 'fureai', 'fureai']))).toBe(TRUST_MAX);
  });

  it('「ふれあう」は選べる調教で、能力は育たない（手ごたえの区間もない）', () => {
    expect(TRAININGS).toContain('fureai');
    const a = newCareer('2026-11-21', 'a').ability;
    expect(train(a, 'fureai')).toEqual(a);
    expect(grow(a, 'fureai')).toEqual(a);
    expect(trainingFeel(a, 'fureai', 1).text.length).toBeGreaterThan(0);
  });
});

describe('信頼で読みメモが増える', () => {
  it('信頼 0: 手がかりの文は残るが、区間・天気の印も性格も出ない', () => {
    const m = readMemo(CLUES, 0);
    expect(m.sections.swim.grade).toBe('？');
    expect(m.sections.swim.notes.length).toBeGreaterThan(0);
    expect(m.weather.ame.grade).toBe('？');
    expect(m.weather.ame.places).toEqual([1, 2]);
    expect(m.traits).toEqual([]);
  });

  it('信頼 1: 区間の印が出る（天気はまだ）', () => {
    const m = readMemo(CLUES, 1);
    expect(m.sections.swim.grade).toBe('◎');
    expect(m.weather.ame.grade).toBe('？');
    expect(m.traits).toEqual([]);
  });

  it('信頼 2: 天気の印も出る（性格はまだ）', () => {
    const m = readMemo(CLUES, 2);
    expect(m.weather.ame.grade).toBe('◎');
    expect(m.traits).toEqual([]);
  });

  it('信頼 3: 性格まで出る', () => {
    const m = readMemo(CLUES, TRUST_MAX);
    expect(m.traits).toEqual([{ trait: 'kuishinbo', count: 2 }]);
  });
});
