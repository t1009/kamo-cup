/**
 * 予告のある・なしのチャンスと、どの札でも起きる大化け（決まりの版31。D434）のテスト。
 * 持ち主の「予告付きチャンスの頻度を下げて、予告なしでもチャンスや大化けが出るのがいい」「勝ちに行くでも伸びるようにするといいのかなって運がよければ」。
 */
import { describe, expect, it } from 'vitest';
import { eventCond, eventGrow, luckOf, LUCK, planEvent, type PlanEvent } from '../src/core/duckluck.ts';
import type { Plan } from '../src/core/duckplanrules.ts';
import { advance, newCareer, practiceOf, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';
import { planCards, type PlanCard } from '../src/core/duckplan.ts';
import { playTurn, prepareTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';
import { replayTurns } from '../src/server/kamo.ts';

const DAY = rulesFrom(SIDE_RULES);
const BEFORE = dayBeforeRules(SIDE_RULES);
const DUCKS = 4000;
const NEAR = 0.02;
const PLANS: readonly Plan[] = ['win', 'drill', 'up'];

/** 1戦の記録（3着）。 */
const rec = (more: Partial<RaceRecord> = {}): RaceRecord => ({ stage: 'yosen', place: 3, training: 'run', splits: [], plan: 'drill', ...more });
/** raced 戦を走ってきた、k 番目のカモ（陸は 4）。 */
function duck(k: number, raced = 4, day = DAY): Career {
  const c = newCareer(day, `luck-${String(k)}`);
  return { ...c, stage: 'yosen', ability: { ...c.ability, run: 4 }, races: Array.from({ length: raced }, () => rec()) };
}
const FLOCK = Array.from({ length: DUCKS }, (_, k) => duck(k));
/** 「この札で陸を練習」したときの、今日の出来事。 */
const eventOf = (c: Career, plan: Plan, more: { cup?: number } = {}): PlanEvent | null => planEvent(c, practiceOf(c), { plan, training: 'run', ...more });
/** 割合。 */
const share = (test: (c: Career) => boolean, list = FLOCK): number => list.filter((c) => test(c)).length / list.length;
/** その日の、予告のあるチャンスの札。 */
const luck = (c: Career): Plan | null => luckOf(c, practiceOf(c));
/** その札で走ったあとの、陸の伸び。 */
const gain = (c: Career, plan: Plan): number => advance(c, rec({ plan }), false).ability.run - c.ability.run;

describe('予告のあるチャンス（版31）', () => {
  it('コツの日・併せ鴨は 20戦に1回ほど（前の版は 4戦に1回）。2戦目は、かならず', () => {
    expect(Math.abs(share((c) => practiceOf(c) !== null) - LUCK.practice)).toBeLessThan(NEAR);
    const old = Array.from({ length: DUCKS }, (_, k) => duck(k, 4, BEFORE));
    expect(Math.abs(share((c) => practiceOf(c) !== null, old) - 0.25)).toBeLessThan(NEAR);
    expect(Array.from({ length: 50 }, (_, k) => duck(k, 1)).every((c) => practiceOf(c) !== null)).toBe(true);
  });
  it('「勝ちにいく」と「格上に挑む」にも来る。ほかの予告のある日には来ない', () => {
    for (const plan of ['win', 'up'] as const) expect(Math.abs(share((c) => luck(c) === plan) - LUCK.told)).toBeLessThan(NEAR);
    expect(FLOCK.some((c) => practiceOf(c) !== null && luck(c) !== null)).toBe(false);
    expect(Array.from({ length: 200 }, (_, k) => duck(k, 1)).some((c) => luck(c) !== null)).toBe(false);
  });
});

describe('選んだあとに分かる出来事（版31）', () => {
  it('どの札でも、同じくらい起きる。予告のある日には、隠れたチャンスは来ない', () => {
    for (const plan of PLANS) {
      expect(
        share((c) => eventOf(c, plan) === 'hidden'),
        plan,
      ).toBeCloseTo(LUCK.hidden * (1 - LUCK.practice - LUCK.told * 2), 1);
      expect(share((c) => eventOf(c, plan) === 'hidden')).toBeGreaterThan(LUCK.hidden - NEAR * 2);
      expect(share((c) => eventOf(c, plan) === 'hidden')).toBeLessThan(LUCK.hidden + NEAR);
      expect(
        share((c) => eventOf(c, plan) === 'bake'),
        plan,
      ).toBeGreaterThan(NEAR);
    }
    for (const c of FLOCK.filter((x) => practiceOf(x) !== null || luckOf(x, practiceOf(x)) !== null))
      for (const plan of PLANS) expect(eventOf(c, plan)).not.toBe('hidden');
  });
  it('もう上限の近くまで伸びた区間では、何も起きない（伸びていないのに「ぐんと伸びた」と言わない）', () => {
    for (const c of FLOCK.slice(0, 1000)) for (const plan of PLANS) expect(eventOf({ ...c, ability: { ...c.ability, run: 9.5 } }, plan)).toBeNull();
  });
  it('1戦目・最後の1戦・前の版の卵では起きない。もう十分に伸びた区間では、大化けしない', () => {
    for (const c of FLOCK.slice(0, 500)) {
      for (const plan of PLANS) {
        expect(eventOf({ ...c, races: [] }, plan)).toBeNull();
        expect(eventOf(c, plan, { cup: DERBY_CUP })).toBeNull();
        expect(eventOf({ ...c, date: BEFORE }, plan)).toBeNull();
        expect(eventOf({ ...c, ability: { ...c.ability, run: 7.5 } }, plan)).not.toBe('bake');
      }
    }
  });
  it('起きた日は、その区間が何倍も伸び、その日の走りも速い。記録に残る', () => {
    const plain = FLOCK.find((c) => practiceOf(c) === null && luckOf(c, null) === null && PLANS.every((plan) => eventOf(c, plan) === null))!;
    for (const plan of PLANS)
      for (const kind of ['hidden', 'bake'] as const) {
        const c = FLOCK.find((x) => eventOf(x, plan) === kind)!;
        const twin = { ...plain, date: c.date, ability: c.ability };
        expect(gain(c, plan), `${plan} ${kind}`).toBeGreaterThan(gain(twin, plan) * 2);
        expect(eventCond(kind, plan)).toBeGreaterThan(0);
        const last = advance(c, rec({ plan }), false).races.at(-1)!;
        expect([last.bake, last.lucky]).toEqual(kind === 'bake' ? [true, undefined] : [undefined, 'hidden']);
      }
  });
  it('予告のあった札を選ぶと、大きく伸びる。ほかの札を選べば、何もない', () => {
    const c = FLOCK.find((x) => luckOf(x, practiceOf(x)) === 'win')!;
    expect(eventOf(c, 'win')).toBe('told');
    expect(eventGrow('told', 'win')).toBeGreaterThan(1);
    expect(eventCond('told', 'win')).toBeGreaterThan(0);
    expect(eventCond('told', 'up')).toBe(0);
    expect(eventOf(c, 'up')).not.toBe('told');
    expect(advance(c, rec({ plan: 'win' }), false).races.at(-1)!.lucky).toBe('told');
  });
});

/** 札のとおりに走る手順（1戦目は、作戦を選べない）。 */
const choice = (c: Career, { plan, option, training, food }: PlanCard): TurnChoice => ({
  plan,
  option,
  training,
  food,
  ...(c.races.length > 0 ? { tactic: 'jizai' } : {}),
});
/** 出走表の、自分の調子。 */
const mine = (c: Career, key: string, turn: TurnChoice): number => prepareTurn(c, key, turn).field.find((x) => x.isPlayer)!.cond;
/** 「勝ちにいく」の札だけで走ってきた、出来事 event が起きる日のカモと、そこまでの手順（その日の分も）。 */
function dayOf(event: PlanEvent): { key: string; c: Career; turns: TurnChoice[] } {
  for (let k = 0; k < DUCKS; k++) {
    const key = `ghost-${String(k)}`;
    let c: Career = { ...newCareer(DAY, key), name: 'テスト' };
    const turns: TurnChoice[] = [];
    while (['maiden', 'yosen', 'junkessho'].includes(c.stage) && c.races.length < 5) {
      const card = planCards(c, key)[0]!;
      turns.push(choice(c, card));
      if (planEvent(c, practiceOf(c), { plan: card.plan, training: card.training }) === event) return { key, c, turns };
      c = playTurn(c, key, turns.at(-1)!).career;
    }
  }
  throw new Error(`${event} の日が見つからない`);
}

describe('その日の調子（出走表とサーバー）', () => {
  it.each(['told', 'hidden', 'bake'] as const)('%s の分だけ出走表の自分の調子が上がり、人の相手として残す記録には入れない', (event) => {
    const { key, c, turns } = dayOf(event);
    const { ghosts } = replayTurns(key, { date: DAY, eggNo: 0, name: 'テスト', turns }, []);
    expect(mine(c, key, turns.at(-1)!) - ghosts.at(-1)!.rival.cond).toBeCloseTo(eventCond(event, 'win'));
    const { option, training, food } = turns.at(-1)!;
    expect(mine(c, key, turns.at(-1)!) - mine(c, key, { option, training, food })).toBeCloseTo(eventCond(event, 'win'));
  });
});
