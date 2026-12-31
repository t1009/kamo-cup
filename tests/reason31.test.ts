/**
 * 版31（D434・D435）の着順のわけのテスト: 走ったところが性格に合ったか・相手の並びを読めたか・今日の出来事。
 */
import { describe, expect, it } from 'vitest';
import { coursesFor, type Entrant, type RaceResult, type Tactic } from '../src/core/duckrace.ts';
import type { Quirk } from '../src/core/duckquirk.ts';
import { placeReason, type PlaceReason, type ReasonMore } from '../src/core/duckreason.ts';
import { CAUSE, FACT, TIP } from '../src/core/duckreasonwords.ts';
import { rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';

/** 2つの区間を 120m 走るコース。 */
const COURSE = coursesFor(rulesFrom(SIDE_RULES)).find((c) => c.segments.length === 2 && c.segments.at(-1)!.kind === 'swim')!;
/** 後ろが好きなカモと、どこでも同じカモの性格。 */
const BACK: Quirk = 'oikomi';
const EITHER: Quirk = 'majime';

/** 力 power のカモ（調子はみんな同じ）。 */
const duck = (power: number, quirk: Quirk, tactic: Tactic, me = false): Entrant => ({
  name: 'd',
  lane: 1,
  look: 0,
  ability: { run: power, swim: power, fly: power, stamina: 5, quirk, weather: 'kaze' },
  cond: 0,
  swing: 0,
  tactic,
  ...(me ? { isPlayer: true } : {}),
});
/** いちばん力のあるカモ（性格 quirk）が、tactic で走って place 着だったわけ。 */
function why(run: { quirk: Quirk; tactic: Tactic; place: number; over?: Partial<RaceResult>; more?: ReasonMore }): PlaceReason {
  const field = [duck(8, run.quirk, run.tactic, true), ...[3, 4, 5, 6, 7].map((power) => duck(power, EITHER, 'jizai'))];
  const order = [1, 2, 3, 4, 5];
  order.splice(run.place - 1, 0, 0);
  field[0]!.cond = run.more?.tired ?? 0;
  const result = { order, pace: 'mid' as const, effects: [], events: [], ...run.over };
  return placeReason(field, result, 0, COURSE, 'hare', null, { rules: SIDE_RULES, ...run.more });
}

describe('性格と走るところ', () => {
  it('合わないところを走って負けたら、そのことと、逆のほうをすすめる', () => {
    const lost = why({ quirk: BACK, tactic: 'senko', place: 4 });
    expect(lost.fact).toContain(CAUSE.unsuited);
    expect(lost).toMatchObject({ suits: -1, tactic: 'bad', tip: { text: TIP.suitBack } });
    expect(why({ quirk: 'medachi', tactic: 'sashi', place: 4 }).tip).toEqual({ text: TIP.suitFront });
  });
  it('作戦を忘れて合わないところを走ったときは、ペースのせいにしない', () => {
    const lost = why({ quirk: 'medachi', tactic: 'senko', place: 4, over: { forgot: [0], forgotAs: ['sashi'] } });
    expect(lost.fact).toContain(CAUSE.forgotSuit);
    expect(lost.tip).toEqual({ text: TIP.forgot });
  });
  it('合うところを走って勝ったら、そのことを言う', () => {
    const won = why({ quirk: BACK, tactic: 'sashi', place: 1, over: { pace: 'high' } });
    expect(won).toMatchObject({ suits: 1, tactic: 'good' });
    expect(won.fact).not.toBe(FACT.winTactic);
  });
  it('合うところを走って、最後に届かなくても、逆のほうはすすめない', () => {
    const lost = why({ quirk: BACK, tactic: 'sashi', place: 4, over: { pace: 'high', staminaLeft: [0.5, 0, 0, 0, 0, 0] } });
    expect(lost.suits).toBe(1);
    expect(lost.tip).not.toEqual({ text: TIP.front });
  });
});

describe('相手の並び', () => {
  it('ハイペースで前へ行って負けたら、前へ行く相手の数を見るようにすすめる', () => {
    const lost = why({ quirk: EITHER, tactic: 'senko', place: 4, over: { pace: 'high' } });
    expect(lost).toMatchObject({ suits: 0, tactic: 'bad', tip: { text: TIP.crowd } });
  });
  it('短い距離で前が残る決まり（版28）の言葉は使わない', () => {
    expect(why({ quirk: EITHER, tactic: 'senko', place: 4, over: { pace: 'high' } }).hold).toBe(0);
  });
});

/** 疲れて、調子が悪くて負けたわけ。 */
const tired = (more: ReasonMore): PlaceReason => why({ quirk: EITHER, tactic: 'jizai', place: 4, more: { tired: -0.16, ...more } });

describe('今日の出来', () => {
  it('出来事があった日は、よかったものに入る。いい練習や大化けの日は、疲れを悪かったものに入れない', () => {
    for (const event of ['practice', 'bake'] as const) {
      const { parts } = why({ quirk: EITHER, tactic: 'jizai', place: 2, more: { tired: -0.1, event } });
      expect(parts.good).toContain(event);
      expect(parts.bad).not.toContain('tired');
    }
    expect(why({ quirk: EITHER, tactic: 'jizai', place: 2, more: { tired: -0.1 } }).parts.bad).toContain('tired');
  });
  it('疲れのせいで負けたら、まだ残っているかで、次の一手がちがう（版33。D447）', () => {
    expect(tired({}).fact).toBe(FACT.tired);
    expect(tired({}).tip).toEqual({ text: TIP.rest });
    expect(tired({ stillTired: true }).tip).toEqual({ text: TIP.recover });
    expect(tired({ stillTired: false }).tip).toEqual({ text: TIP.rested });
  });
});
