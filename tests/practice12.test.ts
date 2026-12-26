/**
 * 調教の突発の出来事（コツの日・併せ鴨）と、大きくしたエサの効き目（版12。D388）のテスト。
 */
import { describe, expect, it } from 'vitest';
import {
  advance,
  foodGrow,
  foodRaceEffect,
  feed,
  growPercent,
  statOf,
  withoutFoodMarks,
  motivationPrep,
  newCareer,
  practiceOf,
  SECTIONS,
  type Career,
  type Food,
  type RaceRecord,
  type Training,
} from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';
import { PRACTICE } from '../src/core/duckpractice.ts';

const V12 = rulesFrom(12);
const V11 = dayBeforeRules(12);
const DUCKS = 400;

/** 4着で走った1戦の記録。 */
const rec = (training: Training, food: Food = 'cider'): RaceRecord => ({ stage: 'maiden', place: 4, training, food, splits: [1, 1, 1] });
/** 1戦だけ走ったカモたち（2戦目の前）。 */
const second = (date: string): Career[] => Array.from({ length: DUCKS }, (_, i) => advance(newCareer(date, `practice-${String(i)}`, 0), rec('rest')));

describe('調教の突発の出来事（D388）', () => {
  it('版11までは起きない。1戦目の前にも起きない', () => {
    expect(second(V11).every((c) => practiceOf(c) === null)).toBe(true);
    expect(practiceOf(newCareer(V12, 'practice-0', 0))).toBeNull();
  });

  it('2戦目の前は必ず起きる。3戦目からは、ときどき（2〜3割）', () => {
    const ducks = second(V12);
    expect(ducks.every((c) => practiceOf(c) !== null)).toBe(true);
    const later = ducks.map((c) => advance(c, rec('rest'))).filter((c) => practiceOf(c) !== null).length / DUCKS;
    expect(later).toBeGreaterThan(0.15);
    expect(later).toBeLessThan(0.35);
  });

  it('コツの日は、いちばん苦手な区間。その区間の調教だけ、一気に伸びる', () => {
    // 伸びかたは1羽ごとにちがう（会心もある）ので、コツの日のカモぜんぶの合計で比べる
    let [weak, others, n] = [0, 0, 0];
    for (const c of second(V12)) {
      const p = practiceOf(c);
      if (p?.kind !== 'kotsu') continue;
      expect(c.ability[p.section]).toBe(Math.min(...SECTIONS.map((s) => c.ability[s])));
      const other = SECTIONS.find((s) => s !== p.section)!;
      const [a, b] = [advance(c, rec(p.section)), advance(c, rec(other))];
      weak += a.ability[p.section] - c.ability[p.section];
      others += b.ability[other] - c.ability[other];
      n++;
      expect(a.races.at(-1)?.practice).toBe('kotsu');
      expect(b.races.at(-1)?.practice).toBeUndefined();
    }
    expect(n).toBeGreaterThan(100);
    expect(weak / n).toBeGreaterThan(0.5);
    expect(weak).toBeGreaterThan(others * 3);
  });

  it('併せ鴨は、どの区間の調教でも伸びる。ひと休みでは何も起きない', () => {
    const c = second(V12).find((x) => practiceOf(x)?.kind === 'awase')!;
    for (const s of SECTIONS) expect(advance(c, rec(s)).races.at(-1)?.practice).toBe('awase');
    expect(advance(c, rec('rest')).races.at(-1)?.practice).toBeUndefined();
    expect(PRACTICE.awaseGrow).toBeLessThan(PRACTICE.kotsuGrow);
  });

  it('KAMO CUP（最後の1戦）では起きない（走ったら引退するので、伸びても使い道がない）', () => {
    const c = second(V12).find((x) => practiceOf(x)?.kind === 'awase')!;
    expect(advance(c, { ...rec('run'), cup: 0 }).races.at(-1)?.practice).toBeUndefined();
  });

  it('同じカモ・同じ戦目なら、いつも同じ（サーバーと画面で同じになる）。会心の調教とは重ならない', () => {
    for (const c of second(V12)) {
      expect(practiceOf(c)).toEqual(practiceOf(structuredClone(c)));
      const last = advance(c, rec('run')).races.at(-1)!;
      expect(last.practice !== undefined && last.boost === true).toBe(false);
    }
  });
});

