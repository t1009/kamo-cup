/**
 * コースの状態（D161）のテスト: 前の晩の天気から決まる・全員おなじ・ぬかるんだ陸は遅く、重いカモほど沈む。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, goingOf, newCareer, nightWeather, raceOptions, simulateRace, type Entrant } from '../src/core/duckrace.ts';
import { cupOption } from '../src/core/duckcup.ts';
import { DEFAULT_PREP, versusEntrant } from '../src/core/duckversus.ts';

/** 2026-01-01 から k 日目の日付。 */
const day = (k: number) => new Date(Date.parse('2026-01-01T00:00:00Z') + k * 86400e3).toISOString().slice(0, 10);

describe('コースの状態（D161）', () => {
  it('前の晩の KAMO CUP の天気で決まる（晴れなら良、雨なら重かやや重）', () => {
    for (let k = 1; k < 120; k++) {
      expect(nightWeather(day(k))).toBe(cupOption(day(k)).weather);
      const g = goingOf(day(k));
      const prev = nightWeather(day(k - 1));
      if (prev === 'hare') expect(g).toBe('ryo');
      if (prev === 'ame') expect(g).not.toBe('ryo');
    }
  });

  it('その日のレースは、だれのどのレースも同じ状態', () => {
    const d = day(40);
    const a = raceOptions({ ...newCareer(d, 'a'), name: 'ガー子' }, 'a');
    const b = raceOptions({ ...newCareer(d, 'b'), name: 'ポチャ丸' }, 'b');
    expect(new Set([...a, ...b].map((o) => o.going))).toEqual(new Set([goingOf(d)]));
  });

  it('重のコースでは、陸から始まるレースが遅くなり、重いカモほど遅れる', () => {
    const c = { ...newCareer('2026-11-13', 'g1'), name: 'ガー子' };
    const e = versusEntrant(c, 'g1', DEFAULT_PREP, 'たぬき');
    const course = COURSES.find((x) => x.id === 'saka')!;
    const one = (weight: number, going: 'ryo' | 'omo') =>
      simulateRace([{ ...e, lane: 1, ability: { ...e.ability, weight } } as Entrant], 9, course, 'hare', false, going).finish[0]!;
    expect(one(0, 'omo')).toBeGreaterThan(one(0, 'ryo'));
    expect(one(2, 'omo') - one(2, 'ryo')).toBeGreaterThan(one(-2, 'omo') - one(-2, 'ryo'));
    const ev = simulateRace([{ ...e, lane: 1 }], 9, course, 'hare', false, 'omo').events.find((x) => x.text.startsWith('コースは'));
    expect(ev?.text).toBe('コースは重。陸がぬかるみ、水は増水している');
  });
});
