/**
 * 出走前に出すエサの札（D388。持ち主の「使わない餌が出るのがどうなんだろな」）のテスト: いつもの3つと、いま使いどきのとくべつなエサだけ（多くて2つ）。
 */
import { describe, expect, it } from 'vitest';
import { shownFoods, type TipContext } from '../src/core/duckpreptip.ts';
import { BASE_FOODS, isBaseFood, newCareer, raceOptions, type Food, type RaceOption } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';

const DATE = rulesFrom(12);
const option: RaceOption = { ...raceOptions(newCareer(DATE, 'food-shown', 0), 'food-shown')[0]!, weather: 'kaze' };
const base: TipContext = { rules: 12, motivation: 1, history: [], loved: new Set(), disliked: new Set(), training: 'run', kuse: [], option, canTactic: true };
/** その日に選べるエサの全部。 */
const all: Food[] = [...BASE_FOODS, 'cider', 'cake', 'okayu', 'donguri', 'hachimitsu', 'koori', 'kinomi'];
/** 出るエサのうち、とくべつなエサだけ。 */
const special = (usable: Food[], context: TipContext): Food[] => [...shownFoods([...BASE_FOODS, ...usable], context)].filter((f) => !isBaseFood(f));

describe('出走前に出すエサ（D388）', () => {
  it('使いどきのとくべつなエサがなければ、いつもの3つだけ', () => {
    expect([...shownFoods([...BASE_FOODS, 'cider', 'donguri', 'kinomi'], base)]).toEqual([...BASE_FOODS]);
  });

  it('勝ったあとのケーキ・雨の日のはちみつ湯・晴れの日の氷のかけらは出す', () => {
    expect(special(['cider', 'cake'], base)).toEqual(['cake']);
    expect(special(['hachimitsu', 'kinomi'], { ...base, option: { ...option, weather: 'ame' } })).toEqual(['hachimitsu']);
    expect(special(['koori', 'kinomi'], { ...base, option: { ...option, weather: 'hare' } })).toEqual(['koori']);
  });

  it('お祝いケーキは、やる気が絶好調でも出す（調子が上がるので。版11までは出さない）', () => {
    expect(special(['cake'], { ...base, motivation: 2 })).toEqual(['cake']);
    expect(special(['cake'], { ...base, rules: 11, motivation: 2 })).toEqual([]);
  });

  it('氷のかけらは、作戦を選べない1戦目には出さない（差し・追い込みに効くエサなので）', () => {
    expect(special(['koori'], { ...base, canTactic: false, option: { ...option, weather: 'hare' } })).toEqual([]);
  });

  it('版11までの氷のかけらは、あげると損なので出さない', () => {
    expect(special(['koori'], { ...base, rules: 11, option: { ...option, weather: 'hare' } })).toEqual([]);
  });

  it('使いどきがいくつあっても、とくべつなエサは2つまで。好物と分かったものは、いつも出す', () => {
    const rainy: TipContext = { ...base, motivation: -1, option: { ...option, weather: 'ame' } };
    expect(special(all, rainy)).toHaveLength(2);
    expect(special(all, { ...rainy, loved: new Set<Food>(['donguri']) })).toContain('donguri');
    expect(special(['donguri'], { ...base, loved: new Set<Food>(['donguri']) })).toEqual(['donguri']);
  });

  it('きらいなとくべつなエサは出さない', () => {
    expect(special(['donguri', 'cake'], { ...base, disliked: new Set<Food>(['donguri']) })).toEqual(['cake']);
  });
});
