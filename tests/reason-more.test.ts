/**
 * 着順のわけに渡す、走ったあとのカモから分かること（D453）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { g1CourseOf } from '../src/core/duckgoal.ts';
import { growthSpec } from '../src/core/duckgrowth.ts';
import { SURE_RACES } from '../src/core/duckmemo.ts';
import { growthOf, newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { afterRace } from '../src/web/duck/reason-more.ts';

const DAY = rulesFrom(TIRED_RULES);
const EGG = newCareer(DAY, 'reason-more');
/** 今日の G1 に出る区間。 */
const G1_SECTIONS = g1CourseOf(DAY).segments.map((g) => g.kind);
/** 陸でいつもいちばん速い、L の3着。 */
const run: RaceRecord = { stage: 'yosen', place: 3, training: 'run', splits: [], plan: 'win', clues: { sectionRanks: [1, 4, 0], size: 8 } };
/** 今日の G1 に出る区間をきたえた1戦。 */
const drill: RaceRecord = { ...run, plan: 'drill', training: G1_SECTIONS[0]! };
/** races を走ったカモ。 */
const after = (races: RaceRecord[], stage: Career['stage'] = 'kessho'): Career => ({ ...EGG, stage, races });
/** n 戦走ったカモ。 */
const ran = (n: number): Career => after(Array.from({ length: n }, () => run));

describe('走ったあとのカモから分かること', () => {
  it('次も G1 のクラスなら、仕上げになる区間を渡す。3つそろったら空', () => {
    expect(new Set(afterRace(ran(4), after([run, run, drill]), null).g1?.polish)).toEqual(new Set(G1_SECTIONS));
    expect(afterRace(ran(4), after([drill, drill, drill]), null).g1).toEqual({ polish: [] });
  });
  it('引退の予告は、「〇着以下なら」と「次が最後」を分けて渡す', () => {
    expect(afterRace(ran(4), ran(5), { kind: 'lose', from: 6 }).risk).toBe('lose');
    expect(afterRace(ran(4), ran(5), { kind: 'last' }).risk).toBe('last');
  });
  it('G1 のクラスでなければ、G1 の話はない', () => {
    expect(afterRace(ran(4), after([run, run], 'junkessho'), null).g1).toBeUndefined();
  });
  it('読みメモに「得意」と書いてある区間だけ。手がかりが少ないうちは空', () => {
    expect(afterRace(ran(2), ran(3), null).good).toEqual([]);
    expect(afterRace(ran(SURE_RACES - 1), ran(SURE_RACES), null).good).toEqual(['run']);
  });
  it('いちばん強い1戦だったかは、走る前の戦数で決まる', () => {
    const { peak } = growthSpec(TIRED_RULES, growthOf(EGG));
    expect([peak - 1, peak, peak + 1].map((n) => afterRace(ran(n), ran(n + 1), null).peak)).toEqual([false, true, false]);
  });
});
