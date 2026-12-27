/**
 * うれしい裏切り（決まりの版26。D418。持ち主の「人の期待を上回ることが発生すると、ゲームっておもしろくなる」「たまには裏切りがあっていい」）のテスト。
 * 覚醒・大化け・びっくり卵。どれも予告なしで、上にだけ外れる。
 */
import { describe, expect, it } from 'vitest';
import { cpuSumsFor } from '../src/core/duckcpusum.ts';
import { SECTIONS } from '../src/core/duckcourse.ts';
import { planCards, planChoices, type PlanCard } from '../src/core/duckplan.ts';
import { advance, growthOf, hasKamoCupTicket, newCareer, practiceOf, simulateRace, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, rulesOf, WONDER_RULES } from '../src/core/duckrules.ts';
import { careerStats } from '../src/core/ducktitlestats.ts';
import { playTurn, prepareTurn, type TurnChoice, type TurnOutcome } from '../src/core/duckturn.ts';
import { AWAKE, awakens, BAKE, bakesIn, isSurprise, SURPRISE, withoutWorry } from '../src/core/duckwonder.ts';
import type { NestEgg } from '../src/core/ducknest.ts';
import { replayTurns } from '../src/server/kamo.ts';

const DAY = rulesFrom(WONDER_RULES);
const OLD_DAY = dayBeforeRules(WONDER_RULES);
/** 起きる割合を数えるときの、カモの数。 */
const DUCKS = 3000;
/** 割合のずれを許す幅。 */
const NEAR = 0.03;

/** 1戦の記録。 */
const rec = (place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage: 'yosen', place, training: 'run', splits: [], plan: 'drill', ...more });
/** その着順で走ってきた、k 番目のカモ。 */
const duck = (k: number, places: readonly number[], day = DAY): Career => ({
  ...newCareer(day, `wonder-${String(k)}`),
  stage: 'yosen',
  races: places.map((p) => rec(p)),
});
/** その着順で走ってきたカモのうち、test に合う割合。 */
const share = (places: readonly number[], test: (c: Career) => boolean, day = DAY): number =>
  Array.from({ length: DUCKS }, (_, k) => duck(k, places, day)).filter((c) => test(c)).length / DUCKS;
/** 札の手順。 */
const choice = (d: PlanCard, raced: number): TurnChoice => ({
  plan: d.plan,
  option: d.option,
  training: d.training,
  food: d.food,
  ...(raced > 0 ? { tactic: 'jizai' as const } : {}),
});
/** 陸をきたえたら、大化けするカモか。 */
const bakes = (c: Career): boolean => bakesIn(c, { training: 'run' });
/** 1戦おきに「きたえる」で走る手順。 */
function next(c: Career, key: string): TurnChoice {
  const cards = planChoices(c, planCards(c, key, hasKamoCupTicket(c)));
  const drill = c.races.length % 2 === 1 ? cards.find((d) => d.plan === 'drill') : undefined;
  return choice(drill ?? cards[0]!, c.races.length);
}
/** 1戦の前のカモと、その手順と、走った結果。 */
interface Turn {
  before: Career;
  turn: TurnChoice;
  key: string;
  out: TurnOutcome;
  log: TurnChoice[];
}
/** 走らせていって、test に合った戦を count 個さがす。 */
function find(test: (out: TurnOutcome) => boolean, count: number, day = DAY): Turn[] {
  const found: Turn[] = [];
  for (let k = 0; found.length < count && k < DUCKS; k++) {
    const key = `find-${String(k)}`;
    let c = newCareer(day, key);
    const log: TurnChoice[] = [];
    while (c.stage !== 'retired') {
      const turn = next(c, key);
      log.push(turn);
      const out = playTurn(c, key, turn);
      if (test(out)) {
        found.push({ before: c, turn, key, out, log: [...log] });
        break;
      }
      c = out.career;
    }
  }
  return found;
}
/** 最後の1戦の記録。 */
const last = (out: TurnOutcome): RaceRecord => out.career.races.at(-1)!;
const AWOKEN = find((out) => last(out).awake === true, 40);

