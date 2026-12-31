/**
 * 札の字を減らす（D454。レビューの「＋空と5本の棒は、見た札ではいつも同じで、勝ちやすさの目盛りとまぎれる」「崖っぷちなのに『苦手をきたえよう』」）。
 */
import { describe, expect, it } from 'vitest';
import type { PlanCard } from '../src/core/duckplan.ts';
import type { Plan } from '../src/core/duckplanrules.ts';
import { g1CourseOf, POLISH } from '../src/core/duckgoal.ts';
import { goalNoteHtml, type Goal } from '../src/web/duck/goal-view.ts';
import { planCardsHtml, type CardParts } from '../src/web/duck/plan-view.ts';
import { tiredNote } from '../src/web/duck/tired-view.ts';

/** 今日の G1（仕上げ n）。 */
const goal = (polish: number): Goal => ({ course: g1CourseOf('2027-01-02'), polish, show: true, daily: true, tries: null });
/** 札1枚に出す部品。 */
const parts = (plan: Plan, more: Partial<CardParts> = {}): CardParts => ({
  card: { plan, race: { grade: 'yosen' }, training: 'swim' } as unknown as PlanCard,
  gain: { to: null, left: null, within: null, run: null, ticket: null, star: null, prize: null },
  head: '',
  course: '',
  favorite: '',
  risk: '',
  ...more,
});

describe('伸びる区間', () => {
  it.each(['win', 'up'] as const)('%s: いつも同じ伸びなので、棒を出さず、文で言う', (plan) => {
    const html = planCardsHtml([parts(plan)], null, goal(0));
    expect(html).toContain('水が伸びる');
    expect(html).not.toContain('nobi-');
  });
  it('チャンスの日は、大きく伸びると言う', () => {
    expect(planCardsHtml([parts('win', { told: true })], null, goal(0))).toContain('水が大きく伸びる');
  });
  it('「きたえる」のボタンの棒は残す（チャンスの日に、段がちがう）', () => {
    expect(planCardsHtml([parts('drill')], null, goal(0)).match(/data-grow="\d"/g)).toHaveLength(3);
  });
});

describe('札の下の、仕上げの説明', () => {
  it('仕上げが3つそろったら、説明をしまう', () => {
    expect(goalNoteHtml(goal(0))).toContain('G1 で速くなる');
    expect(goalNoteHtml(goal(POLISH.max))).toBe('');
  });
});

describe('疲れのひとこと', () => {
  it('疲れている日は、「きたえる」の札にも、もっと疲れることを言う', () => {
    expect(tiredNote('drill', 2)).toBe('もっと疲れる');
    expect(tiredNote('drill', 0)).toBe('');
    expect(planCardsHtml([parts('drill', { fatigue: 2 })], null, goal(0))).toContain('もっと疲れる');
  });
});
