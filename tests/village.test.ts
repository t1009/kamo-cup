import { describe, expect, it } from 'vitest';
import villageJson from '../content/village.json';
import { SPRITES } from '../src/generated/art.ts';
import { clampProbs, MAX_PROB, MIN_PROB, optionProbs, planDay, validateVillage, type VillageData } from '../src/core/village.ts';
import { addDays, closeAtFor, currentCloseDate, formatRemain, jstDate, jstWeekday, seasonOf } from '../src/core/time.ts';
import { makeCommit, newSeed, verifyCommit } from '../src/core/commit.ts';

const data = villageJson as unknown as VillageData;
const input = (seed: string, over: Partial<Parameters<typeof planDay>[1]> = {}) => ({
  odaiId: 1,
  date: '2026-11-10',
  weekday: 2,
  seed,
  prev: {},
  recentResidents: [],
  ...over,
});

describe('村のデータ', () => {
  it('content/village.json に誤りがない', () => {
    expect(validateVillage(data, Object.keys(SPRITES))).toEqual([]);
  });

  it('どのひな形・どの条件でも確率は上限65%・下限7%に収まる', () => {
    for (const t of data.templates) {
      for (const weather of ['sunny', 'cloudy', 'rain'] as const) {
        for (let weekday = 0; weekday < 7; weekday++) {
          for (const mood of data.moods.keys) {
            for (const prev of [undefined, 0, 1, 2]) {
              const p = optionProbs(t, { weather, weekday, mood, prev });
              expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
              for (const x of p) {
                expect(x).toBeLessThanOrEqual(MAX_PROB + 1e-9);
                expect(x).toBeGreaterThanOrEqual(MIN_PROB - 1e-9);
              }
            }
          }
        }
      }
    }
  });

  it('上限の処理: 0.9 は 0.65 に抑えられる', () => {
    const p = clampProbs([0.9, 0.08, 0.02]);
    expect(p[0]).toBeCloseTo(0.65);
    expect(p[2]).toBeGreaterThanOrEqual(MIN_PROB - 1e-9);
  });

  it('クセが効く: 雨の日のモチ子はメロンパンを焦がしやすい', () => {
    const t = data.templates.find((x) => x.id === 'mochiko-koge')!;
    const sunny = optionProbs(t, { weather: 'sunny', weekday: 2, mood: 'futsuu' });
    const rain = optionProbs(t, { weather: 'rain', weekday: 2, mood: 'futsuu' });
    expect(rain[1]!).toBeGreaterThan(sunny[1]!);
    expect(rain[2]!).toBeLessThan(sunny[2]!);
  });
});

describe('1日の計画', () => {
  it('同じ種なら同じ結果になる', () => {
    const a = planDay(data, input('abc'));
    const b = planDay(data, input('abc'));
    expect(b).toEqual(a);
  });

  it('種が違えば、いろいろなお題と結果が出る', () => {
    const templates = new Set<string>();
    const outcomes = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const p = planDay(data, input(`s${i}`));
      templates.add(p.template.id);
      outcomes.add(p.outcome);
      expect(p.probs.length).toBe(p.template.options.length);
      expect(p.npcPicks.length).toBe(2);
      expect(p.npcPicks.every((n) => n.resident !== p.template.resident)).toBe(true);
      expect(p.diary.length).toBeGreaterThanOrEqual(data.templates.length);
    }
    expect(templates.size).toBe(data.templates.length);
    expect(outcomes.size).toBe(3);
  });

  it('直近2日の主役は選ばれない', () => {
    for (let i = 0; i < 100; i++) {
      const p = planDay(data, input(`r${i}`, { recentResidents: ['mochiko', 'hatopon'] }));
      expect(['mochiko', 'hatopon']).not.toContain(p.template.resident);
    }
  });

  it('結果の出方が確率に従う（1万日で誤差が小さい）', () => {
    const t = data.templates[0]!;
    let hits = 0;
    let expected = 0;
    for (let i = 0; i < 10000; i++) {
      const p = planDay(data, input(`f${i}`, { recentResidents: [] }));
      expected += p.probs[0]!;
      if (p.outcome === 0) hits += 1;
      void t;
    }
    expect(Math.abs(hits - expected) / 10000).toBeLessThan(0.02);
  });
});

describe('時刻', () => {
  it('21時より前はその日、21時以降は翌日が締切日', () => {
    expect(currentCloseDate(Date.parse('2026-11-10T20:59:59+09:00'))).toBe('2026-11-10');
    expect(currentCloseDate(Date.parse('2026-11-10T21:00:00+09:00'))).toBe('2026-11-11');
    expect(new Date(closeAtFor('2026-11-10')).toISOString()).toBe('2026-11-10T12:00:00.000Z');
  });

  it('日付と曜日と季節', () => {
    expect(jstDate(Date.parse('2026-11-10T23:30:00+09:00'))).toBe('2026-11-10');
    expect(jstWeekday('2026-11-10')).toBe(2);
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(seasonOf('2026-11-02')).toBe(1);
    expect(seasonOf('2026-11-29')).toBe(1);
    expect(seasonOf('2026-11-30')).toBe(2);
    expect(formatRemain(3 * 3600e3 + 12 * 60e3 + 45e3)).toBe('3:12:45');
  });
});

describe('コミット・リビール', () => {
  it('同じ種・番号・結果なら一致し、違えば一致しない', async () => {
    const seed = newSeed();
    expect(seed).toMatch(/^[0-9a-f]{64}$/);
    const h = await makeCommit(seed, 128, 1);
    expect(await verifyCommit(h, seed, 128, 1)).toBe(true);
    expect(await verifyCommit(h, seed, 128, 2)).toBe(false);
    expect(await verifyCommit(h, seed, 127, 1)).toBe(false);
  });
});
