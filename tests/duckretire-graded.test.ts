/**
 * 重賞を勝ったカモの引退の決まり（D379）のテスト。持ち主の声（2026-12-16）:
 * 「重賞勝って6着以下即引退って微妙かなと思う。2連続6着以下で引退、3連続4着以下での引退がいい」。
 * 12/16 までの卵（D299）は、重賞を勝ったカモは6着以下を1回とったら引退した（4着以下が続いても引退しない）。
 * 12/17 の卵からは、重賞を勝ったカモは、6着以下が2回続くか、4着以下が3回続いたら引退（勝っていないカモと同じ「4着以下3回」も入る）。
 * D377 の「版11は6着以下が3回続いたら」は、始まる前（12/21 から）にこれに置きかえた。
 */
import { describe, expect, it } from 'vitest';
import { advance, gradedOutNeed, gradedOutRun, newCareer, retireNote, retireRisk, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';

/** その格・着順の1戦。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });

/** その日の卵を、races の戦績で stage のクラスにいるカモにする。 */
const at = (date: string, stage: Stage, races: RaceRecord[]): Career => ({ ...newCareer(date, 'retg', 0), stage, races, peak: 2, earn: 0 });

/** 1戦ずつ走らせる。 */
function runAll(c: Career, more: RaceRecord[]): Career {
  let x = c;
  for (const r of more) x = advance(x, r);
  return x;
}

/** 新しい決まりの始まりの日（12/17 の卵）と、その前の日。 */
const NEW = '2026-12-17';
const OLD = '2026-12-16';
/** 重賞を勝つまでの戦績（未勝利 → L → 重賞で1着。試しの戦にならないよう、重賞に上がるのは6戦目）。 */
const gradedWin = [rec('maiden', 3), rec('maiden', 2), rec('maiden', 1), rec('yosen', 2), rec('yosen', 1), rec('junkessho', 2), rec('junkessho', 1)];
/** 重賞を勝ったあとの、いろいろな着順を J（重賞）で。 */
const js = (...places: number[]) => places.map((p) => rec('junkessho', p));

describe('重賞を勝ったカモは、6着以下が2回続くか、4着以下が3回続いたら引退（D379。12/17 の卵から）', () => {
  it('重賞を勝った次のレースで6着でも、引退しない。6着以下が2回続いたら引退', () => {
    const c = at(NEW, 'junkessho', gradedWin);
    expect(runAll(c, js(6)).stage).toBe('junkessho');
    expect(runAll(c, js(6, 8)).stage).toBe('retired');
  });

  it('4着以下が3回続いても引退（6着以下が続かなくても）。3着以内をはさめば数え直し', () => {
    const c = at(NEW, 'junkessho', gradedWin);
    expect(runAll(c, js(4, 5)).stage).toBe('junkessho');
    expect(runAll(c, js(4, 5, 4)).stage).toBe('retired');
    expect(runAll(c, js(6, 3, 6)).stage).toBe('junkessho');
    expect(runAll(c, js(4, 2, 5, 3, 4)).stage).toBe('junkessho');
  });

  it('前の知らせ: 6着以下が1回のあとは「6着以下なら引退」、4着以下が2回続いたあとは「4着以下なら引退」', () => {
    const c = at(NEW, 'junkessho', gradedWin);
    expect(retireRisk(c, 'junkessho')).toBeNull();
    expect(retireRisk(runAll(c, js(6)), 'junkessho')).toEqual({ kind: 'lose', from: 6, graded: true });
    expect(retireRisk(runAll(c, js(4, 5)), 'junkessho')).toEqual({ kind: 'lose', from: 4, graded: true });
  });

  it('引退のひとこと: 6着以下が2回なら「6着以下を2回続けたので」、4着以下が3回なら「4着以下が続いたので」', () => {
    const c = at(NEW, 'junkessho', gradedWin);
    expect(retireNote(runAll(c, js(6, 7)))).toBe('重賞を勝ったカモが6着以下を2回続けたので、このレースで引退です');
    expect(retireNote(runAll(c, js(4, 5, 4)))).toBe('4着以下が続いたので、このレースで引退です');
  });

  it('画面に出す数: 6着以下の続きで引退する回数は、12/17 の卵から2回・その前は1回。いま6着以下が続いている回数', () => {
    expect(gradedOutNeed(NEW)).toBe(2);
    expect(gradedOutNeed(OLD)).toBe(1);
    expect(gradedOutRun(runAll(at(NEW, 'junkessho', gradedWin), js(5, 6)).races)).toBe(1);
  });

  it('1日の上限の20戦に届いたら、引退の理由は「20戦に届いた」', () => {
    const c = runAll(at(NEW, 'junkessho', gradedWin), [...Array.from({ length: 12 }, (_, k) => rec('junkessho', k % 2 ? 2 : 3)), rec('junkessho', 6)]);
    expect(c.races).toHaveLength(20);
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe('今日走れる20戦に届いたので、このレースで引退です');
  });

  it('版11の卵（12/21 から）も同じ（D377 の「6着以下3回」は残っていない）', () => {
    const c = at('2026-12-21', 'junkessho', gradedWin);
    expect(runAll(c, js(6)).stage).toBe('junkessho');
    expect(runAll(c, js(6, 6)).stage).toBe('retired');
  });

  it('G1 を勝ったカモ（KAMO CUP に出ずに走りつづけた）も、4着以下が3回続いたら引退。引退のひとことは出さない（優勝の引退。6着以下のときと同じ）', () => {
    const c = runAll(at(NEW, 'kessho', gradedWin), [rec('kessho', 1), rec('kessho', 4), rec('kessho', 5), rec('kessho', 4)]);
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe('');
  });

  it('12/16 までの卵は前のまま（6着以下を1回とったら引退。4着以下が続いても引退しない）', () => {
    const c = at(OLD, 'junkessho', gradedWin);
    expect(runAll(c, js(4, 5, 4, 5)).stage).toBe('junkessho');
    const out = runAll(c, js(6));
    expect(out.stage).toBe('retired');
    expect(retireNote(out)).toBe('重賞を勝ったカモが6着以下だったので、このレースで引退です');
  });
});
