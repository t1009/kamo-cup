/**
 * コースは全部直線（D194。持ち主の「コース図のドットが小さくて分かりにくい。これなら全直線のほうがいい」）。
 * コースの違いは、陸・水・空の長さと順番だけ。カーブの計算・実況・コース図はない。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, newCareer, nextField, simulateRace } from '../src/core/duckrace.ts';

describe('コースは全部直線（D194）', () => {
  it('どのコースにもカーブがない（カーブの欄そのものを持たない）', () => {
    for (const c of COURSES) expect('curves' in c).toBe(false);
  });

  it('レースの実況に「カーブ」が出てこない（いろいろな日のレース）', () => {
    for (let d = 1; d <= 20; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      const { field, option } = nextField(newCareer(date, 'straight'), 'straight', 'rest');
      const res = simulateRace(field, d * 7919, option.course, option.weather, true);
      for (const ev of res.events) expect(ev.text).not.toContain('カーブ');
    }
  });

  it('コースの説明に、カーブの数を書かない', () => {
    for (const c of COURSES) expect(c.note).not.toContain('カーブ');
  });
});
