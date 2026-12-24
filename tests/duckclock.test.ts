/**
 * レースの時計（D389）のテスト。持ち主の「秒数が早すぎる」「時速換算したらカモの走るスピードじゃない」。
 * 300m を9秒ほど（時速120km）と出していたので、画面に出す秒数だけを、カモらしい速さ（時速20kmほど）に合わせる。着順とレースの計算は変えない。
 */
import { describe, expect, it } from 'vitest';
import { clockSec, clockText } from '../src/core/duckclock.ts';
import { courseLength, newCareer, nextField, raceOptions, rulesFor, simulateRace, type Career } from '../src/core/duckrace.ts';
import { LEARN, WAZA_NOTE } from '../src/core/duckwaza.ts';

/** m/秒 を km/時 にする倍率。 */
const KMH = 3.6;
const DAY = '2026-12-28';
/** 文に出てくる「〇秒」（「秒」の前の数字を、桁の頭から読む）。 */
const secIn = (note: string): number =>
  Number(
    note
      .slice(0, note.indexOf('秒'))
      .split(/[^\d.]/)
      .at(-1),
  );

describe('レースの時計（D389）', () => {
  it('表のタイムを時速にすると、どのレースも、カモの速さ（12〜26km）に入る', () => {
    for (let k = 0; k < 60; k++) {
      const key = `clock-${String(k)}`;
      const stage = (['maiden', 'yosen', 'kessho'] as const)[k % 3]!;
      const c: Career = { ...newCareer(DAY, key), stage, races: [{ stage: 'kessho', place: 1, training: 'rest', splits: [1, 1, 1] }] };
      for (const o of raceOptions(c, key)) {
        const { field } = nextField(c, key, 'rest', o);
        const result = simulateRace(field, o.seed, o.course, o.weather, false, o.going ?? 'ryo', rulesFor(DAY));
        const first = result.table[result.order[0]!]!.reduce((a, b) => a + b, 0);
        const speed = (courseLength(o.course) / first) * KMH;
        expect(speed).toBeGreaterThan(12);
        expect(speed).toBeLessThan(26);
      }
    }
  });

  it('1分からは「1:31.2」の形で書く。四捨五入で60秒になるときも分にくり上げる', () => {
    expect(clockText(54.6)).toBe('54.6');
    expect(clockText(9)).toBe('9.0');
    expect(clockText(91.2)).toBe('1:31.2');
    expect(clockText(65.04)).toBe('1:05.0');
    expect(clockText(59.96)).toBe('1:00.0');
    expect(clockText(119.98)).toBe('2:00.0');
  });

  it('わざの覚え方に書く着差の秒数は、画面の時計の秒数と同じ', () => {
    expect(secIn(WAZA_NOTE.serikachi)).toBe(clockSec(LEARN.duelMargin));
    for (const w of ['hitoritabi', 'kawasemi', 'densetsu'] as const) expect(secIn(WAZA_NOTE[w])).toBe(clockSec(LEARN.bigWin));
    expect(secIn(WAZA_NOTE.inazuma)).toBe(clockSec(LEARN.hugeWin));
  });
});
