/**
 * 版11の、重賞を勝ったカモの引退の決まり（D377）のテスト。持ち主の声（2026-12-09）:
 * 「晩成型なのに、重賞勝って次戦で6着で引退してしまった。引退基準は3戦連続6着以下にしたほうがいい」。
 * 版5〜10（D299）は、重賞を勝ったカモは6着以下を1回とったら引退した（勝っていないカモは4着以下が3回続いたら引退なので、勝ったカモのほうが早く引退した）。
 * 版11は、重賞を勝ったカモは6着以下が3回続いたら引退（4着・5着をはさめば数え直し）。
 */
import { describe, expect, it } from 'vitest';
import { advance, gradedOutNeed, gradedOutRun, newCareer, retireNote, retireRisk, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';

/** その格・着順の1戦。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });

/** その日の卵を、races の戦績で stage のクラスにいるカモにする。 */
const at = (date: string, stage: Stage, races: RaceRecord[]): Career => ({ ...newCareer(date, 'ret11', 0), stage, races, peak: 2, earn: 0 });

/** 1戦ずつ走らせる。 */
function runAll(c: Career, more: RaceRecord[]): Career {
  let x = c;
  for (const r of more) x = advance(x, r);
  return x;
}

const V11 = rulesFrom(11);
const V10 = rulesFrom(10);
/** 重賞を勝つまでの戦績（未勝利 → L → 重賞で1着。試しの戦にならないよう、重賞に上がるのは6戦目）。 */
const gradedWin = [rec('maiden', 3), rec('maiden', 2), rec('maiden', 1), rec('yosen', 2), rec('yosen', 1), rec('junkessho', 2), rec('junkessho', 1)];

describe('版11: 重賞を勝ったカモは、6着以下が3回続いたら引退（D377）', () => {
  it('重賞を勝った次のレースで6着でも、引退しない。6着以下が3回続いたら引退', () => {
    const c = at(V11, 'junkessho', gradedWin);
    expect(runAll(c, [rec('junkessho', 6)]).stage).toBe('junkessho');
    expect(runAll(c, [rec('junkessho', 6), rec('g2', 8)]).stage).toBe('junkessho');
    expect(runAll(c, [rec('junkessho', 6), rec('g2', 8), rec('junkessho', 7)]).stage).toBe('retired');
  });

  it('4着・5着をはさめば、6着以下の続きは数え直し', () => {
    const c = at(V11, 'junkessho', gradedWin);
    const more = [rec('junkessho', 6), rec('junkessho', 7), rec('junkessho', 5), rec('junkessho', 6), rec('junkessho', 6)];
    expect(runAll(c, more).stage).toBe('junkessho');
    expect(runAll(c, [...more, rec('junkessho', 6)]).stage).toBe('retired');
  });

  it('前の知らせは、6着以下が2回続いたあとの1戦だけ（「重賞を勝ったカモは、6着以下なら、このレースで引退」）', () => {
    const c = at(V11, 'junkessho', gradedWin);
    expect(retireRisk(c, 'junkessho')).toBeNull();
    expect(retireRisk(runAll(c, [rec('junkessho', 6)]), 'junkessho')).toBeNull();
    expect(retireRisk(runAll(c, [rec('junkessho', 6), rec('junkessho', 9)]), 'junkessho')).toEqual({ kind: 'lose', from: 6, graded: true });
  });

  it('画面に出す数: 引退までの回数は版11で3回・版10で1回。いま6着以下が続いている回数', () => {
    expect(gradedOutNeed(11)).toBe(3);
    expect(gradedOutNeed(10)).toBe(1);
    expect(gradedOutRun(runAll(at(V11, 'junkessho', gradedWin), [rec('junkessho', 6), rec('junkessho', 7)]).races)).toBe(2);
    expect(gradedOutRun(runAll(at(V11, 'junkessho', gradedWin), [rec('junkessho', 6), rec('junkessho', 4)]).races)).toBe(0);
  });

  it('引退の理由は「重賞を勝ったカモが6着以下を3回続けたので」', () => {
    const c = runAll(at(V11, 'junkessho', gradedWin), [rec('junkessho', 6), rec('junkessho', 7), rec('junkessho', 8)]);
    expect(retireNote(c)).toBe('重賞を勝ったカモが6着以下を3回続けたので、このレースで引退です');
  });

  it('6着以下が2回続いたまま1日の上限の20戦に届いたら、引退の理由は「20戦に届いた」', () => {
    const more = [...Array.from({ length: 11 }, (_, k) => rec('junkessho', k % 2 ? 4 : 5)), rec('junkessho', 6), rec('junkessho', 7)];
    const c = runAll(at(V11, 'junkessho', gradedWin), more);
    expect(c.races).toHaveLength(20);
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe('今日走れる20戦に届いたので、このレースで引退です');
  });

  it('版10は前のまま（6着以下を1回とったら引退）', () => {
    const c = runAll(at(V10, 'junkessho', gradedWin), [rec('junkessho', 6)]);
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe('重賞を勝ったカモが6着以下だったので、このレースで引退です');
  });
});
