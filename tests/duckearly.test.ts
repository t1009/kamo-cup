/**
 * 早く勝ったら重賞へ・勝てなければ L へ降格（D224）のテスト。持ち主の声（2026-11-21）:
 * 「1-2戦目で勝つと重賞クラスに上がれるように。競馬の2歳、3歳戦みたいな印象」「3,4,5戦目で勝てなかったら6戦目からはLに降格」。
 * 決まりの版3（2026-11-23 の卵）から。版2の日は前のまま（未勝利を勝てば L）。
 */
import { describe, expect, it } from 'vitest';
import {
  EARLY_STAKES_RACES,
  STAKES_TRIAL_LAST,
  advance,
  newCareer,
  nextIsStakesTrial,
  type Career,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';

const V3 = '2026-11-23';
const V2 = '2026-11-22';

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });

/** 着順を順に走らせる。 */
function run(c: Career, list: readonly RaceRecord[]): Career {
  return list.reduce((a, r) => advance(a, r), c);
}

describe('早く勝ったら重賞へ（D224）', () => {
  it('1戦目か2戦目で未勝利戦を勝つと、L をとばして重賞（G3 のクラス）へ', () => {
    expect(EARLY_STAKES_RACES).toBe(2);
    expect(run(newCareer(V3, 'e1'), [rec('maiden', 1)]).stage).toBe('junkessho');
    expect(run(newCareer(V3, 'e2'), [rec('maiden', 3), rec('maiden', 1)]).stage).toBe('junkessho');
  });

  it('3戦目からの勝ち上がりは、前のとおり L へ', () => {
    expect(run(newCareer(V3, 'e3'), [rec('maiden', 3), rec('maiden', 2), rec('maiden', 1)]).stage).toBe('yosen');
  });

  it('版2の日は、1戦目で勝っても L へ（前のまま）', () => {
    expect(run(newCareer(V2, 'e4'), [rec('maiden', 1)]).stage).toBe('yosen');
  });
});

describe('3〜5戦目に重賞で勝てなければ、6戦目から L へ（D224）', () => {
  it('3・4・5戦目に勝てなければ、5戦目のあとに L へ下がる。4着以下が続いても、それまでは引退しない', () => {
    expect(STAKES_TRIAL_LAST).toBe(5);
    let c = run(newCareer(V3, 'd1'), [rec('maiden', 1), rec('junkessho', 5), rec('junkessho', 6)]);
    expect(c.stage).toBe('junkessho');
    c = run(c, [rec('junkessho', 4)]);
    expect(c.stage).toBe('junkessho');
    c = advance(c, rec('junkessho', 5));
    expect(c.races).toHaveLength(5);
    expect(c.stage).toBe('yosen');
    expect(c.endReason).toBeNull();
    // 下がったら、重賞の収得賞金は0から（また上がったときに、すぐ G1 にならない）
    expect(c.earn ?? 0).toBe(0);
    // L で勝てば、また重賞へ
    expect(advance(c, rec('yosen', 1)).stage).toBe('junkessho');
  });

  it('3〜5戦目に重賞を1つ勝てば、下がらない', () => {
    const c = run(newCareer(V3, 'd2'), [rec('maiden', 1), rec('junkessho', 5), rec('junkessho', 1), rec('junkessho', 4), rec('junkessho', 3)]);
    expect(c.stage).not.toBe('yosen');
    expect(c.stage).not.toBe('retired');
  });

  it('2戦目で上がったカモも、3〜5戦目で見る（5戦目のあとに下がる）', () => {
    const c = run(newCareer(V3, 'd3'), [rec('maiden', 2), rec('maiden', 1), rec('junkessho', 3), rec('junkessho', 2), rec('junkessho', 3)]);
    expect(c.stage).toBe('yosen');
  });

  it('3戦目から勝ち上がって L に上がったカモは、下がらない（前のまま）', () => {
    const c = run(newCareer(V3, 'd4'), [rec('maiden', 2), rec('maiden', 2), rec('maiden', 1), rec('yosen', 3), rec('yosen', 3)]);
    expect(c.stage).toBe('yosen');
    expect(advance(c, rec('yosen', 1)).stage).toBe('junkessho');
  });
});

describe('画面の知らせ: 次が試しの戦か（D224）', () => {
  it('早く重賞に上がったカモの、3〜5戦目の前だけ true（重賞を勝ったら false）', () => {
    const up = run(newCareer(V3, 'n1'), [rec('maiden', 1)]);
    expect(nextIsStakesTrial(up)).toBe(true);
    const r4 = run(up, [rec('junkessho', 4), rec('junkessho', 4)]);
    expect(nextIsStakesTrial(r4)).toBe(true);
    expect(nextIsStakesTrial(run(up, [rec('junkessho', 1)]))).toBe(false);
    // 4戦走ったあと（次は5戦目）はまだ試し。5戦走って L に下がったら、もう出さない
    expect(nextIsStakesTrial(run(r4, [rec('junkessho', 4)]))).toBe(true);
    expect(nextIsStakesTrial(run(r4, [rec('junkessho', 4), rec('junkessho', 4)]))).toBe(false);
    expect(nextIsStakesTrial(run(newCareer(V3, 'n2'), [rec('maiden', 2), rec('maiden', 2), rec('maiden', 1)]))).toBe(false);
    expect(nextIsStakesTrial(run(newCareer(V2, 'n3'), [rec('maiden', 1)]))).toBe(false);
  });
});

describe('上がってすぐ（2戦目）に重賞を勝ったカモ（D224）', () => {
  it('2戦目で重賞を勝てば、3〜5戦目に勝てなくても下がらない', () => {
    const c = run(newCareer(V3, 'w2'), [rec('maiden', 1), rec('junkessho', 1), rec('junkessho', 5), rec('junkessho', 5), rec('junkessho', 5)]);
    expect(c.stage).not.toBe('yosen');
  });
});
