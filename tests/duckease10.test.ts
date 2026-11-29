/**
 * はじめの数戦を勝ちやすく（版10。D344。持ち主の「勝てなさすぎるとか？」）のテスト。
 * 本番では、1回も勝てなかった人（1戦・1戦・3戦）がそのままやめ、勝ち上がった人だけが長く遊んでいた。
 * 「おまかせ」で走ると、1戦目に勝つのは13%・3戦目までに勝つのは39%だった（6羽立てで1着だけが上がれる）。
 * - 版10は 2026-11-30 の卵から
 * - その日の1羽目の卵（みんなと同じ出走表）の、未勝利戦の最初の3戦だけ、CPU の調子を下げる（ほかの人のカモ・2羽目からの卵・格上挑戦・4戦目からは前のまま）
 * - 「おまかせ」で、1戦目に勝つのが3〜4割、3戦目までに勝つのが7割ほど
 */
import { describe, expect, it } from 'vitest';
import { BASE_FOODS, FOOD_SECTION, newCareer, nextField, raceOptions, rulesFor, type BaseFood, type Career } from '../src/core/duckrace.ts';
import { EASE_RACES, beginnerEase } from '../src/core/duckease.ts';
import { recommendedTraining } from '../src/core/duckmemo.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

const V9 = '2026-11-29';
const V10 = '2026-11-30';

/** 画面の「おまかせ」と同じ選び方（いちばん上のレース・いちばん長い区間の調教・その区間のエサ。同じエサが3回続かないように）。 */
function autoChoice(c: Career, key: string): TurnChoice {
  const o = raceOptions(c, key)[0]!;
  let top = o.course.segments[0]!;
  for (const g of o.course.segments) if (g.len > top.len) top = g;
  const longest = top.kind;
  const foods = c.races.map((r) => r.food);
  const streak = (f: BaseFood) => {
    let n = 0;
    for (let k = foods.length - 1; k >= 0 && foods[k] === f; k--) n++;
    return n;
  };
  const food = BASE_FOODS.find((x) => FOOD_SECTION[x] === longest && streak(x) < 2) ?? BASE_FOODS.find((x) => streak(x) === 0)!;
  return { option: 0, training: recommendedTraining(o.course) ?? longest, food };
}

/** 7日分の卵の日（日によって卵とコースが違い、勝ちやすさも変わるので、ならして見る）。 */
const weekFrom = (day: string) => Array.from({ length: 7 }, (_, k) => new Date(Date.parse(`${day}T00:00:00Z`) + k * 86_400e3).toISOString().slice(0, 10));

/** 「おまかせ」で、日ごとに n 羽を走らせ、1戦目に勝つ割合と、3戦目までに1回勝つ割合。 */
function winRates(dates: readonly string[], n: number): { first: number; byThird: number } {
  let first = 0;
  let byThird = 0;
  for (const date of dates)
    for (let k = 0; k < n; k++) {
      const key = `ease:${date}:${k}`;
      let c: Career = { ...newCareer(date, key), name: 'テスト' };
      for (let race = 0; race < EASE_RACES && c.stage === 'maiden'; race++) {
        c = playTurn(c, key, autoChoice(c, key)).career;
        if (c.races.at(-1)!.place !== 1) continue;
        if (race === 0) first++;
        byThird++;
        break;
      }
    }
  return { first: first / (n * dates.length), byThird: byThird / (n * dates.length) };
}

describe('はじめの数戦を勝ちやすく（版10。D344）', () => {
  it('版10は 2026-11-30 の卵から', () => {
    expect(rulesFor(V9)).toBe(9);
    expect(rulesFor(V10)).toBe(10);
  });

  it('その日の1羽目の、未勝利戦の最初の3戦だけ', () => {
    const c = newCareer(V10, 'p');
    expect(EASE_RACES).toBe(3);
    expect(beginnerEase(c, 'maiden')).toBeGreaterThan(0);
    expect(beginnerEase(newCareer(V9, 'p'), 'maiden')).toBe(0);
    expect(beginnerEase(newCareer(V10, 'p', 1), 'maiden')).toBe(0);
    expect(beginnerEase(c, 'yosen')).toBe(0);
    // 3戦負けたあとの4戦目からは前のまま
    let lost: Career = { ...c, name: 'テスト' };
    while (lost.races.length < EASE_RACES) lost = { ...lost, races: [...lost.races, ...playTurn(lost, 'p', autoChoice(lost, 'p')).career.races.slice(-1)] };
    expect(beginnerEase(lost, 'maiden')).toBe(0);
  });

  it('下がるのは CPU の調子だけ（ほかの人のカモは前のまま）', () => {
    const c = newCareer(V10, 'p');
    const o = raceOptions(c, 'p')[0]!;
    const rival = { name: 'ほかの人', ability: c.ability, cond: 0.01, look: 1, tactic: 'jizai' as const, owner: 'たぬき' };
    const eased = nextField(c, 'p', 'run', o, 0, 'jizai', [rival]).field;
    const before = nextField({ ...c, date: V9 }, 'p', 'run', { ...o }, 0, 'jizai', [rival]).field;
    expect(eased.find((entry) => entry.name === 'ほかの人')!.cond).toBeCloseTo(0.01, 9);
    expect(eased.find((entry) => entry.isPlayer)!.cond).toBeCloseTo(before.find((entry) => entry.isPlayer)!.cond, 9);
    const cpu = eased.filter((entry) => !entry.isPlayer && !entry.owner);
    expect(cpu.length).toBeGreaterThan(0);
    for (const entry of cpu) expect(entry.cond).toBeCloseTo(before.find((b) => b.lane === entry.lane)!.cond - beginnerEase(c, 'maiden'), 9);
  });

  it('「おまかせ」で、1戦目に勝つのが3〜4割、3戦目までに勝つのが7割ほど（11/29 までの卵は2割未満のまま）', () => {
    const v10 = winRates(weekFrom(V10), 100);
    expect(v10.first).toBeGreaterThanOrEqual(0.3);
    expect(v10.first).toBeLessThanOrEqual(0.45);
    expect(v10.byThird).toBeGreaterThanOrEqual(0.65);
    expect(v10.byThird).toBeLessThanOrEqual(0.8);
    expect(winRates(weekFrom('2026-11-23'), 100).first).toBeLessThan(0.2);
  }, 300_000);
});
