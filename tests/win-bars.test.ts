/**
 * 札の「勝ちやすさ」の目盛り（D451）のテスト: 測った勝率の順に並ぶこと・合い方と疲れと仕上げで変わること・札に1本だけ出ること。
 */
import { describe, expect, it } from 'vitest';
import type { Course, Section } from '../src/core/duckcourse.ts';
import { POLISH, g1CourseOf } from '../src/core/duckgoal.ts';
import { cardGain, planCards } from '../src/core/duckplan.ts';
import type { Plan } from '../src/core/duckplanrules.ts';
import { readMemo, type Memo } from '../src/core/duckmemo.ts';
import { newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { FIELD_RULES, rulesFrom, SIDE_RULES, TIRED_RULES } from '../src/core/duckrules.ts';
import { EASY_POWER, USUAL_POWER, WIN_BARS, winBars } from '../src/core/duckwinrate.ts';
import { howPlan } from '../src/web/duck/how-plan.ts';
import { planCardsHtml, type CardParts } from '../src/web/duck/plan-view.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { cardBars } from '../src/web/duck/win-bars.ts';

const DAY = rulesFrom(TIRED_RULES);
const KEY = 'win-bars';
const PLANS: readonly Plan[] = ['win', 'drill', 'up'];
const CLASSES = ['maiden', 'yosen', 'junkessho', 'kessho'] as const;
/** まだ読めていない、ふつうの日。 */
const PLAIN = { fit: null, told: false } as const;

/** 陸・水・空の力が、どれも power のカモにする。 */
const strong = (c: Career, power: number): Career => ({ ...c, ability: { ...c.ability, run: power, swim: power, fly: power } });
/** plans の順に走ってきた、そのクラスのカモ（力は、そのクラスのふつう）。 */
const duck = (stage: (typeof CLASSES)[number], plans: readonly Plan[] = [], day = DAY): Career => ({
  ...strong(newCareer(day, KEY), USUAL_POWER[stage]),
  stage,
  races: plans.map((plan): RaceRecord => ({ stage, place: 5, training: g1CourseOf(day).segments[0]!.kind, splits: [], plan })),
});
/** 3枚の札の目盛り。 */
const barsOf = (c: Career): number[] => PLANS.map((plan) => winBars(c, { plan }, PLAIN));

describe('勝ちやすさの目盛り', () => {
  it('どのクラスでも1〜5で、「勝ちにいく」がいちばん多い', () => {
    for (const stage of CLASSES) {
      const [win, ...others] = barsOf(duck(stage, ['win', 'win', 'win']));
      expect(Math.max(...others)).toBeLessThan(win!);
      expect(Math.min(...others)).toBeGreaterThanOrEqual(1);
      expect(win).toBeLessThanOrEqual(WIN_BARS);
    }
  });
  it('未勝利は、相手が弱いうち（1羽目の卵の3戦目まで）だけ多い', () => {
    const first = strong(duck('maiden', ['win']), EASY_POWER);
    expect(barsOf(first)).toEqual([WIN_BARS, 4, 1]);
    for (const c of [duck('maiden', ['win', 'win', 'win']), { ...first, eggNo: 1 }]) expect(barsOf(strong(c, USUAL_POWER.maiden))).toEqual([4, 3, 2]);
  });
  it('疲れているほど、「きたえる」が減る', () => {
    const [fresh, worn] = [duck('yosen'), duck('yosen', ['drill', 'drill'])].map((c) => winBars(c, { plan: 'drill' }, PLAIN));
    expect(worn).toBeLessThan(fresh!);
  });
  it('コースが合うほど多い。チャンスの日の「勝ちにいく」も増える', () => {
    const c = duck('yosen');
    const at = (fit: 'best' | 'poor'): number => winBars(c, { plan: 'win' }, { fit, told: false });
    expect(at('best')).toBeGreaterThan(at('poor'));
    const graded = duck('junkessho');
    expect(winBars(graded, { plan: 'win' }, { fit: null, told: true })).toBeGreaterThan(winBars(graded, { plan: 'win' }, PLAIN));
    expect(winBars(graded, { plan: 'up' }, { fit: null, told: true })).toBe(winBars(graded, { plan: 'up' }, PLAIN));
  });
  it('そのクラスのふつうのカモより強ければ多く、弱ければ少ない（D456。オッズがいちばん人気なしの日に、4つ点いていた）', () => {
    for (const stage of CLASSES) {
      const usual = duck(stage);
      const at = (more: number): number => winBars(strong(usual, USUAL_POWER[stage] + more), { plan: 'win' }, PLAIN);
      expect(at(-2)).toBeLessThan(at(0));
      expect(at(2.5)).toBeGreaterThan(at(0) - Number(at(0) === WIN_BARS));
    }
    // 区間のどれが強いかは、目盛りから読めない（合計が同じなら同じ）
    const flat = duck('yosen');
    const uneven = { ...flat, ability: { ...flat.ability, run: flat.ability.run + 2, swim: flat.ability.swim - 2 } };
    expect(barsOf(uneven)).toEqual(barsOf(flat));
  });
  it('勝率がはっきりちがう札は、強いカモでも弱いカモでも、同じ数にならない（D456）', () => {
    for (const power of [5, 5.8, 6.2, 6.6, 7, 7.6]) {
      const c = strong(duck('maiden', ['win']), power);
      const [win, drill] = cardBars(c, planCards(c, KEY), null);
      expect(win, String(power)).toBeGreaterThan(drill!);
    }
  });
  it('G1 の仕上げがたまると、「G1 に挑む」が増える', () => {
    const full = Array.from({ length: POLISH.max }, (): Plan => 'drill');
    expect(winBars(duck('kessho', full), { plan: 'up' }, PLAIN)).toBeGreaterThan(winBars(duck('kessho'), { plan: 'up' }, PLAIN));
  });
  it('最後の1戦（札が1枚）では、くらべるものがないので出さない。読みメモを見せる前は、合い方を入れない', () => {
    const c = duck('yosen', ['win']);
    const cards = planCards(c, KEY);
    expect(cardBars(c, cards.slice(0, 1), null)).toEqual([null]);
    expect(cardBars(c, cards, null)).toEqual(cards.map(({ plan }) => winBars(c, { plan }, PLAIN)));
    // 3枚とも同じ区間なら差がないので、いちばん長い区間だけ得意な札と、苦手な札を作る
    const [good, bad] = (['run', 'swim'] as const).map((kind) => ({ ...cards[0]!, race: { ...cards[0]!.race, course: only(kind) } }));
    const [best, poor] = cardBars(c, [good!, bad!], runner);
    expect(best).toBeGreaterThan(poor!);
  });
  it('版32の G1 のクラスでは、「きたえる」も「勝ちにいく」と同じくらい（どちらも重賞で、差が小さかった）', () => {
    const [win, drill] = barsOf(duck('kessho', [], rulesFrom(FIELD_RULES)));
    expect(win).toBe(drill);
  });
});

/** 区間が1つだけのコース。 */
const only = (kind: Section): Course => ({ ...g1CourseOf(DAY), segments: [{ kind, len: 160 }] });
/** 陸が得意・ほかが苦手と読めた、読みメモ。 */
const blank = readMemo([], 0);
const runner: Memo = {
  ...blank,
  sections: {
    run: { ...blank.sections.run, average: 1 },
    swim: { ...blank.sections.swim, average: -1 },
    fly: { ...blank.sections.fly, average: -1 },
  },
};

/** 札1枚の部品。 */
const parts = (c: Career, plan: Plan, more: Partial<CardParts> = {}): CardParts => {
  const card = planCards(c, KEY).find((x) => x.plan === plan)!;
  return { card, gain: cardGain(c, card), head: '', course: '', favorite: '', risk: '', ...more };
};
/** 前の札にあった、勝ちやすさの言葉。 */
const GONE = /いちばん|合わなそう|相手が強い|見こみ|負けやすい|下から1つ|スタミナ/;

describe('札の見せ方', () => {
  it('「勝ちやすさ」は目盛り1本だけ。言葉では言わない', () => {
    const c = duck('yosen', ['win']);
    const html = planCardsHtml(
      PLANS.map((plan) => parts(c, plan, { bars: winBars(c, { plan }, PLAIN) })),
      null,
    );
    expect(html.match(/data-win-bars=/g)).toHaveLength(PLANS.length);
    expect(html).toContain('aria-label="勝ちやすさ 4/5"');
    expect(html).not.toMatch(GONE);
  });
  it('疲れが抜けることは、札に書く（「きたえる」には、もっと疲れること。D454）', () => {
    const c = duck('yosen', ['drill']);
    const html = (plan: Plan): string => planCardsHtml([parts(c, plan, { fatigue: 2 })], null);
    expect([html('win'), html('up')].map((x) => /疲れが(?:全部|少し)抜ける/.exec(x)?.[0])).toEqual(['疲れが全部抜ける', '疲れが少し抜ける']);
    expect(html('drill')).toContain('もっと疲れる');
  });
  it('遊び方に、目盛りの読み方がある。英語もある', () => {
    expect(howPlan(false, SIDE_RULES)).toContain('「勝ちやすさ」');
    expect(howPlan(true, SIDE_RULES)).toContain('"Win" bars');
    for (const text of ['勝ちやすさ', '勝ちやすさ {n}/{max}']) expect(EN[text], text).toBeTruthy();
  });
});
