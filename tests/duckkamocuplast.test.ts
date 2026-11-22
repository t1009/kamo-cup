/**
 * 衰えきる最後の1戦で G1 を勝ったら、引退の前に KAMO CUP の1戦だけ走れる（D265）のテスト。
 * 持ち主の声（2026-11-22）:「引退レースでG1勝ったらKAMOCUPに出させてあげたいね」。
 * 2026-11-23 の卵から（前の日の卵は、走った記録を同じに再現するため前のまま）。
 */
import { describe, expect, it } from 'vitest';
import {
  GROWTH,
  LAST_G1_CUP_FROM,
  advance,
  growthOf,
  hasKamoCupTicket,
  newCareer,
  raceOptions,
  type Career,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1], ...extra });

/** G1 クラスで、衰えきる1戦前まで走ったカモ（G1 はまだ勝っていない）。 */
function lastRaceAhead(date: string, key: string): Career {
  const c: Career = { ...newCareer(date, key), name: 'テスト' };
  const life = GROWTH[growthOf(c)].life;
  const races = [rec('maiden', 1), rec('junkessho', 1), ...Array.from({ length: life - 3 }, () => rec('kessho', 3))];
  return { ...c, stage: 'kessho', peak: 3, races };
}

describe('最後の1戦で G1 を勝ったら KAMO CUP（D265）', () => {
  it('2026-11-23 の卵から', () => {
    expect(LAST_G1_CUP_FROM).toBe('2026-11-23');
  });

  it('衰えきる1戦で G1 を勝つと、引退せずに KAMO CUP の出走権。次は KAMO CUP だけ', () => {
    const c = advance(lastRaceAhead('2026-11-23', 'last1'), rec('kessho', 1, { title: 2 }));
    expect(c.stage).not.toBe('retired');
    expect(hasKamoCupTicket(c)).toBe(true);
    const opts = raceOptions(c, 'last1');
    expect(opts).toHaveLength(1);
    expect(opts[0]!.cup).toBe(0);
    // KAMO CUP を走ったら引退（優勝の引退）
    const after = advance(c, rec('kessho', 4, { cup: 0 }));
    expect(after.stage).toBe('retired');
    expect(after.endReason).toBe('kanso');
  });

  it('最後の1戦で G1 を勝てなければ、これまでどおり引退', () => {
    expect(advance(lastRaceAhead('2026-11-23', 'last2'), rec('kessho', 2, { title: 2 })).stage).toBe('retired');
  });

  it('前の日の卵は前のまま（最後の1戦で G1 を勝っても引退）', () => {
    expect(advance(lastRaceAhead('2026-11-22', 'last3'), rec('kessho', 1, { title: 2 })).stage).toBe('retired');
  });
});
