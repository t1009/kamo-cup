/**
 * はじめての1羽の出走前を軽くする・読みメモを言い切らない・最初の画面で何のゲームかを言う（D417。6人のレビュアーの声）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { readMemo, SURE_RACES, TRUST_MAX, type Clues } from '../src/core/duckmemo.ts';
import { memoOf, planCards } from '../src/core/duckplan.ts';
import { newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { AIM_RULES, dayBeforeRules, nextDay, rulesFrom } from '../src/core/duckrules.ts';
import { easeOf, isFirstDuck } from '../src/web/duck/ease-view.ts';
import { aimButtonsHtml, growLevel, growMeter, goalOf, goalStripHtml, polishNews } from '../src/web/duck/goal-view.ts';
import { memoHtml } from '../src/web/duck/memo-view.ts';
import { planCardsHtml } from '../src/web/duck/plan-view.ts';
import { topHeadHtml, topStepsHtml } from '../src/web/duck/top-view.ts';

const DAY = rulesFrom(AIM_RULES);
const KEY = 'ease-key';
/** 未勝利戦を3着で走った記録。 */
const run: RaceRecord = { stage: 'maiden', place: 3, training: 'run', splits: [], plan: 'win' };
/** n 戦走って、そのクラスにいるカモ。 */
const after = (n: number, stage: Stage = 'maiden'): Career => ({ ...newCareer(DAY, KEY), stage, races: Array.from({ length: n }, () => run) });
/** 陸でいちばん速かった1戦の手がかり。 */
const fast: Clues = { sectionRanks: [1, 3, 0] };
/** 陸が速かった手がかりが n 戦分の、読みメモの画面。 */
const memoText = (n: number): string =>
  memoHtml(
    readMemo(
      Array.from({ length: n }, () => fast),
      TRUST_MAX,
    ),
    TRUST_MAX,
    '',
    true,
  );

describe('はじめての1羽の出走前は、少しずつ出す（D417）', () => {
  it('2戦目は札だけ、3戦目から読みメモとコースの状態、4戦目から今日の G1 と次の卵', () => {
    expect([1, 2, 3].map((n) => easeOf(after(n), true))).toEqual([
      { memo: false, goal: false },
      { memo: true, goal: false },
      { memo: true, goal: true },
    ]);
  });

  it('重賞まで上がったカモと、2羽目からのカモには、はじめからぜんぶ出す', () => {
    const all = { memo: true, goal: true };
    expect(easeOf(after(1), false)).toEqual(all);
    expect(easeOf(after(2, 'junkessho'), true)).toEqual(all);
    expect(easeOf(after(2, 'kessho'), true)).toEqual(all);
  });

  it('「はじめての1羽」は、はじめて遊んだ日の1羽目だけ。0時をまたいで走りつづけても変わらない', () => {
    const c = after(1);
    expect(isFirstDuck(c, [])).toBe(true);
    expect(isFirstDuck(c, [DAY])).toBe(true);
    expect(isFirstDuck(c, [DAY, nextDay(DAY)])).toBe(true);
    expect(isFirstDuck({ ...c, eggNo: 1 }, [DAY])).toBe(false);
    expect(isFirstDuck(c, [dayBeforeRules(AIM_RULES), DAY])).toBe(false);
  });

  it('コツの日に1つだけ苦手と分かっても、ほかの区間に「？」を並べない', () => {
    const c = after(1);
    const html = aimButtonsHtml(goalOf(c, readMemo([{}], 0, 'swim'), false)!, { kind: 'kotsu', section: 'swim' });
    expect(html).toContain('△');
    expect(html).not.toContain('？</span>');
  });

  it('今日の G1 を出すまでは、帯・G1 仕上げの印・たまった知らせを出さない。区間のボタンは出す', () => {
    const c = after(1);
    const [quiet, full] = [goalOf(c, memoOf(c), false)!, goalOf(c, memoOf(c))!];
    expect(goalStripHtml(quiet)).toBe('');
    expect(aimButtonsHtml(quiet, null)).not.toContain('仕上げ');
    expect(aimButtonsHtml(quiet, null).match(/data-aim=/g)).toHaveLength(3);
    const s = full.course.segments[0]!.kind;
    expect(polishNews(quiet, c, 'drill', s)).toBe('');
    expect(polishNews(full, c, 'drill', s)).toContain('1/3');
  });

  it('区間がまだ1つも読めないうちは「？」を並べない。先輩と練習の日は、3つとも同じ「チャンス」を並べず、札に1つだけ', () => {
    const c = after(1);
    const goal = goalOf(c, memoOf(c))!;
    expect(aimButtonsHtml(goal, null)).not.toContain('？</span>');
    const cards = planCards(c, KEY).map((card) => ({
      card,
      gain: { to: null, within: 1, left: null, ticket: null, run: null, star: null, prize: null, stamina: false, tired: 'half' as const },
      head: '',
      course: '',
      fit: '',
      favorite: '',
      risk: '',
    }));
    /** 札の画面の「チャンス」の数。 */
    const chances = (event: Parameters<typeof planCardsHtml>[1]): number => planCardsHtml(cards, event, null, goal).match(/data-chance=/g)?.length ?? 0;
    expect(chances({ kind: 'awase', pick: 0 })).toBe(1);
    expect(chances({ kind: 'kotsu', section: 'swim' })).toBe(1);
  });
});

describe('伸びの大きさ（D417。持ち主の「矢印がチープすぎる」）', () => {
  it('文字の矢印ではなく、ドット絵の5段のメーターで出す。大きいほど高くまで光る', () => {
    const [usual, drill, chance] = [growLevel('win', false, AIM_RULES), growLevel('drill', false, AIM_RULES), growLevel('drill', true, AIM_RULES)].map((n) =>
      growMeter(n, 2),
    );
    for (const html of [usual, drill, chance]) expect(html).toContain('<svg');
    expect(new Set([usual, drill, chance]).size).toBe(3);
    const c = after(1);
    expect(aimButtonsHtml(goalOf(c, memoOf(c))!, null)).not.toContain('↑');
  });
});

describe('読みメモは、確かになるまで言い切らない（D417）', () => {
  it('手がかりが少ないうちの得意は「得意かも」。たまったら「得意」', () => {
    expect(memoText(SURE_RACES - 1)).toContain('陸 得意かも');
    expect(memoText(SURE_RACES)).toContain('陸 得意');
    expect(memoText(SURE_RACES)).not.toContain('陸 得意かも');
  });

  it('きたえる区間のボタンの◎にも「かも」を付ける', () => {
    const c = after(3);
    /** 陸が速かった手がかりが n 戦分のときの、区間のボタン。 */
    const buttons = (n: number): string =>
      aimButtonsHtml(
        goalOf(
          c,
          readMemo(
            Array.from({ length: n }, () => fast),
            TRUST_MAX,
          ),
        )!,
        null,
      );
    expect(buttons(SURE_RACES - 1)).toContain('かも');
    expect(buttons(SURE_RACES)).not.toContain('かも');
  });
});

describe('最初の画面で、何のゲームかを言う（D417）', () => {
  it('見出しは「育てて、G1 へ」。流れは3つで、登録がいらないことと、子の卵が残ることが入る', () => {
    expect(topHeadHtml()).toMatch(/カモを育てて、G1 へ/);
    const steps = topStepsHtml();
    expect(steps.match(/<li/g)).toHaveLength(3);
    expect(steps).toMatch(/登録はいりません.*走らせ.*子の卵が残る/s);
  });
});
