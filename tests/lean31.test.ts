/**
 * 性格の向きの読みとり・着順のわけ・札のくらべ方（決まりの版31。D434・D435）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { compareFits } from '../src/core/duckfit.ts';
import { leanSeen, sideClue, sideLevel } from '../src/core/ducklean.ts';
import type { Clues, Memo } from '../src/core/duckmemo.ts';
import type { Pace } from '../src/core/duckpace.ts';
import { planCards, tacticChoices } from '../src/core/duckplan.ts';
import type { Quirk } from '../src/core/duckquirk.ts';
import { courseLength, coursesFor, newCareer, SECTIONS, type Career, type Course, type RaceOption, type Section, type Tactic } from '../src/core/duckrace.ts';
import { rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';
import { leanOf } from '../src/core/duckside.ts';
import { playTurn } from '../src/core/duckturn.ts';

const DAY = rulesFrom(SIDE_RULES);
const course = coursesFor(DAY, 'kessho').find((c) => courseLength(c) === 160 && c.segments.at(-1)!.kind === 'swim')!;
/** 性格だけのカモ。 */
const quirks = (quirk: Quirk, quirk2: Quirk): { quirk: Quirk; quirk2: Quirk } => ({ quirk, quirk2 });
/** その作戦・ペースの見立て。 */
const level = (ran: Tactic, pace: Pace, a: Quirk, b: Quirk): ReturnType<typeof sideLevel> =>
  sideLevel({ ran, pace, ability: quirks(a, b), course, lengthM: courseLength(course) });

describe('性格の向きを読む（版31）', () => {
  it('走らせて分かったことが、いちばん確か', () => {
    const front: Clues = { ran: sideClue(quirks('oikomi', 'majime'), 'senko')! };
    expect(front.ran).toEqual({ side: 'front', suits: -1 });
    expect(leanSeen([front])).toBe(-1);
    expect(leanSeen([{ traits: ['ochoshi'] }, front])).toBe(-1);
    expect(leanSeen([{ ran: { side: 'back', suits: 0 } }])).toBe(0);
  });
  it('まんなかを走っても分からない。見えた性格からは、見こみが分かる', () => {
    expect(sideClue(quirks('oikomi', 'majime'), 'jizai')).toBeUndefined();
    expect(leanSeen([])).toBeNull();
    expect(leanSeen([{ traits: ['majime'] }])).toBeNull();
    expect(leanSeen([{ traits: ['ochoshi'] }])).toBe(1);
    expect(leanSeen([{ traits: ['ochoshi'] }, { traits: ['nonbiri'] }])).toBe(0);
  });
  it('レースを走ると手がかりが残り、本当の性格の向きと合う', () => {
    let read = 0;
    for (let k = 0; k < 30; k++) {
      const key = `lean-${String(k)}`;
      let c: Career = newCareer(DAY, key);
      for (const tactic of [undefined, 'senko'] as const) {
        const card = planCards(c, key)[0]!;
        const { plan, option, training, food } = card;
        c = playTurn(c, key, { plan, option, training, food, ...(tactic ? { tactic } : {}) }).career;
      }
      const seen = leanSeen(c.races.map((r) => r.clues ?? {}));
      if (c.races.at(-1)?.clues?.ran) {
        read += 1;
        expect(seen).toBe(Math.sign(leanOf([c.ability.quirk, c.ability.quirk2])));
      }
    }
    expect(read).toBeGreaterThan(20);
  });
});

describe('走ったところの見立て（版31）', () => {
  it('ペースと性格の両方が合えば「合った」、性格に合わなければ「合わなかった」', () => {
    expect(level('nige', 'slow', 'ochoshi', 'majime')).toEqual({ level: 'good', suits: 1 });
    expect(level('sashi', 'high', 'oikomi', 'majime')).toEqual({ level: 'good', suits: 1 });
    expect(level('senko', 'mid', 'oikomi', 'majime')).toEqual({ level: 'bad', suits: -1 });
  });
  it('性格がどちらでもなければ、ペースで決まる', () => {
    expect(level('nige', 'high', 'majime', 'maigo')).toEqual({ level: 'bad', suits: 0 });
    expect(level('sashi', 'slow', 'majime', 'maigo')).toEqual({ level: 'bad', suits: 0 });
  });
  it('まんなかは、いつも「ふつう」', () => {
    for (const pace of ['slow', 'mid', 'high'] as const) expect(level('jizai', pace, 'oikomi', 'nonbiri').level).toBe('mid');
  });
  it('大逃げのボタンは出ない', () => {
    const sky = { ...course, segments: [{ kind: 'run', len: 120 } as const, { kind: 'fly', len: 120 } as const] };
    expect(tacticChoices(['sashi'], sky, SIDE_RULES).map((x) => x.side)).toEqual(['front', 'middle', 'back']);
    expect(tacticChoices(['sashi'], sky, SIDE_RULES - 1)).toHaveLength(4);
  });
});

/** 陸・水・空の手がかりの点から作る読みメモ（null は、まだ読めない）。 */
const memoWith = (averages: readonly (number | null)[]): Memo =>
  ({
    sections: Object.fromEntries(SECTIONS.map((s, i) => [s, averages[i] === null ? { grade: '？' } : { grade: '○', average: averages[i] }])),
    weather: { hare: { grade: '？' }, ame: { grade: '？' }, kaze: { grade: '？' } },
  }) as unknown as Memo;
/** 1つか2つの区間のコース。 */
const raceOf = (...kinds: Section[]): RaceOption => ({
  course: { id: 'x', name: '', note: '', segments: kinds.map((kind) => ({ kind, len: 60 })) } satisfies Course,
  weather: 'hare',
  seed: 1,
});

describe('3枚の札のくらべ方（版31）', () => {
  const RACES = [raceOf('run', 'swim'), raceOf('swim', 'fly'), raceOf('fly', 'run')];
  it('読みメモの点で、いちばん合う・ふつう・合わなそう', () => {
    expect(compareFits(RACES, memoWith([1.5, 0.5, -1]))).toEqual(['best', 'poor', 'mid']);
  });
  it('差が小さければ、どれも同じ（何も言わない）。まだ読めない区間があるうちも言わない', () => {
    expect(compareFits(RACES, memoWith([1, 1, 0.9]))).toEqual([null, null, null]);
    expect(compareFits(RACES, memoWith([null, null, 1]))).toEqual([null, null, null]);
    expect(compareFits([RACES[0]!], memoWith([1, 0, 0]))).toEqual([null]);
  });
  it('差がそこそこなら、「合わなそう」とまでは言わない', () => {
    expect(compareFits(RACES, memoWith([1, 0.6, 0.6]))).not.toContain('poor');
  });
});
