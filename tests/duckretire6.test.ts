/**
 * 4着以下が続いたら引退（D299）を、格上挑戦のレースでも数える（D311。版6の卵から）のテスト。
 * 持ち主の声（2026-11-24）:「連続4着以下でも強制引退にならなかったんですよね。それって不具合なんじゃないですか？」。
 * 本番のモチ号（11/24）は、L で 6着・4着・（格上の G3）8着・6着・5着と4着以下が5回続いたのに、格上の G3 で数え直しになり、16戦目まで走った。
 */
import { describe, expect, it } from 'vitest';
import { advance, newCareer, outStreakOf, retireNote, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';

/** その着順の1戦の記録（格は stage）。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [] });

/** モチ号と同じ流れで、未勝利戦を3戦目で勝って L に上がったカモ。 */
function toYosen(date: string): Career {
  let c = newCareer(date, 'retire6', 0);
  for (const p of [3, 6, 1]) c = advance(c, rec('maiden', p));
  expect(c.stage).toBe('yosen');
  return c;
}

describe('4着以下の続き（D311）', () => {
  it('版6は、L から格上の G3 に出て4着以下でも、続きに数える（6着・4着・格上 8着で引退）', () => {
    let c = toYosen('2026-11-25');
    c = advance(c, rec('yosen', 6));
    c = advance(c, rec('yosen', 4));
    expect(c.stage).toBe('yosen');
    expect(outStreakOf(c)).toBe(2);
    c = advance(c, rec('junkessho', 8));
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toContain('4着以下が続いた');
  });

  it('版6は、格上の G3 で3着までなら、続きが切れる', () => {
    let c = toYosen('2026-11-25');
    c = advance(c, rec('yosen', 6));
    c = advance(c, rec('yosen', 4));
    c = advance(c, rec('junkessho', 3));
    expect(outStreakOf(c)).toBe(0);
    c = advance(c, rec('yosen', 5));
    c = advance(c, rec('yosen', 5));
    expect(c.stage).toBe('yosen');
  });

  it('版6は、クラスが上がったら数え直す（L で4着以下2回 → 勝って重賞 → 重賞で4着以下2回はまだ走れる）', () => {
    let c = toYosen('2026-11-25');
    c = advance(c, rec('yosen', 6));
    c = advance(c, rec('yosen', 4));
    c = advance(c, rec('yosen', 1));
    expect(c.stage).toBe('junkessho');
    c = advance(c, rec('junkessho', 7));
    c = advance(c, rec('g2', 9));
    expect(c.stage).toBe('junkessho');
    expect(outStreakOf(c)).toBe(2);
  });

  it('重賞を勝ったカモが6着以下で引退したら、その理由を出す（「衰えた」と出さない）', () => {
    let c = toYosen('2026-11-25');
    c = advance(c, rec('yosen', 1));
    c = advance(c, rec('junkessho', 1));
    c = advance(c, rec('junkessho', 7));
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toContain('重賞を勝ったカモが6着以下');
  });

  it('版5（11/24 の卵）は前のまま（格上の G3 で数え直し。走ったカモを同じに再現する）', () => {
    let c = toYosen('2026-11-24');
    c = advance(c, rec('yosen', 6));
    c = advance(c, rec('yosen', 4));
    c = advance(c, rec('junkessho', 8));
    expect(c.stage).toBe('yosen');
  });
});
