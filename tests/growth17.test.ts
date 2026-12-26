/**
 * 成長の型ごとの山（決まりの版17。D395。持ち主の「早熟は6戦目、ふつうは10戦目、晩成は14戦目にピーク」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { growthSpec, type GrowthType } from '../src/core/duckgrowth.ts';
import {
  advance,
  dayRaceCap,
  growthOf,
  kamoCupOnly,
  maidenLimit,
  newCareer,
  pastPeak,
  type Career,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';
import { pageHtml } from '../src/web/duck/pages.ts';

const V17 = rulesFrom(17);
const BEFORE = dayBeforeRules(17);
/** 型のカモを探す鍵の数。 */
const KEYS = 200;
/** 型ごとの、いちばん強い戦目。 */
const BEST_RACE: Record<GrowthType, number> = { soujuku: 6, futsu: 10, bansei: 14 };
const TYPES = ['soujuku', 'futsu', 'bansei'] as const;

/** そのクラスの1戦の記録（休ませるので、調教では伸びない）。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });
/** その日の、その型のカモ（L のクラス）。 */
function duckOf(date: string, type: GrowthType): Career {
  for (let k = 0; k < KEYS; k++) {
    const c = newCareer(date, `growth-${String(k)}`);
    if (growthOf(c) === type) return { ...c, stage: 'yosen' };
  }
  throw new Error(`${type} のカモがいない`);
}
/** 3着で n 戦走らせたカモ。 */
function after(c: Career, n: number): Career {
  let duck = c;
  for (let k = 0; k < n; k++) duck = advance(duck, rec('yosen', 3));
  return duck;
}
/** その日の、G1 を勝ちつづけて runs 戦走った早熟のカモ。 */
const won = (date: string, runs = 9): Career => ({ ...duckOf(date, 'soujuku'), stage: 'kessho', races: Array.from({ length: runs }, () => rec('kessho', 1)) });
/** 陸・水・空の合計。 */
const power = (c: Career): number => c.ability.run + c.ability.swim + c.ability.fly;

describe('成長の型の山（版17。D395）', () => {
  it('版17は 12/28 の卵から', () => {
    expect(V17).toBe('2026-12-28');
    expect(rulesFor(V17)).toBeGreaterThanOrEqual(17);
  });

  it('早熟は6戦目・ふつうは10戦目・晩成は14戦目まで衰えず、走り終えると衰えはじめる', () => {
    for (const type of TYPES) {
      const c = duckOf(V17, type);
      const best = BEST_RACE[type];
      expect(power(after(c, best - 1))).toBeCloseTo(power(c));
      expect(power(after(c, best))).toBeLessThan(power(c));
    }
  });

  it('早熟ほど、生まれつき強く、衰えるのも早い', () => {
    const [s, f, b] = TYPES.map((type) => growthSpec(17, type));
    expect(s!.born).toBeGreaterThan(f!.born);
    expect(f!.born).toBeGreaterThan(b!.born);
    expect(s!.decline).toBeGreaterThan(f!.decline);
    expect(f!.decline).toBeGreaterThan(b!.decline);
  });

  it('前の日までの卵の数は変えない', () => {
    expect(growthSpec(16, 'soujuku')).toEqual({ born: 0.8, grow: 0.8, peak: 4, life: 8, maiden: 7, decline: 0.3 });
    expect(growthSpec(16, 'futsu')).toEqual({ born: 0.3, grow: 1, peak: 7, life: 11, maiden: 8, decline: 0.3 });
    expect(growthSpec(16, 'bansei')).toEqual({ born: -0.6, grow: 1.5, peak: 10, life: 15, maiden: 9, decline: 0.3 });
    expect(growthSpec(2, 'bansei')).toMatchObject({ born: -0.8, maiden: 7 });
    expect(maidenLimit(duckOf(V17, 'bansei'))).toBe(9);
  });

  it('G1 を勝った早熟は、8戦をこえても、KAMO CUP のほかのレースを選べる（前の日までは KAMO CUP だけ）', () => {
    expect(kamoCupOnly(won(V17))).toBe(false);
    expect(kamoCupOnly(won(BEFORE))).toBe(true);
  });

  it('出走権があれば、1日の最後の1戦は KAMO CUP のために残る（出ないまま、戦数の上限で引退しない）', () => {
    const cap = dayRaceCap(V17);
    expect(kamoCupOnly(won(V17, cap - 2))).toBe(false);
    expect(kamoCupOnly(won(V17, cap - 1))).toBe(true);
  });

  it('「体が重そう」は、山のレースを走り終えてから', () => {
    const c = duckOf(V17, 'soujuku');
    expect(pastPeak(c, 5)).toBe(false);
    expect(pastPeak(c, 6)).toBe(true);
  });

  it('遊び方に、型ごとのいちばん強い戦目を書く（版17の日から）', () => {
    for (const en of [false, true]) {
      const line = en ? 'strongest around race 6' : '早熟は6戦目';
      expect(pageHtml('how', '', '', en, V17)).toContain(line);
      expect(pageHtml('how', '', '', en, BEFORE)).not.toContain(line);
    }
  });
});
