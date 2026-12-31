/**
 * 若いカモの決まり（版22。D402）: 8戦目までは重賞のクラスから格上で G1・早い G1 の勝ちは KAMO DERBY・全員おなじ引退の決まり・1区間だけのコース。
 */
import { describe, expect, it } from 'vitest';
import { cupWinHead } from '../src/core/duckcup.ts';
import { coursesFor, kamoCupCoursesFor } from '../src/core/duckcourse.ts';
import { planCards, cardGain, fieldStage } from '../src/core/duckplan.ts';
import {
  advance,
  growthOf,
  hasKamoCupTicket,
  newCareer,
  nextField,
  raceOptions,
  raceTitle,
  retireNote,
  retireRisk,
  type Career,
  type GrowthType,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, YOUNG_RULES } from '../src/core/duckrules.ts';
import { careerHead } from '../src/core/duckturn.ts';
import { DERBY_CUP, DERBY_TITLE, YOUNG_RACES } from '../src/core/duckyoung.ts';

const DAY = rulesFrom(YOUNG_RULES);
const OLD_DAY = dayBeforeRules(YOUNG_RULES);
const KEY = 'young';

/** その成長の型のカモ。 */
function duckOf(type: GrowthType, date = DAY): Career {
  for (let k = 0; ; k++) {
    const c = newCareer(date, `${KEY}${String(k)}`);
    if (growthOf(c) === type) return c;
  }
}
/** 1戦ぶんの記録。 */
const race = (stage: RaceRecord['stage'], place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({
  stage,
  place,
  training: 'rest',
  splits: [],
  ...more,
});
/** 着順の並びを、そのクラスのレースとして順に走らせる。 */
function runAll(c: Career, races: readonly RaceRecord[]): Career {
  let out = c;
  for (const r of races) out = advance(out, r, false);
  return out;
}
/** 同じ着順を n 回つづけた記録。 */
const times = (n: number, stage: Stage, place: number): RaceRecord[] => Array.from({ length: n }, () => race(stage, place));
/** 未勝利戦を勝って L に上がったところ。 */
const inL = (c: Career): Career => runAll(c, [race('maiden', 1)]);
/** 重賞のクラスに上がったところ（2戦）。 */
const inGraded = (c: Career): Career => runAll(c, [race('maiden', 1), race('yosen', 1)]);

describe('格上の札（D402）', () => {
  it('重賞のクラスの格上は、8戦目までは G1、9戦目からは G2', () => {
    const c = inGraded(duckOf('futsu'));
    const at = (n: number): Career => runAll(c, times(n - 1 - c.races.length, 'junkessho', 3));
    for (const no of [3, YOUNG_RACES]) expect(planCards(at(no), KEY).find((x) => x.plan === 'up')?.race.grade).toBe('kessho');
    expect(planCards(at(YOUNG_RACES + 1), KEY).find((x) => x.plan === 'up')?.race.grade).toBe('g2');
  });
  it('重賞のクラスから G1 を勝つと、G1 のクラスに上がって出走権がとれる。相手は G1 のカモから探す', () => {
    const c = inGraded(duckOf('futsu'));
    const up = planCards(c, KEY).find((x) => x.plan === 'up')!;
    expect(fieldStage(c, up.race)).toBe('kessho');
    expect(cardGain(c, up)).toMatchObject({ to: 'kessho', ticket: 'KAMO DERBY' });
    const won = advance(c, race('kessho', 1), false);
    expect(won.stage).toBe('kessho');
    expect(hasKamoCupTicket(won)).toBe(true);
    expect(advance(c, race('kessho', 2), false).stage).toBe('junkessho');
  });
});

/** G1 を勝ってから、G3 を3着で走って、ぜんぶで n 戦にしたカモ。 */
function ticketAt(n: number): Career {
  const c = advance(inGraded(duckOf('futsu')), race('kessho', 1), false);
  return runAll(c, times(n - c.races.length, 'junkessho', 3));
}

describe('KAMO DERBY（D402）', () => {
  it('8戦目までなら KAMO DERBY、そのあとは KAMO CUP の札になる', () => {
    const derby = raceOptions(ticketAt(YOUNG_RACES), KEY)[0]!;
    expect(derby).toMatchObject({ cup: DERBY_CUP, title: DERBY_TITLE, grade: 'kessho' });
    expect(raceTitle('kessho', DERBY_TITLE)).toBe('KAMO DERBY');
    const cup = raceOptions(ticketAt(YOUNG_RACES + 1), KEY)[0]!;
    expect(cup.cup).toBe(0);
    expect(cup.title).toBeUndefined();
  });
  it('走ったら引退で、見出しは KAMO DERBY', () => {
    const c = ticketAt(5);
    const end = (place: number): Career => advance(c, race('kessho', place, { cup: DERBY_CUP, title: DERBY_TITLE }), false);
    expect(end(1)).toMatchObject({ stage: 'retired', endReason: 'kanso' });
    expect(careerHead(end(1))).toBe('KAMO DERBY 優勝');
    expect(cupWinHead(DERBY_CUP)).toBe('KAMO DERBY 優勝');
    expect(careerHead(end(3))).toBe('KAMO DERBY 3着');
    // 4着以下は、着順のかわりに G1 の勝ち（D423）
    expect(careerHead(end(4))).toBe('G1 優勝');
  });
  it('10羽立てで、はっきり強い強敵が1羽。レジェンドのカモは出ない', () => {
    const c = ticketAt(5);
    const { field } = nextField(c, KEY, 'rest', raceOptions(c, KEY)[0]);
    expect(field).toHaveLength(10);
    expect(field.filter((duck) => duck.favorite)).toHaveLength(1);
    const legends = nextField(ticketAt(YOUNG_RACES + 1), KEY, 'rest', raceOptions(ticketAt(YOUNG_RACES + 1), KEY)[0]).field;
    expect(field.filter((duck) => !duck.isPlayer && legends.some((l) => l.name === duck.name))).toEqual([]);
  });
});

describe('引退の決まり（D402）', () => {
  it('6着以下が2回続いたら、重賞を勝っていなくても引退', () => {
    const c = inL(duckOf('bansei'));
    const once = advance(c, race('yosen', 6), false);
    expect(once.stage).toBe('yosen');
    expect(retireRisk(once)).toEqual({ kind: 'lose', from: 6 });
    const twice = advance(once, race('yosen', 6), false);
    expect(twice.stage).toBe('retired');
    expect(retireNote(twice)).toBe('6着以下が2回続いたので、このレースで引退です');
    // 4着以下の3回目でもあるなら、予告（「4着以下なら、引退」）と同じわけを言う（D454）
    expect(retireNote({ ...twice, outRun: 3 })).toBe('4着以下が3回続いたので、このレースで引退です');
  });
  it('未勝利のうちは、6着が続いても引退しない', () => {
    expect(runAll(duckOf('bansei'), times(4, 'maiden', 6)).stage).toBe('maiden');
  });
  it.each([
    ['soujuku', 6],
    ['futsu', 10],
    ['bansei', 14],
  ] as const)('%s は、%i戦目までは4着以下が続いても引退せず、そのあと3回続いたら引退', (type, best) => {
    const c = inL(duckOf(type));
    const atPeak = runAll(c, times(best - 1, 'yosen', 5));
    expect(atPeak.stage).toBe('yosen');
    expect(atPeak.races).toHaveLength(best);
    const two = runAll(atPeak, times(2, 'yosen', 5));
    expect(two.stage).toBe('yosen');
    expect(retireRisk(two)).toEqual({ kind: 'lose', from: 4 });
    const three = advance(two, race('yosen', 5), false);
    expect(three.stage).toBe('retired');
    expect(retireNote(three)).toBe('4着以下が3回続いたので、このレースで引退です');
  });
  it('重賞を勝ったカモも同じ決まり（強い時期までは4着以下が3回続いても走れる）', () => {
    const c = runAll(inGraded(duckOf('bansei')), [race('junkessho', 1), ...times(3, 'junkessho', 5)]);
    expect(c.stage).toBe('junkessho');
    expect(runAll(c, times(1, 'junkessho', 6)).stage).toBe('junkessho');
    expect(runAll(c, times(2, 'junkessho', 7)).stage).toBe('retired');
  });
  it('前の日の卵は、前の決まりのまま', () => {
    expect(runAll(duckOf('bansei', OLD_DAY), [...times(2, 'maiden', 3), race('maiden', 1), ...times(3, 'yosen', 5)]).stage).toBe('retired');
  });
});

/** その日の、1区間だけのコース。 */
const solo = (date: string, stage?: string) => coursesFor(date, stage).filter((x) => x.segments.length === 1);

describe('1区間だけのコース（D402）', () => {
  it('G1 までは陸だけ・水だけ・空だけもあり、KAMO CUP にはない', () => {
    expect(solo(DAY, 'maiden').map((x) => x.segments)).toEqual((['run', 'swim', 'fly'] as const).map((kind) => [{ kind, len: 60 }]));
    expect(solo(DAY, 'kessho').map((x) => x.segments)).toEqual((['run', 'swim', 'fly'] as const).map((kind) => [{ kind, len: 120 }]));
    expect(kamoCupCoursesFor(DAY).every((x) => x.segments.length === 3)).toBe(true);
  });
});
