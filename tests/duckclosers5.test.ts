/**
 * 版5の作戦の速さの差（D278。持ち主の「差し切りに関する挙動が極端というか、50m差を指し切るってなかなかなスピード差になる。もうちょっとリアリティなかんじに」）のテスト。
 * 直線の入り口（先頭が STRETCH を通ったとき）に、勝ったカモが何 m 後ろにいたかを数える。版4は 50〜70m 後ろからでも勝っていた。
 */
import { describe, expect, it } from 'vitest';
import { ALL_TACTICS, newCareer, nextField, raceOptions, simulateRace, RACE_LEN, STRETCH, type Career, type Stage } from '../src/core/duckrace.ts';

const STAGES: Stage[] = ['maiden', 'yosen', 'junkessho', 'kessho'];

/** その日の卵で、作戦を順に替えて走らせたときの、勝ったカモの直線の入り口での遅れ（m）。 */
function winnerDeficits(date: string, rules: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 240; i++) {
    const key = `cl-${i}`;
    const stage = STAGES[i % STAGES.length]!;
    const c: Career = {
      ...newCareer(date, key, 1),
      stage,
      races: stage === 'maiden' ? [] : [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }],
    };
    const opt = raceOptions(c, key)[0]!;
    const { field } = nextField(c, key, 'run', opt, 0, ALL_TACTICS[i % ALL_TACTICS.length]);
    const res = simulateRace(field, opt.seed, opt.course, opt.weather, true, opt.going ?? 'ryo', rules);
    const row = res.track[res.track.findIndex((p) => Math.max(...p) >= RACE_LEN * STRETCH)]!;
    out.push(Math.max(...row) - row[res.order[0]!]!);
  }
  return out;
}

describe('版5の作戦の速さの差（D278）', () => {
  it('版5は、直線の入り口で 35m より後ろから勝つことはない（9割は 20m 以内）', () => {
    const d = winnerDeficits('2026-11-25', 5).sort((a, b) => a - b);
    expect(Math.max(...d)).toBeLessThan(35);
    expect(d[Math.floor(d.length * 0.9)]!).toBeLessThan(20);
  });

  it('版4は前のまま（50m より後ろから勝つレースがある）', () => {
    expect(Math.max(...winnerDeficits('2026-11-24', 4))).toBeGreaterThan(50);
  });
});