describe('覚醒（版26）', () => {
  it('3戦目から。負けが続くほど起きやすく、上限がある', () => {
    expect(share([6], awakens)).toBe(0);
    expect(share([1, 1], awakens)).toBeCloseTo(AWAKE.base, 1);
    expect(Math.abs(share([1, 5, 5], awakens) - (AWAKE.base + 2 * AWAKE.perLoss))).toBeLessThan(NEAR);
    expect(Math.abs(share([5, 5, 5, 5, 5, 5], awakens) - AWAKE.max)).toBeLessThan(NEAR);
  });

  it('1羽に1回だけ。前の決まりの卵では起きない', () => {
    const again = (c: Career): boolean => awakens({ ...c, races: [rec(1, { awake: true }), ...c.races] });
    expect(share([5, 5, 5], again)).toBe(0);
    expect(share([5, 5, 5], awakens, OLD_DAY)).toBe(0);
  });

  it('後ろのほうにいるカモが、終盤で一気に伸びて、着順が上がる', () => {
    expect(AWOKEN).toHaveLength(40);
    let gained = 0;
    for (const { before, turn, key, out } of AWOKEN) {
      const { option, field } = prepareTurn(before, key, turn);
      const plain = simulateRace(field, option.seed, option.course, option.weather, false, option.going ?? 'ryo', rulesOf(before));
      gained += plain.order.indexOf(out.me) + 1 - out.place;
      expect(out.result.finish[out.me]!).toBeLessThan(plain.finish[out.me]!);
    }
    expect(gained / AWOKEN.length).toBeGreaterThan(2);
  });

  it('走る前の出走表には、覚醒することが出ない（オッズや画面から分からない）', () => {
    for (const { out } of AWOKEN) expect(out.prep.field.some((x) => x.awake)).toBe(false);
  });

  it('覚醒の実況が出て、そのあとは自分のカモの弱気な実況が出ない', () => {
    for (const { out } of AWOKEN) {
      const from = out.result.effects.find((x) => x.kind === 'awake')!.from;
      const mine = withoutWorry(out.result.events, out.result.effects).filter((event) => event.i === out.me && event.tick >= from);
      expect(mine.some((event) => event.hap === 'awake' && event.tick === from)).toBe(true);
      expect(mine.filter((event) => event.who === 'kitsune' && event.hap === undefined)).toEqual([]);
    }
  });

  it('外すのは画面に出す実況だけで、読みメモの手がかり（性格・気質）は残る', () => {
    const clues = find((out) => {
      const from = out.result.effects.find((x) => x.kind === 'awake')?.from ?? Infinity;
      return out.result.events.some((event) => event.i === out.me && event.tick >= from && event.who === 'kitsune' && event.stat !== undefined);
    }, 1);
    expect(clues).toHaveLength(1);
  });

  it('力は引退まで残る（どの区間も少し上がる）', () => {
    const c = duck(1, [5, 5]);
    const [plain, awoke] = [advance(c, rec(1)), advance(c, rec(1, { awake: true }))];
    for (const s of SECTIONS) expect(awoke.ability[s] - plain.ability[s]).toBeCloseTo(AWAKE.grow, 5);
  });

  it('サーバーが同じ手順から走らせても、同じカモになる', () => {
    const { key, log, out } = AWOKEN[0]!;
    const { career } = replayTurns(key, { date: DAY, eggNo: 0, name: 'テスト', turns: log }, []);
    expect(career.races).toEqual(out.career.races);
    expect(career.ability).toEqual(out.career.ability);
  });
});

