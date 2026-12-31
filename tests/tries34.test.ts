/**
 * G1 に挑めるのは1羽で3回まで・挑むたびに次の G1 のコースが変わる（決まりの版34。D455。南口さんの「G1 のくり返しを減らす」「G1コースは日替わりじゃなくて、バラバラに」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { coursesFor } from '../src/core/duckcourse.ts';
import { g1CourseOf, nextG1Course, polishCond, polishOf, runsIn } from '../src/core/duckgoal.ts';
import { planCards } from '../src/core/duckplan.ts';
import {
  advance,
  hasKamoCupTicket,
  kamoCupOnly,
  newCareer,
  outStreakNeed,
  raceOptions,
  retireNote,
  retireRisk,
  SECTIONS,
  type Career,
  type RaceRecord,
} from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, TRIES_RULES } from '../src/core/duckrules.ts';
import { G1_TRIES, g1TriesLeft } from '../src/core/ducktries.ts';

const DAY = rulesFrom(TRIES_RULES);
const OLD_DAY = dayBeforeRules(TRIES_RULES);
const KEY = 'tries-key';

/** 1戦の記録（G3 は 'junkessho'・G1 は 'kessho'）。 */
const ran = (stage: RaceRecord['stage'], place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({
  stage,
  place,
  training: 'rest',
  splits: [],
  ...extra,
});
/** 着順の並びを、G1 として順に走らせる。 */
const g1s = (...places: number[]): RaceRecord[] => places.map((place) => ran('kessho', place));
/** 記録の並びを、順に走らせる。 */
function runAll(c: Career, races: readonly RaceRecord[]): Career {
  let out = c;
  for (const race of races) out = advance(out, race, false);
  return out;
}
/** G1 のクラスに上がったばかりのカモ（4戦）。 */
const fresh = (day = DAY, eggNo = 0): Career =>
  runAll({ ...newCareer(day, KEY), eggNo }, [ran('maiden', 1), ran('yosen', 1), ran('junkessho', 2), ran('junkessho', 1)]);

describe('G1 に挑めるのは3回まで（D455）', () => {
  it('G1 を走るたびに1つ減る。G3・G2・最後の1戦では減らない', () => {
    expect(fresh().stage).toBe('kessho');
    expect(g1TriesLeft(fresh())).toBe(G1_TRIES);
    expect(g1TriesLeft(runAll(fresh(), [...g1s(3), ran('junkessho', 2), ran('g2', 3)]))).toBe(G1_TRIES - 1);
    expect(g1TriesLeft(runAll(fresh(), [...g1s(1), ran('kessho', 2, { cup: 0 })]))).toBe(G1_TRIES - 1);
  });

  it('3回挑んで勝てなければ引退。わけも言う', () => {
    expect(runAll(fresh(), g1s(2, 3)).stage).toBe('kessho');
    const out = runAll(fresh(), g1s(2, 3, 2));
    expect([out.stage, out.endReason]).toEqual(['retired', 'haitai']);
    expect(retireNote(out)).toBe('G1 に3回挑んで勝てなかったので、このレースで引退です');
  });

  it('予告は、最後の G1 だけ「勝てなければ引退」。G3・G2 と、札を選ぶ前は、言わない', () => {
    const last = runAll(fresh(), g1s(2, 3));
    expect(retireRisk(last, 'kessho')).toEqual({ kind: 'lose', from: 2 });
    expect([retireRisk(last, 'junkessho'), retireRisk(last, 'g2'), retireRisk(last)]).toEqual([null, null, null]);
    expect(retireRisk(runAll(fresh(), g1s(2)), 'kessho')).toBeNull();
  });

  it('一度でも G1 を勝っていれば、3回挑んだあとも引退せず、最後の1戦だけが残る', () => {
    for (const places of [
      [1, 2, 3],
      [3, 1, 2],
      [2, 3, 1],
    ]) {
      const c = runAll(fresh(), g1s(...places));
      expect([c.stage, hasKamoCupTicket(c), kamoCupOnly(c)]).toEqual(['kessho', true, true]);
      expect(raceOptions(c, KEY).map((race) => race.cup !== undefined)).toEqual([true]);
      expect(retireRisk(c)).toEqual({ kind: 'last' });
    }
    expect(kamoCupOnly(runAll(fresh(), g1s(1, 2)))).toBe(false);
  });

  it('G1 のクラスでは、4着以下が続いても引退しない。6着以下の2回続きは、これまでどおり引退', () => {
    const c = runAll(
      fresh(),
      Array.from({ length: 12 }, () => ran('junkessho', 4)),
    );
    expect([c.stage, outStreakNeed(c), c.outRun]).toEqual(['kessho', 0, 0]);
    const out = runAll(fresh(), [ran('junkessho', 6), ran('kessho', 6)]);
    expect(out.stage).toBe('retired');
    expect(retireNote(out)).toBe('6着以下が2回続いたので、このレースで引退です');
    expect(outStreakNeed({ ...c, stage: 'junkessho' })).toBeGreaterThan(0);
  });

  it('前の日までの卵は、これまでどおり何度でも挑める', () => {
    const c = runAll(fresh(OLD_DAY), g1s(2, 3, 2, 3));
    expect([c.stage, g1TriesLeft(c)]).toEqual(['kessho', null]);
    expect(outStreakNeed(c)).toBeGreaterThan(0);
  });
});

describe('挑むたびに変わる G1 のコース（D455）', () => {
  it('挑むまでは変わらず、挑むと別のコースになる。3回とも、ちがうコース', () => {
    const start = fresh();
    expect(nextG1Course(runAll(start, [ran('junkessho', 2), ran('g2', 4)])).id).toBe(nextG1Course(start).id);
    const ids = [[], [2], [2, 2]].map((places) => nextG1Course(runAll(start, g1s(...places))).id);
    expect(new Set(ids).size).toBe(G1_TRIES);
  });

  it('同じ日でも、卵ごとにちがうコース。どのコースも出る', () => {
    const eggs = Array.from({ length: coursesFor(DAY, 'kessho').length }, (_, eggNo) => nextG1Course(fresh(DAY, eggNo)).id);
    expect(new Set(eggs).size).toBe(eggs.length);
  });

  it('札の G1 は、次の G1 のコース。3枚のコースは、どれもちがう', () => {
    for (const c of [fresh(), runAll(fresh(), g1s(2)), runAll(fresh(), g1s(2, 3))]) {
      const cards = planCards(c, KEY);
      expect(cards.find((card) => card.plan === 'up')!.race.course.id).toBe(nextG1Course(c).id);
      expect(new Set(cards.map((card) => card.race.course.id)).size).toBe(cards.length);
    }
  });

  it('仕上げは、次の G1 に出る区間をきたえた分。コースが変わると、数え直す', () => {
    const start = fresh();
    const drills = SECTIONS.map((training) => ran('g2', 3, { training, plan: 'drill' }));
    const all = [runAll(start, drills), runAll(start, [...drills, ...g1s(2)])];
    for (const c of all) expect(polishOf(c)).toBe(SECTIONS.filter((s) => runsIn(nextG1Course(c), s)).length);
  });

  it('前の日までの卵は、その日の G1 のコースのまま。仕上げ1つの効き目は、版34から大きい', () => {
    const old = runAll(fresh(OLD_DAY), g1s(2));
    expect(nextG1Course(old).id).toBe(g1CourseOf(OLD_DAY).id);
    const drilled = (day: string): Career => {
      const c = fresh(day);
      return runAll(c, [ran('g2', 3, { training: nextG1Course(c).segments[0]!.kind, plan: 'drill' })]);
    };
    const [before, now] = [OLD_DAY, DAY].map((day) => polishCond(drilled(day), { grade: 'kessho' }));
    expect(now).toBeGreaterThan(before!);
  });
});
