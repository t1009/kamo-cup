/**
 * 毎時の予想レース（D217）の core のテスト。持ち主の「pt の予想は21時の回だけ。どうにかなりませんか」から。
 * 毎時0分に10羽のレース。出走表・コース・天気は、日付と時（と候補のカモ）だけで決まる。21時は KAMO CUP なので毎時のレースはない。
 */
import { describe, expect, it } from 'vitest';
import { HOURLY_HUMAN_MAX, HOURLY_SIZE, HOURLY_SKIP_HOUR, hourlyField, hourlyKey, hourlyOption, isHourlySlot } from '../src/core/duckcup.ts';
import { STARS } from '../src/core/duckstars.ts';
import { makeAbility, OPPONENT_LEVEL, rng, type Entrant } from '../src/core/duckrace.ts';
import { FINAL_CLOSE_HOUR_JST } from '../src/server/kamo.ts';

/** 候補のゴースト（人のカモ）を n 羽作る（持ち主はみな別の人）。 */
function ghosts(n: number): Entrant[] {
  const r = rng(7);
  return Array.from({ length: n }, (_, i) => ({
    name: `ゴースト${i}`,
    lane: 0,
    ability: makeAbility(r, OPPONENT_LEVEL.kessho),
    cond: 0,
    look: 1000 + i,
    tactic: 'jizai' as const,
    owner: `持ち主${i}`,
  }));
}

describe('毎時の予想レースの時刻', () => {
  it('21時（夜の KAMO CUP）だけは毎時のレースがない。ほかの0〜23時はある', () => {
    expect(HOURLY_SKIP_HOUR).toBe(FINAL_CLOSE_HOUR_JST);
    expect(isHourlySlot(21)).toBe(false);
    const slots = Array.from({ length: 24 }, (_, h) => h).filter((h) => isHourlySlot(h));
    expect(slots).toHaveLength(23);
    expect(isHourlySlot(0)).toBe(true);
    expect(isHourlySlot(23)).toBe(true);
  });

  it('レースの番号は「h:日付:時（2けた）」', () => {
    expect(hourlyKey('2026-11-23', 9)).toBe('h:2026-11-23:09');
    expect(hourlyKey('2026-11-23', 14)).toBe('h:2026-11-23:14');
  });
});

describe('毎時の予想レースの出走表', () => {
  it('同じ日付・同じ時・同じ候補なら、出走表もコースも天気も同じ', () => {
    const pool = ghosts(20);
    expect(hourlyField('2026-11-23', 14, pool)).toEqual(hourlyField('2026-11-23', 14, pool));
    expect(hourlyOption('2026-11-23', 14)).toEqual(hourlyOption('2026-11-23', 14));
  });

  it('時が変わると、出走表の顔ぶれか並びが変わる（毎時ちがうレース）', () => {
    const pool = ghosts(20);
    const names = (h: number) => hourlyField('2026-11-23', h, pool).map((e) => e.name);
    const all = new Set([0, 1, 2, 3, 4, 5].map((h) => names(h).join(',')));
    expect(all.size).toBeGreaterThan(1);
  });

  it('10羽立て。人のカモは7羽まで（同じ持ち主は1羽）、残りは名物のカモ。枠は1〜10', () => {
    const pool = [...ghosts(20), { ...ghosts(1)[0]!, name: '同じ人の2羽目' }];
    const f = hourlyField('2026-11-23', 10, pool);
    expect(f).toHaveLength(HOURLY_SIZE);
    expect(f.map((e) => e.lane).toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const humans = f.filter((e) => e.owner);
    expect(humans).toHaveLength(HOURLY_HUMAN_MAX);
    expect(new Set(humans.map((e) => e.owner)).size).toBe(humans.length);
    expect(f.filter((e) => STARS.some((s) => s.name === e.name))).toHaveLength(HOURLY_SIZE - HOURLY_HUMAN_MAX);
    // 人のカモの見た目は、持ち主のかぶりもののまま（着せ替えをレースにも。D217）
    for (const h of humans) expect(h.look).toBeGreaterThanOrEqual(1000);
  });

  it('人のカモがいない時間も、名物のカモと CPU で10羽そろう', () => {
    const f = hourlyField('2026-11-23', 3, []);
    expect(f).toHaveLength(HOURLY_SIZE);
    expect(f.filter((e) => STARS.some((s) => s.name === e.name))).toHaveLength(STARS.length);
    expect(new Set(f.map((e) => e.name)).size).toBe(HOURLY_SIZE);
  });
});

describe('版3（2026-11-23）からは21時にも毎時の予想レース（D227）', () => {
  it('21時の回がなくなったので、0〜23時のすべてに毎時の予想レース。版2の日は前のまま21時はない', () => {
    expect(isHourlySlot(21, '2026-11-23')).toBe(true);
    expect(isHourlySlot(21, '2026-11-21')).toBe(false);
    expect(isHourlySlot(20, '2026-11-21')).toBe(true);
    expect(isHourlySlot(24, '2026-11-23')).toBe(false);
  });
});
