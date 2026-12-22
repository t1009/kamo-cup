/**
 * とくべつなエサ（D158）のテスト: 選べるとき・一長一短の効き方。
 * pt のエサ（特上ごちそう・プロテイン）は D207 で画面とサーバーから外したが、前に残した手順を再現するため core には残るので、その効き方も確かめる。
 */
import { describe, expect, it } from 'vitest';
import { foodAvailable, foodRaceEffect, grow, growIn, motivationPrep, newCareer, statOf, type Career } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';

/** テスト用の、名前つきの新しい卵。 */
const base = (): Career => ({ ...newCareer('2026-11-13', 'f1'), name: 'ガー子' });

describe('とくべつなエサ（D158）', () => {
  it('選べるとき: サイダーはいつでも・おかゆはやる気が下がっているとき・ケーキは勝ったあと・pt のエサは今日の卵で1日1つ', () => {
    const c = base();
    expect(foodAvailable(c, 'cider')).toBe(true);
    expect(foodAvailable(c, 'okayu')).toBe(false);
    expect(foodAvailable({ ...c, motivation: -1 }, 'okayu')).toBe(true);
    expect(foodAvailable(c, 'cake')).toBe(false);
    const won = playTurn(c, 'f1', { option: 0, training: 'run', food: 'pan' }).career;
    expect(foodAvailable({ ...won, races: [{ ...won.races[0]!, place: 1 }] }, 'cake')).toBe(true);
    expect(foodAvailable(c, 'gochiso')).toBe(true);
    expect(foodAvailable({ ...c, eggNo: 1 }, 'gochiso')).toBe(false);
    const used = playTurn(c, 'f1', { option: 0, training: 'run', food: 'gochiso' }).career;
    expect(foodAvailable(used, 'protein')).toBe(false);
  });

  it('一長一短: サイダーは伸びが半分、プロテインは3倍でその日は調子が下がる。ケーキは重く、ごちそうは気が強くなる', () => {
    const a = base().ability;
    expect(grow(a, 'run', growIn(11, 'cider', 'run')).run - a.run).toBeCloseTo((grow(a, 'run').run - a.run) / 2);
    expect(grow(a, 'run', growIn(11, 'protein', 'run')).run - a.run).toBeCloseTo((grow(a, 'run').run - a.run) * 3);
    expect(foodRaceEffect(a, 'protein', 11).cond).toBeLessThan(0);
    const cake = foodRaceEffect({ ...a, weight: 0 }, 'cake', 11);
    expect(statOf(cake.ability, 'weight')).toBe(1);
    expect(cake.cond).toBeGreaterThan(0);
    expect(statOf(foodRaceEffect({ ...a, temper: 2 }, 'gochiso', 11).ability, 'temper')).toBe(2);
  });

  it('やる気: サイダーで上がる（お調子者はもっと・まじめは上がらない）。プロテインはやる気を変えない', () => {
    const a = base().ability;
    const plain = { ...a, quirk: 'nebosuke' as const, quirk2: undefined };
    expect(motivationPrep(0, 'run', null, 'normal', 'cider', plain).m).toBe(1);
    expect(motivationPrep(0, 'run', null, 'normal', 'cider', { ...plain, quirk: 'ochoshi' }).m).toBe(2);
    expect(motivationPrep(0, 'run', null, 'normal', 'cider', { ...plain, quirk: 'majime' }).m).toBe(0);
    expect(motivationPrep(0, 'run', null, 'normal', 'protein', plain).m).toBe(0);
    // すねたときは、とくべつなエサの効きもない
    expect(motivationPrep(0, 'run', null, 'sulk', 'cider', plain).m).toBe(-1);
  });
});
