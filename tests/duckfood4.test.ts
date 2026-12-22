/**
 * エサを4つ増やす（D242）のテスト。持ち主の「餌の種類もうちょっとほしいかも」。
 * 決まりの版3（2026-11-23 の卵）から、無料のとくべつなエサ: どんぐり（いつでも）・はちみつ湯（雨のレースだけ）・氷のかけら（晴れのレースだけ）・木の実（いつでも）。
 * どれも一長一短。版2の日は出ない。
 */
import { describe, expect, it } from 'vitest';
import { feed, foodAvailable, foodRaceEffect, growIn, makeAbility, newCareer, raceOptions, rng, type Ability } from '../src/core/duckrace.ts';
import { validChoice } from '../src/core/duckturn.ts';

const V3 = newCareer('2026-11-23', 'food4');
const V2 = newCareer('2026-11-21', 'food4');
/** 気質がみな 0 の能力（くいしんぼうでない）。 */
const plain: Ability = { ...makeAbility(rng(4), 0), temper: 0, grit: 0, weight: 0, wits: 0, quirk: 'majime', quirk2: 'majime' };

describe('エサを4つ増やす（D242）', () => {
  it('どんぐり・木の実はいつでも、はちみつ湯は雨、氷のかけらは晴れのレースだけ。版2の日は出ない', () => {
    expect(foodAvailable(V3, 'donguri')).toBe(true);
    expect(foodAvailable(V3, 'kinomi')).toBe(true);
    expect(foodAvailable(V3, 'hachimitsu', 'ame')).toBe(true);
    expect(foodAvailable(V3, 'hachimitsu', 'hare')).toBe(false);
    expect(foodAvailable(V3, 'koori', 'hare')).toBe(true);
    expect(foodAvailable(V3, 'koori', 'kaze')).toBe(false);
    for (const f of ['donguri', 'kinomi', 'hachimitsu', 'koori'] as const) expect(foodAvailable(V2, f, f === 'hachimitsu' ? 'ame' : 'hare')).toBe(false);
  });

  it('その1戦だけの効き目: どんぐりは根性が出て出だしがのんびり、はちみつ湯は調子が上がって体が重い、氷のかけらは落ち着くが調子が少し下がる', () => {
    const d = foodRaceEffect(plain, 'donguri', 11);
    expect([d.ability.grit, d.ability.temper]).toEqual([1, -1]);
    const h = foodRaceEffect(plain, 'hachimitsu', 11);
    expect(h.cond).toBeGreaterThan(0);
    expect(h.ability.weight).toBe(1);
    const k = foodRaceEffect(plain, 'koori', 11);
    expect(k.cond).toBeLessThan(0);
    expect(k.ability.temper).toBe(-1);
  });

  it('木の実は調教の伸びが1.5倍。そのかわり、くいしんぼうでも、やる気は上がらない', () => {
    expect(growIn(11, 'kinomi', 'run')).toBe(1.5);
    expect(feed({ ...plain, quirk: 'kuishinbo' }, 'kinomi').mood).toBe('normal');
  });

  it('出走の手順: 晴れのレースに、はちみつ湯は出せない（サーバーでも受け付けない）', () => {
    for (let k = 0; k < 50; k++) {
      const key = `food4-${k}`;
      // 1戦目はその日の天気の1つだけなので、1戦目を走ったあと（3つから選べる）で見る
      const c = { ...newCareer('2026-11-23', key), races: [{ stage: 'maiden' as const, place: 4, training: 'run' as const, splits: [10, 10, 10] }] };
      const i = raceOptions(c, key).findIndex((o) => o.weather !== 'ame');
      if (i < 0) continue;
      expect(validChoice(c, key, { option: i, training: 'run', food: 'hachimitsu' })).toBe(false);
      expect(validChoice(c, key, { option: i, training: 'run', food: 'donguri' })).toBe(true);
      return;
    }
    throw new Error('雨でないレースが見つからない');
  });
});
