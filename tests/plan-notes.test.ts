/**
 * 札の見せ方を、実際の差に近づける（D429。持ち主の「勝ちに行くときたえるの差が激しすぎませんか？」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { cardGain, planCards } from '../src/core/duckplan.ts';
import type { Practice } from '../src/core/duckpractice.ts';
import { newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { AIM_RULES, dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';
import { aimButtonsHtml, goalOf } from '../src/web/duck/goal-view.ts';
import { planCardsHtml, splitRisks } from '../src/web/duck/plan-view.ts';

const DAY = rulesFrom(AIM_RULES);
const OLD_DAY = dayBeforeRules(AIM_RULES);
const KEY = 'notes-key';

/** そのクラスの、1戦を走ったカモ。 */
const duck = (stage: Career['stage'], day = DAY): Career => ({
  ...newCareer(day, KEY),
  stage,
  races: [{ stage: 'maiden', place: 2, training: 'run', splits: [] } satisfies RaceRecord],
});
/** 札の HTML（版25からは、きたえる区間のボタンつき）。 */
function cardsHtml(c: Career, chance = false): string {
  const parts = planCards(c, KEY).map((card) => ({ card, gain: cardGain(c, card), head: '', course: '', favorite: '', risk: '' }));
  return planCardsHtml(parts, chance ? { kind: 'kotsu', section: 'run' } : null, goalOf(c));
}
/** 札 plan の HTML。 */
const cardHtml = (html: string, plan: string): string => html.split('data-plan="').find((x) => x.startsWith(plan)) ?? '';
/** 伸びの棒の数。 */
const bars = (html: string): number[] => [...html.matchAll(/data-grow="(\d)"/g)].map((found) => Number(found[1]));

describe('伸びの棒は、実際の倍率から（D429）', () => {
  it('版25から: 勝ちにいく1本・きたえる2本（1.75倍）・チャンス4本（3.5倍）', () => {
    const html = cardsHtml(duck('maiden'));
    expect(bars(cardHtml(html, 'win'))).toEqual([1]);
    expect(bars(cardHtml(html, 'drill'))).toEqual([2, 2, 2]);
    expect(bars(aimButtonsHtml({ kind: 'kotsu', section: 'run' }, null))).toEqual([4, 2, 2]);
  });
  it('版24まで: きたえるは 2.5倍なので3本、チャンスは5本のまま', () => {
    expect(bars(cardHtml(cardsHtml(duck('maiden', OLD_DAY)), 'drill'))).toEqual([3]);
    expect(bars(cardHtml(cardsHtml(duck('maiden', OLD_DAY), true), 'drill'))).toEqual([5]);
  });
});

describe('札の高さをそろえる（D441）', () => {
  it('「〇着以下なら引退」は、多くの札で同じ文を上に1つだけ出し、ちがう札にだけ残す', () => {
    expect(splitRisks(['A', 'A', 'A'])).toEqual({ warn: 'A', own: ['', '', ''] });
    expect(splitRisks(['A', 'A', 'B'])).toEqual({ warn: 'A', own: ['', '', 'B'] });
    expect(splitRisks(['A'])).toEqual({ warn: 'A', own: [''] });
  });
  it('心配のない札が1枚でもあるか、どの文も多くないときは、まとめない', () => {
    expect(splitRisks(['A', 'A', ''])).toEqual({ warn: '', own: ['A', 'A', ''] });
    expect(splitRisks(['A', 'B', 'C'])).toEqual({ warn: '', own: ['A', 'B', 'C'] });
    expect(splitRisks(['', '', ''])).toEqual({ warn: '', own: ['', '', ''] });
    expect(splitRisks([])).toEqual({ warn: '', own: [] });
  });
  it('先輩と練習する日は、きたえるの札の頭に「チャンス」が1つ。コツの日は、その区間のボタンに1つ', () => {
    const c = duck('yosen');
    const card = planCards(c, KEY).find((x) => x.plan === 'drill')!;
    const part = { card, gain: cardGain(c, card), head: '', course: '', favorite: '', risk: '' };
    /** 札の中の「チャンス」。 */
    const chances = (event: Practice): string[] => planCardsHtml([part], event, goalOf(c)).match(/data-chance="\w+"/g) ?? [];
    expect(chances({ kind: 'awase', pick: 0 })).toEqual(['data-chance="awase"']);
    expect(chances({ kind: 'kotsu', section: 'run' })).toEqual(['data-chance="kotsu"']);
  });
  it('強敵のいる G1 の札にも、伸びる区間とメーターが残る', () => {
    const c = duck('kessho');
    const card = planCards(c, KEY).find((x) => x.plan === 'up')!;
    const html = planCardsHtml([{ card, gain: cardGain(c, card), head: '', course: '', favorite: '<i>強敵</i>', risk: '' }], null);
    expect(html).toContain('<i>強敵</i>');
    expect(html).toContain('data-grow');
  });
});
