/**
 * いちばん速かった区間を、着順のわけで言う（D460 の4周目。src/core/duckreason.ts）のテスト。
 * 辛口レビューの「空の区間は12羽中いちばん速いのに、『相手のほうが、力が上だった』の一行」「G1 の勝ちも『今日は出来のよさで勝てた』で、デビュー戦と一字一句同じ」。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, raceOptions, rulesOf } from '../src/core/duckrace.ts';
import { placeReason } from '../src/core/duckreason.ts';
import { FACT, STORY } from '../src/core/duckreasonwords.ts';
import { playTurn } from '../src/core/duckturn.ts';

/** me 番目のカモだけがいちばん速かった区間の数（走らない区間は 0 秒なので、数えない）。 */
const fastestCount = (table: readonly (readonly number[])[], me: number): number =>
  table[me]!.filter((sec, k) => sec > 0 && table.every((row, i) => i === me || row[k]! > sec)).length;

/** 何羽ものデビュー戦の、わけ・着順・いちばん速かった区間の数。 */
function debuts(): { fact: string; words: object; place: number; best: number }[] {
  return Array.from({ length: 160 }, (_, k) => {
    const key = `best${String(k)}`;
    const c = newCareer('2027-01-02', key);
    const { result, me, place, prep } = playTurn(c, key, { option: k % raceOptions(c, key).length, training: 'rest', food: 'pan' });
    const { option, field } = prep;
    const { fact, words } = placeReason(field, result, me, option.course, option.weather, null, { seed: k, rules: rulesOf(c) });
    return { fact, words, place, best: fastestCount(result.table, me) };
  });
}

describe('いちばん速かった区間', () => {
  const races = debuts();
  it('負けた日も、いちばん速かった区間があれば、ほめる', () => {
    const praised = races.filter(({ fact }) => fact === STORY.lostBest);
    expect(praised.length).toBeGreaterThan(0);
    expect(praised.every(({ place, best, words }) => place > 1 && best > 0 && 's' in words)).toBe(true);
    expect(races.some(({ fact, best }) => fact === FACT.lackPower && best === 1)).toBe(false);
  });
  it('「出来のよさで勝てた」と言うのは、決め手の区間がないときだけ', () => {
    const won = races.filter(({ place }) => place === 1);
    expect(won.some(({ fact }) => fact === STORY.wonBest)).toBe(true);
    expect(won.some(({ fact, best }) => fact === FACT.winForm && best === 1)).toBe(false);
  });
});
