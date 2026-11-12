/**
 * KAMO CUP の英語の辞書のテスト（R7）。画面のコードの tr('…') の文が、すべて辞書にあるか。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { EN } from '../src/web/duck/strings-en.ts';
import { QUIRK_LABEL, QUIRK_NAME, SECTION_LABEL, STAGE_LABEL, TACTIC_LABEL, TACTIC_NOTE, TRAINING_LABEL, WEATHER_LABEL, FOOD_LABEL, MOTIVATION_LABEL, COURSES, rarityTitle } from '../src/core/duckrace.ts';

describe('英語の辞書', () => {
  it('画面の文（tr の中の日本語）が、すべて辞書にある', () => {
    const src = readFileSync(new URL('../src/web/duck/main.ts', import.meta.url), 'utf8');
    const keys = [...src.matchAll(/tr\('((?:[^'\\]|\\.)*)'\)/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
    const missing = [...new Set(keys)].filter((k) => !(k in EN));
    expect(missing).toEqual([]);
  });

  it('決まった名前（区間・天気・調教・エサ・段・作戦・性格・やる気・コース・称号）が、すべて辞書にある', () => {
    const names = [
      ...Object.values(SECTION_LABEL), ...Object.values(WEATHER_LABEL), ...Object.values(TRAINING_LABEL), ...Object.values(FOOD_LABEL),
      ...Object.values(STAGE_LABEL), ...Object.values(TACTIC_LABEL), ...Object.values(TACTIC_NOTE), ...Object.values(QUIRK_NAME), ...Object.values(QUIRK_LABEL),
      ...Object.values(MOTIVATION_LABEL), ...COURSES.flatMap((c) => [c.name, c.note]), ...[0.5, 3, 10, 30, 80].map(rarityTitle),
    ];
    expect(names.filter((k) => !(k in EN))).toEqual([]);
  });

  it('英語の文に日本語が残っていない', () => {
    const jp = Object.entries(EN).filter(([, v]) => /[ぁ-んァ-ン一-龥]/.test(v));
    expect(jp).toEqual([]);
  });
});
