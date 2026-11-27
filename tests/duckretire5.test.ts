/**
 * 引退の決まりを、急に終わらないようにする（D299。版5の卵から）のテスト。持ち主の声（2026-11-23）:
 * 「2連続で4着以下→引退の仕組みで、急に引退するかんじにしないようにしたい。ただし重賞勝ちのカモは6着以下を取ると引退」
 * 「8戦目、10戦目、15戦目みたいな感じにしなくていい」（成長の型ごとの、衰えきる戦数での引退をやめる）。
 */
import { describe, expect, it } from 'vitest';
import { advance, newCareer, retireRisk, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';

/** その格・着順の1戦。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });

/** その日の卵を、races の戦績で stage のクラスにいるカモにする。 */
const at = (date: string, stage: Stage, races: RaceRecord[]): Career => ({ ...newCareer(date, 'ret5', 0), stage, races, peak: 2, earn: 0 });

/** 1戦ずつ走らせて、引退したかを見る。 */
const runAll = (c: Career, more: RaceRecord[]) => more.reduce((x, r) => advance(x, r), c);

const V5 = '2026-11-25';
/** 版4まで（版5は 11/24 から。D300）。 */
const V4 = '2026-11-23';
/** 重賞に上がるまでの戦績（未勝利 → L → 重賞。試しの戦にならないよう、上がるのは6戦目）。 */
const toStakes = [rec('maiden', 3), rec('maiden', 2), rec('maiden', 1), rec('yosen', 2), rec('yosen', 1), rec('junkessho', 2)];

describe('引退の決まり（D299・版5）', () => {
  it('重賞を勝っていないカモは、4着以下が3回続いたら引退（2回では引退しない）', () => {
    const c = at(V5, 'junkessho', toStakes);
    expect(runAll(c, [rec('junkessho', 5), rec('junkessho', 4)]).stage).toBe('junkessho');
    expect(runAll(c, [rec('junkessho', 5), rec('junkessho', 4), rec('junkessho', 7)]).stage).toBe('retired');
  });

  it('重賞を勝ったカモは、4着・5着が続いても走りつづけ、6着以下を1回とったら引退', () => {
    const c = at(V5, 'junkessho', [...toStakes, rec('junkessho', 1)]);
    expect(runAll(c, [rec('junkessho', 4), rec('junkessho', 5), rec('junkessho', 5), rec('junkessho', 4)]).stage).not.toBe('retired');
    expect(runAll(c, [rec('junkessho', 6)]).stage).toBe('retired');
    // 前の知らせは「重賞を勝ったカモは、6着以下なら、このレースで引退」（理由も出す。D334。持ち主の「重賞勝利後に6着以下は引退なんだね」）
    expect(retireRisk(c, 'junkessho')).toEqual({ kind: 'lose', from: 6, graded: true });
    // 重賞を勝っていないカモには、理由の印はつかない
    expect(retireRisk({ ...at(V5, 'junkessho', [...toStakes, rec('junkessho', 5), rec('junkessho', 4)]), outRun: 2 }, 'junkessho')).toEqual({
      kind: 'lose',
      from: 4,
    });
  });

  it('成長の型の戦数（8・11・15戦）では引退しない。L で2・3着を続けても、まだ走れる', () => {
    const c = at(V5, 'yosen', [rec('maiden', 3), rec('maiden', 1)]);
    const more = Array.from({ length: 14 }, (_, k) => rec('yosen', k % 2 ? 2 : 3));
    expect(runAll(c, more).stage).toBe('yosen');
  });

  it('1日に走れる数の上限（20戦）で引退する', () => {
    const c = at(V5, 'yosen', [rec('maiden', 3), rec('maiden', 1)]);
    const more = Array.from({ length: 18 }, (_, k) => rec('yosen', k % 2 ? 2 : 3));
    expect(runAll(c, more).stage).toBe('retired');
  });

  it('版4は前のまま（重賞は4着以下が2回続いたら引退）', () => {
    const c = at(V4, 'junkessho', toStakes);
    expect(runAll(c, [rec('junkessho', 5), rec('junkessho', 4)]).stage).toBe('retired');
  });
});
