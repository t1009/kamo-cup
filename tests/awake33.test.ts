/**
 * 覚醒した1戦では、かならず能力が上がること（決まりの版33。D448。持ち主の「覚醒したら、ちょっとだけステータスを上げるように」）。
 * 版32までは、衰えはじめたカモが覚醒すると、同じ1戦の衰えと打ち消し合って、上がらないか、下がっていた。
 */
import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../src/core/duckcourse.ts';
import { advance, newCareer, pastPeak, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { AWAKE } from '../src/core/duckwonder.ts';
import { growthNews } from '../src/web/duck/practice-view.ts';
import { sectionGrowth } from '../src/web/duck/wonder-view.ts';

const DAY = rulesFrom(TIRED_RULES);
/** どの成長の型でも、もう衰えはじめている戦数。 */
const RACES = 16;

/** 勝ちにいって4着だった1戦の記録（クラスは変わらない）。 */
const race = (more: Partial<RaceRecord> = {}): RaceRecord => ({ stage: 'yosen', place: 4, training: 'run', splits: [], plan: 'win', ...more });
/** 衰えはじめた、L のカモ。どの区間にも、伸びしろがある。 */
function aged(day = DAY): Career {
  const c = newCareer(day, 'awake-aged');
  return {
    ...c,
    stage: 'yosen',
    ability: { ...c.ability, run: 5, swim: 5, fly: 5 },
    races: Array.from({ length: RACES }, (_, k) => race({ place: k % 2 === 0 ? 2 : 4 })),
  };
}
/** 覚醒した1戦のあとの、区間ごとに上がった分。 */
const awoken = (c: Career): Record<string, number> => sectionGrowth(c, advance(c, race({ awake: true })));

describe('覚醒した力（D448）', () => {
  it('衰えはじめたカモでも、覚醒した1戦では衰えず、どの区間も上がる', () => {
    expect(pastPeak(aged(), RACES)).toBe(true);
    for (const s of SECTIONS) expect(awoken(aged())[s]).toBeGreaterThanOrEqual(AWAKE.grow - 1e-9);
  });

  it('覚醒しない1戦では、いままでどおり衰える', () => {
    expect(sectionGrowth(aged(), advance(aged(), race())).swim).toBeLessThan(0);
  });

  it('版32までの卵の能力は、変えない', () => {
    const old = aged(dayBeforeRules(TIRED_RULES));
    const [awake, plain] = [awoken(old), sectionGrowth(old, advance(old, race()))];
    for (const s of SECTIONS) expect(awake[s]! - plain[s]).toBeCloseTo(AWAKE.grow);
    expect(awake.swim).toBeLessThanOrEqual(0);
  });

  it('結果の知らせのメーターは、本当に上がった区間だけに出る', () => {
    /** 知らせに出た区間。 */
    const shown = (before: Career): string[] => {
      const after = advance(before, race({ awake: true }));
      const html = growthNews(after.races.at(-1), false, TIRED_RULES, sectionGrowth(before, after));
      return [...html.matchAll(/data-awake-grow="(\w+)"/g)].map((x) => x[1]!);
    };
    expect(shown(aged())).toEqual(['run', 'swim', 'fly']);
    expect(shown({ ...aged(), ability: { ...aged().ability, swim: 10 } })).toEqual(['run', 'fly']);
    expect(shown(aged(dayBeforeRules(TIRED_RULES)))).not.toContain('swim');
  });
});
