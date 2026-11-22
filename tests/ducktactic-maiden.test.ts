/**
 * 未勝利戦の作戦（D202）のテスト。持ち主の「戦略が出せない」→「未勝利戦でも作戦を選びたい」。
 * 決まりの版2（2026-11-23 の卵）から: 未勝利戦の相手にも作戦があり、自分は2戦目から作戦を選べる。
 */
import { describe, expect, it } from 'vitest';
import { canPickTactic, newCareer, nextField, type Career } from '../src/core/duckrace.ts';
import { playTurn, prepareTurn } from '../src/core/duckturn.ts';

/** 1戦走ったあとのカモ（未勝利戦のまま）。 */
function afterOne(date: string, key: string): Career {
  let c = newCareer(date, key);
  for (let k = 0; k < 6 && (c.races.length === 0 || c.stage !== 'maiden'); k++) {
    c = newCareer(date, `${key}${k}`);
    c = playTurn(c, `${key}${k}`, { option: 0, training: 'run', food: 'pan' }).career;
  }
  return c;
}

describe('未勝利戦の作戦', () => {
  it('作戦を選べるのは、L から（版1）／版2の未勝利戦は2戦目から', () => {
    expect(canPickTactic(newCareer('2026-11-15', 'a'))).toBe(false);
    expect(canPickTactic(newCareer('2026-11-23', 'a'))).toBe(false);
    const two = afterOne('2026-11-23', 'b');
    expect(two.stage).toBe('maiden');
    expect(canPickTactic(two)).toBe(true);
    expect(canPickTactic(afterOne('2026-11-15', 'b'))).toBe(false);
    expect(canPickTactic({ ...newCareer('2026-11-15', 'c'), stage: 'yosen' })).toBe(true);
  });

  it('版2の未勝利戦は、相手にも作戦がある（版1は全員自在）', () => {
    const tacs = (date: string) =>
      Array.from({ length: 20 }, (_, k) =>
        nextField(newCareer(date, `f${k}`), `f${k}`, 'run')
          .field.filter((e) => !e.isPlayer)
          .map((e) => e.tactic ?? 'jizai'),
      ).flat();
    expect(new Set(tacs('2026-11-15'))).toEqual(new Set(['jizai']));
    expect(new Set(tacs('2026-11-21')).size).toBe(3);
    // 版3（D234）は6つ
    expect(new Set(tacs('2026-11-23')).size).toBe(6);
  });

  it('版2の未勝利戦の2戦目は、選んだ作戦で走る（版1は自在のまま）', () => {
    const v2 = afterOne('2026-11-23', 'p');
    const me2 = prepareTurn(v2, 'p', { option: 0, training: 'run', food: 'pan', tactic: 'senko' }).field.find((e) => e.isPlayer)!;
    expect(me2.tactic).toBe('senko');
    const v1 = afterOne('2026-11-15', 'p');
    const me1 = prepareTurn(v1, 'p', { option: 0, training: 'run', food: 'pan', tactic: 'senko' }).field.find((e) => e.isPlayer)!;
    expect(me1.tactic ?? 'jizai').toBe('jizai');
  });
});