describe('大化け（版26）', () => {
  /** 「きたえる」で走ると大化けするカモ。 */
  const lucky = Array.from({ length: DUCKS }, (_, k) => duck(k, [5, 5])).filter((c) => bakes(c));
  /** 大化けしても、伸びが上限（10）で切れない、陸の能力。 */
  const ROOM = 5;
  /** 能力も成長の型も同じで、大化けも突発の出来事も起きないカモ。 */
  const plainTwin = (c: Career): Career => {
    const twins = Array.from({ length: 200 }, (_, k) => ({ ...c, eggNo: k + 1 }));
    return twins.find((x) => growthOf(x) === growthOf(c) && !bakes(x) && practiceOf(x) === null)!;
  };

  it('ときどき起きて、きたえた区間が、ふつうの何倍も伸びる', () => {
    const roomy = share([5, 5], (c) => c.ability.run <= BAKE.below);
    expect(Math.abs(lucky.length / DUCKS - BAKE.chance * roomy)).toBeLessThan(NEAR / 2);
    const quiet = lucky.filter((c) => practiceOf(c) === null && c.ability.run < ROOM);
    expect(quiet.length).toBeGreaterThan(20);
    for (const c of quiet) {
      const { ability, races } = advance(c, rec(5));
      expect(races.at(-1)?.bake).toBe(true);
      expect((ability.run - c.ability.run) / (advance(plainTwin(c), rec(5)).ability.run - c.ability.run)).toBeCloseTo(BAKE.grow, 5);
    }
  });

  it('「きたえる」の札だけ。1戦目と KAMO CUP・前の決まりの卵では起きない', () => {
    for (const c of lucky.slice(0, 20)) {
      expect(advance(c, rec(5, { plan: 'win' })).races.at(-1)?.bake).toBeUndefined();
      expect(advance(c, rec(5, { cup: 0 })).races.at(-1)?.bake).toBeUndefined();
    }
    expect(share([], bakes)).toBe(0);
    expect(share([5, 5], bakes, OLD_DAY)).toBe(0);
  });

  it('もう上限に近い区間では起きない（伸びていないのに「何倍も伸びた」と言わない）', () => {
    for (const c of lucky.slice(0, 20)) {
      const full = { ...c, ability: { ...c.ability, run: BAKE.below + 0.1 } };
      expect(advance(full, rec(5)).races.at(-1)?.bake).toBeUndefined();
    }
  });

  it('会心の調教は、大化けに置きかわって起きない', () => {
    expect(share([5, 5], (c) => advance(c, rec(5)).races.at(-1)?.boost === true)).toBe(0);
    expect(share([5, 5], (c) => advance(c, rec(5)).races.at(-1)?.boost === true, OLD_DAY)).toBeGreaterThan(0);
  });
});

/** 巣の卵。 */
const egg = (id: number, stars: NestEgg['stars'] = 0): NestEgg => ({ id, name: 'モナカ', look: 1, section: 'swim', stars });
/** 生まれつきの能力の合計。 */
const total = (day: string, nest: NestEgg): number => {
  const { ability } = newCareer(day, 'egg-key', 1, { nest });
  return SECTIONS.reduce((sum, s) => sum + ability[s], 0);
};

describe('びっくり卵（版26）', () => {
  const eggs = Array.from({ length: DUCKS }, (_, k) => egg(k));

  it('星のない巣の卵から、ときどき、星つきなみの強さで生まれる', () => {
    const hits = eggs.filter((x) => isSurprise(x, DAY, 1));
    expect(Math.abs(hits.length / DUCKS - SURPRISE.chance)).toBeLessThan(NEAR);
    const hit = hits[0]!;
    const miss = eggs.find((x) => !isSurprise(x, DAY, 1))!;
    expect(total(DAY, hit)).toBeCloseTo(total(DAY, { ...hit, stars: SURPRISE.stars }), 5);
    expect(total(DAY, hit)).toBeGreaterThan(total(DAY, miss));
    // 記録に残る卵の星は、0 のまま（巣の星の数え方は変えない）
    expect(newCareer(DAY, 'egg-key', 1, { nest: hit }).lineage?.nest?.stars).toBe(0);
  });

  it('星のある卵・ふつうの卵・前の決まりの卵では起きない', () => {
    expect(eggs.some((x) => isSurprise({ ...x, stars: 1 }, DAY, 1))).toBe(false);
    expect(isSurprise(undefined, DAY, 1)).toBe(false);
    expect(eggs.some((x) => isSurprise(x, OLD_DAY, 1))).toBe(false);
  });
});

describe('ほかの決まりとの釣り合い（版26）', () => {
  it('G1 の相手だけ、少し強い（起きた分だけ勝ちすぎないように）', () => {
    const [now, old] = [cpuSumsFor(WONDER_RULES)!, cpuSumsFor(WONDER_RULES - 1)!];
    expect(now.kessho).toBeGreaterThan(old.kessho);
    expect({ ...now, kessho: old.kessho }).toEqual(old);
  });

  it('最後の1戦（KAMO DERBY）の相手は、前のまま', () => {
    expect(cpuSumsFor(WONDER_RULES, true)).toEqual(cpuSumsFor(WONDER_RULES - 1));
  });

  it('実績「会心の手ごたえ」は、大化けと覚醒も数える', () => {
    const c = { ...duck(1, []), races: [rec(1, { boost: true }), rec(1, { bake: true }), rec(1, { awake: true }), rec(1)] };
    expect(careerStats([c]).boosts).toBe(3);
  });
});
