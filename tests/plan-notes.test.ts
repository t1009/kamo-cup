/**
 * 札の見せ方を、実際の差に近づける（D429。持ち主の「勝ちに行くときたえるの差が激しすぎませんか？」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { cardGain, planCards, winsMost } from '../src/core/duckplan.ts';
import { newCareer, raceOptions, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { AIM_RULES, dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';
import { readMemo, type Memo } from '../src/core/duckmemo.ts';
import { aimButtonsHtml, goalOf } from '../src/web/duck/goal-view.ts';
import { planCardsHtml } from '../src/web/duck/plan-view.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

const DAY = rulesFrom(AIM_RULES);
const OLD_DAY = dayBeforeRules(AIM_RULES);
const KEY = 'notes-key';
const BEST = '3枚の中で、いちばん勝ちやすい';
const HALF = '疲れて、勝つ見こみは半分くらい';
const BELOW = '疲れて、勝つ見こみは半分以下';
const LITTLE = '疲れて、少し負けやすい';

/** そのクラスの、1戦を走ったカモ。 */
const duck = (stage: Career['stage'], day = DAY): Career => ({
  ...newCareer(day, KEY),
  stage,
  races: [{ stage: 'maiden', place: 2, training: 'run', splits: [] } satisfies RaceRecord],
});
/** まだ何も読めていない読みメモ。 */
const BLANK = readMemo([], 0);
/** 札の HTML（版25からは、きたえる区間のボタンつき。final は最後の1戦の札）。 */
function cardsHtml(c: Career, { chance = false, final = false, memo = BLANK }: { chance?: boolean; final?: boolean; memo?: Memo } = {}): string {
  const cards = planCards(c, KEY, final);
  const best = winsMost(cards, memo);
  const parts = cards.map((card) => ({ card, gain: cardGain(c, card), best, head: '', course: '', fit: '', favorite: '', risk: '' }));
  return planCardsHtml(parts, chance ? { kind: 'kotsu', section: 'run' } : null, null, final ? null : goalOf(c, memo));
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
    expect(bars(aimButtonsHtml(goalOf(duck('maiden'), readMemo([], 0))!, { kind: 'kotsu', section: 'run' }))).toEqual([4, 2, 2]);
  });
  it('版24まで: きたえるは 2.5倍なので3本、チャンスは5本のまま', () => {
    expect(bars(cardHtml(cardsHtml(duck('maiden', OLD_DAY)), 'drill'))).toEqual([3]);
    expect(bars(cardHtml(cardsHtml(duck('maiden', OLD_DAY), { chance: true }), 'drill'))).toEqual([5]);
  });
});

describe('札の引きかえのひとこと（D429）', () => {
  it('勝ちにいくに「いちばん勝ちやすい」、きたえるに勝つ見こみ（測った勝率の割合で「半分くらい」か「半分以下」）', () => {
    const expected = [
      [DAY, 'maiden', HALF],
      [DAY, 'yosen', HALF],
      [DAY, 'junkessho', BELOW],
      [OLD_DAY, 'maiden', HALF],
      [OLD_DAY, 'yosen', BELOW],
      [OLD_DAY, 'junkessho', BELOW],
    ] as const;
    for (const [day, stage, note] of expected) {
      const html = cardsHtml(duck(stage, day));
      expect(cardHtml(html, 'win')).toContain(BEST);
      expect(cardHtml(html, 'drill')).toContain(note);
      expect(cardHtml(html, 'up')).not.toContain(BEST);
    }
  });
  it('G1 のクラスでは、版25からは差が小さいので「少し負けやすい」。版24までは半分くらい', () => {
    expect(cardHtml(cardsHtml(duck('kessho')), 'drill')).toContain(LITTLE);
    expect(cardHtml(cardsHtml(duck('kessho', OLD_DAY)), 'drill')).toContain(HALF);
  });
  it('「勝ちにいく」だけコースの合い方が悪いときは、いちばんと言わない（勝率に差がなくなる）', () => {
    const c = duck('kessho');
    const [win, ...others] = planCards(c, KEY);
    const goodAt = (good: string): Memo => {
      const grade = (section: string) => ({ ...BLANK.sections.run, grade: section === good ? ('◎' as const) : ('△' as const) });
      return { ...BLANK, sections: { run: grade('run'), swim: grade('swim'), fly: grade('fly') } };
    };
    const kinds = (card: typeof win): string[] => card!.race.course.segments.map((x) => x.kind);
    const only = (['run', 'swim', 'fly'] as const).find((s) => !kinds(win).includes(s) && others.some((card) => kinds(card).includes(s)))!;
    expect(only).toBeDefined();
    expect(cardsHtml(c, { memo: goodAt(only) })).not.toContain(BEST);
    expect(cardsHtml(c)).toContain(BEST);
  });
  it('最後の1戦（札が1枚）では「3枚の中で」と言わない', () => {
    const final = { ...duck('kessho'), races: [{ stage: 'kessho', place: 1, training: 'run', splits: [] } satisfies RaceRecord] };
    expect(raceOptions(final, KEY)[0]!.cup).toBeDefined();
    expect(cardsHtml(final, { final: true })).toContain('data-plan="win"');
    expect(cardsHtml(final, { final: true })).not.toContain(BEST);
  });
  it('英語もある', () => {
    for (const text of [BEST, HALF, BELOW, LITTLE]) expect(toEnglish(text), text).not.toBe(text);
  });
});