/** 木の実をあげて走ったとき、陸・水・空がそれぞれ伸びたか。 */
const gains = (date: string, t: Training) => {
  const c = newCareer(date, 'kinomi', 0);
  const after = advance(c, rec(t, 'kinomi'));
  return SECTIONS.map((s) => after.ability[s] - c.ability[s] > 0);
};

describe('エサの効き目（版12。D388）', () => {
  const plain = { ...newCareer(V12, 'food', 0).ability, weight: 0, temper: 0, wits: 0, grit: 0, stamina: 5 };
  /** そのエサで、その1戦だけ変わったところ（調子と、変わった能力の名前）。 */
  const changed = (f: Food, rules = 12): string[] => {
    const { cond, ability } = foodRaceEffect(plain, f, rules);
    const moved = Object.entries(ability).filter(([k, v]) => v !== plain[k as keyof typeof plain]);
    return [...(cond === 0 ? [] : ['cond']), ...moved.map(([k]) => k)];
  };

  it('とくべつなエサは、効くところが1つずつちがう（ワンパターンにしない）', () => {
    expect([changed('cider'), changed('cake'), changed('koori'), changed('hachimitsu')]).toEqual([['fizz'], ['cond'], ['cool'], ['warm']]);
    expect(new Set(changed('donguri'))).toEqual(new Set(['grit', 'stamina', 'temper']));
  });

  it('氷のかけらは調子が下がらず、ケーキは体が重くならない（版11までは前のまま）', () => {
    expect(changed('cake', 11)).toEqual(['cond', 'weight']);
    expect(foodRaceEffect(plain, 'koori', 11).cond).toBeLessThan(0);
    expect(foodRaceEffect(plain, 'koori', 12).cond).toBe(0);
  });

  it('エサのしるしは、ほかの人のレースに出るカモ（ゴースト）には残さない', () => {
    for (const f of ['cider', 'hachimitsu', 'koori'] as const) expect(withoutFoodMarks(foodRaceEffect(plain, f, 12).ability)).toEqual(plain);
  });

  it('食べたときの文が、効き方と食いちがわない（版12は、体が重くならない）', () => {
    for (const f of ['cake', 'hachimitsu'] as const) {
      expect(feed(plain, f, [], 0, 11).text).toMatch(/重そう|食べすぎ/);
      expect(feed(plain, f, [], 0, 12).text).not.toMatch(/重そう|食べすぎ/);
    }
  });

  it('持久力は10より上がらない', () => {
    expect(foodRaceEffect({ ...plain, stamina: 10 }, 'donguri', 12).ability.stamina).toBe(10);
  });

  it('そろう調教の伸びは、版11より大きい', () => {
    expect([foodGrow(V11, 'aona', 'run'), foodGrow(V12, 'aona', 'run')]).toEqual([1.4, 1.6]);
  });

  it('木の実は、ひと休みでも、陸・水・空のぜんぶが伸びる（版11は、調教した区間だけ）', () => {
    expect(gains(V12, 'rest')).toEqual([true, true, true]);
    expect(gains(V11, 'rest')).toEqual([false, false, false]);
  });

  it('おかゆは、どんなに下がったやる気も、ふつうまで戻す（版11は1段だけ）', () => {
    expect(motivationPrep(-2, 'run', null, 'normal', 'okayu', plain, 12).m).toBe(0);
    expect(motivationPrep(-2, 'run', null, 'normal', 'okayu', plain, 11).m).toBe(-1);
  });

  it('はちみつ湯は得意な天気を、氷のかけらは賢さを、そのものは変えない（読む手がかりがうそにならない）', () => {
    expect(statOf(foodRaceEffect(plain, 'koori', 12).ability, 'wits')).toBe(0);
    expect(foodRaceEffect({ ...plain, weather: 'hare' }, 'hachimitsu', 12).ability.weather).toBe('hare');
  });

  it('伸びは「40%UP」の形で書く', () => {
    expect([1.4, 1.5, 2, 0.5].map((x) => growPercent(x))).toEqual(['40%UP', '50%UP', '100%UP', '50%DOWN']);
  });
});
