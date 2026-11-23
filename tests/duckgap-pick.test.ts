/**
 * 予想レース・KAMO CUP の開きも縮める（D289）のテスト。持ち主の「予想レースの開きも直してください」。
 * 予想レース（毎時・SG）と KAMO CUP・夜のレースは決まりの版1で走り、版5（D287）の開きの直しが入っていなかった。
 * 過去のレースを同じに再現するため、2026-11-24 0時（日本時間）からのレースだけ縮める。サーバーと画面で同じ決まり（raceGapAt）を使う。
 */
import { describe, expect, it } from 'vitest';
import { ALL_COURSES, RACE_LEN, dailyFinal, raceGapAt, simulateRace } from '../src/core/duckrace.ts';

/** 走っている途中の、先頭から最後方までの開きのいちばん大きいところ（m）。 */
function spread(gap: number, k: number): number {
  const { field, option } = dailyFinal(`2026-11-${String(10 + (k % 15)).padStart(2, '0')}`);
  const res = simulateRace(field, option.seed + k, ALL_COURSES[k % ALL_COURSES.length]!, option.weather, true, 'ryo', 1, gap);
  let most = 0;
  for (const row of res.track) {
    if (Math.max(...row) >= RACE_LEN) break;
    most = Math.max(most, Math.max(...row) - Math.min(...row));
  }
  return most;
}

describe('予想レース・KAMO CUP の開き（D289）', () => {
  it('2026-11-24 0時からのレースは縮める（それより前は前のまま）', () => {
    expect(raceGapAt(Date.parse('2026-11-23T23:00:00+09:00'))).toBe(1);
    expect(raceGapAt(Date.parse('2026-11-24T00:00:00+09:00'))).toBeLessThan(1);
  });

  it('縮める倍率を渡すと、版1のレースでも先頭から最後方の開きが小さくなる。渡さなければ前のまま', () => {
    const gap = raceGapAt(Date.parse('2026-11-24T12:00:00+09:00'));
    const before = Array.from({ length: 40 }, (_, k) => spread(1, k)).sort((a, b) => a - b);
    const after = Array.from({ length: 40 }, (_, k) => spread(gap, k)).sort((a, b) => a - b);
    expect(after[20]!).toBeLessThan(before[20]! * 0.6);
    const { field, option } = dailyFinal('2026-11-20');
    expect(simulateRace(field, option.seed, option.course, option.weather).order).toEqual(
      simulateRace(field, option.seed, option.course, option.weather, false, 'ryo', 1, 1).order,
    );
  });
});
