/**
 * G1 に出られる決まり（決まりの版24。D410。持ち主の「G1に毎回挑めちゃうとG3,G2の価値がない」）と、G1 の連勝（D411）のテスト。
 * G3 の1着か G2 の2着以内で G1 へ。G1 に出られるようになってからの札は、いつも G2・G3・G1 の3枚。
 */
import { describe, expect, it } from 'vitest';
import { bestG1Run, g1Run } from '../src/core/duckg1run.ts';
import { cardGain, isPlanned, planCards } from '../src/core/duckplan.ts';
import { advance, hasKamoCupTicket, newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, QUALIFY_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { nounOf22, storiesOf } from '../src/core/ducktitle22.ts';
import { careerStats } from '../src/core/ducktitlestats.ts';
import { careerTag, playTurn } from '../src/core/duckturn.ts';
import { tipsFor } from '../src/web/duck/ads.ts';
import { finalAskHtml, g1RunTag } from '../src/web/duck/final-view.ts';
import { eggIntro } from '../src/web/duck/how-rules.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { gainText, planCardsHtml } from '../src/web/duck/plan-view.ts';
import { timeHtml } from '../src/web/duck/reason-view.ts';
import { ptsHtml } from '../src/web/duck/stage-view.ts';

const DAY = rulesFrom(QUALIFY_RULES);
const OLD_DAY = dayBeforeRules(QUALIFY_RULES);
const KEY = 'qualify-key';
/** 試す戦数（前の決まりで G1 が出た8戦目の前と、あと）。 */
const RACED = [2, 7, 8, 13];

/** 1戦の記録。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [], ...more });
/** そのクラスにいる、raced 戦を走ったカモ。 */
const at = (stage: Stage, raced = 3, day = DAY): Career => ({
  ...newCareer(day, KEY),
  stage,
  races: Array.from({ length: raced }, () => rec('junkessho', 3)),
});
/** 札の並び（札の種類と格）。 */
const cards = (c: Career): string[] => planCards(c, KEY).map((x) => `${x.plan}:${x.race.grade ?? ''}`);
/** 札ごとのごほうびの文字。 */
const gains = (c: Career): string[] => planCards(c, KEY).map((card) => gainText({ card, gain: cardGain(c, card) }));
/** G3 の2着を3回重ねたカモのクラス。 */
function seconds(day: string): Stage {
  let c = at('junkessho', 0, day);
  for (let k = 0; k < 3; k++) c = advance(c, rec('junkessho', 2), false);
  return c.stage;
}
/** その日の卵で、その並びを走って引退したカモ。 */
const career = (day: string, races: RaceRecord[]): Career => ({ ...at('kessho', 0, day), stage: 'retired', races });
/** その並びで引退したカモの、肩書きの出来事のぜんぶ。 */
function stories(races: RaceRecord[]): Set<string> {
  const c: Career = { ...at('kessho', 0), stage: 'retired', races };
  return new Set(Array.from({ length: 20 }, (_, k) => nounOf22(storiesOf(c), k).story));
}

describe('重賞の札と、G1 に出られる決まり（版24。D410）', () => {
  it('重賞に上がったばかりは G3・G3・G2。G1 は、何戦目でも出ない', () => {
    for (const raced of RACED) expect(cards(at('junkessho', raced))).toEqual(['win:junkessho', 'drill:junkessho', 'up:g2']);
  });

  it('G1 に出られるようになったら、何戦目でも、G1 を勝ったあとでも、G2・G3・G1 の3枚', () => {
    for (const raced of RACED) expect(cards(at('kessho', raced))).toEqual(['win:g2', 'drill:junkessho', 'up:kessho']);
    const won = { ...at('kessho'), races: [rec('kessho', 1)] };
    expect(hasKamoCupTicket(won)).toBe(true);
    expect(cards(won)).toEqual(['win:g2', 'drill:junkessho', 'up:kessho']);
  });

  it.each([
    ['junkessho', 1, 'kessho'],
    ['junkessho', 2, 'junkessho'],
    ['g2', 1, 'kessho'],
    ['g2', 2, 'kessho'],
    ['g2', 3, 'junkessho'],
  ] as const)('重賞のカモが %s で%i着なら、次は %s のクラス', (grade, place, next) => {
    expect(advance(at('junkessho'), rec(grade, place), false).stage).toBe(next);
  });

  it('G3 の2着を何度重ねても、G1 には出られない（前の決まりでは、3回で届いた）', () => {
    expect(seconds(DAY)).toBe('junkessho');
    expect(seconds(OLD_DAY)).toBe('kessho');
  });

  it('L のカモが格上の G3 を勝ったら、そのまま G1 へ', () => {
    expect(advance(at('yosen'), rec('junkessho', 1), false).stage).toBe('kessho');
    expect(advance(at('yosen', 3, OLD_DAY), rec('junkessho', 1), false).stage).toBe('junkessho');
  });

  it('前の日の卵は、前の決まりのまま（8戦目までは格上で G1）', () => {
    expect(cards(at('junkessho', 3, OLD_DAY))).toEqual(['win:junkessho', 'drill:junkessho', 'up:kessho']);
    expect(cards(at('kessho', 3, OLD_DAY))).toEqual(['win:kessho', 'drill:junkessho']);
  });

  it('3枚のどれを選んでも、サーバーの確かめに通り、その格のレースになる', () => {
    const c = at('kessho');
    for (const { plan, option, training, food, race } of planCards(c, KEY)) {
      expect(isPlanned(c, KEY, { plan, option, training, food })).toBe(true);
      expect(playTurn(c, KEY, { plan, option, training, food }).career.races.at(-1)?.stage).toBe(race.grade);
    }
  });
});

describe('版24の札と画面の文（D410）', () => {
  it('札に、何着までで G1 に出られるかを出す', () => {
    expect(gains(at('junkessho'))).toEqual(['勝つと、すぐ G1 へ', '勝つと、すぐ G1 へ', '2着までに入ると、G1 へ']);
    expect(gains(at('kessho'))).toEqual(['勝つと賞金', '勝つと賞金', '勝つと KAMO DERBY の出走権']);
  });

  it('G1 の札は「G1 に挑む」', () => {
    const c = at('kessho');
    const parts = planCards(c, KEY).map((card) => ({ card, gain: cardGain(c, card), head: '', course: '', fit: '', favorite: '', risk: '' }));
    expect(planCardsHtml(parts, null)).toContain('G1 に挑む');
    expect(planCardsHtml(parts, null)).not.toContain('格上に挑む');
  });

  it('カモの画面は、ためる賞金ではなく、G1 に出られる着順を出す', () => {
    expect(ptsHtml(at('junkessho'), 1)).toContain('G3 で1着か、G2 で2着までに入ると G1 へ');
    expect(ptsHtml(at('junkessho'), 1)).not.toContain('あと');
    expect(ptsHtml(at('junkessho', 3, OLD_DAY), 1)).toContain('あと');
  });

  it('遊び方とコツも、その日の卵の決まりに合わせる', () => {
    const old = /8戦目までは G1 に|a G1 up to race 8|3たまると G1|at 3 you enter/;
    for (const en of [false, true]) {
      expect(pageHtml('how', '', '', en, DAY)).not.toMatch(old);
      expect(pageHtml('how', '', '', en, DAY)).toMatch(/G3 で1着か、G2 で2着まで|win a G3 or finish in the top 2 of a G2/);
      expect(pageHtml('how', '', '', en, OLD_DAY)).toMatch(old);
    }
    expect(eggIntro(DAY)).toContain('G2 で2着まで');
    expect(eggIntro(OLD_DAY)).toContain('賞金をためると');
    expect(pageHtml('how', '', '', false, DAY)).toContain('この札は「G1 に挑む」に変わります');
    expect(tipsFor(DAY).join('')).not.toContain('8戦目までは');
    expect(tipsFor(DAY).join('')).toContain('G2 で2着まで');
  });

  it('ひとこと: 版24は、G3 の1着か G2 の2着以内で「最終戦で G1へ」', () => {
    const races = [...at('junkessho', 6).races, rec('g2', 2)];
    expect(careerTag(races, 'haitai', QUALIFY_RULES)).toBe('最終戦でG1へ');
    expect(careerTag(races, 'haitai', QUALIFY_RULES - 1)).not.toBe('最終戦でG1へ');
  });

  it('肩書きと実績: 出られるようになってからの G1 は、格上の勝ちや「飛び級」に数えない', () => {
    const g1 = rec('kessho', 1, { plan: 'up' });
    expect(stories([rec('maiden', 2), rec('junkessho', 1), g1])).not.toContain('g1Up');
    expect(careerStats([career(DAY, [g1])]).upWins).toBe(0);
    expect(careerStats([career(OLD_DAY, [g1])]).upWins).toBe(1);
    // 「いきなり G1」は、はじめての G1 で勝ったカモ
    expect(careerStats([career(DAY, [g1])]).upG1Wins).toBe(1);
    expect(careerStats([career(DAY, [rec('kessho', 4), g1])]).upG1Wins).toBe(0);
  });
});

describe('G1 の連勝（D411。持ち主の「G1を連勝することってできないんですか？」）', () => {
  const G1_WIN = rec('kessho', 1);
  it('G1 だけを数える。あいだに G2 で負けても続き、G1 で負けたら切れる。KAMO CUP は数えない', () => {
    expect(g1Run([])).toBe(0);
    expect(g1Run([G1_WIN, rec('g2', 5), G1_WIN])).toBe(2);
    expect(g1Run([G1_WIN, G1_WIN, rec('kessho', 2)])).toBe(0);
    expect(g1Run([G1_WIN, rec('kessho', 1, { cup: 0 })])).toBe(1);
    expect(bestG1Run([G1_WIN, G1_WIN, rec('kessho', 2), G1_WIN])).toBe(2);
  });

  it('連勝中の G1 の札に「勝つと G1 2連勝！」', () => {
    const c = { ...at('kessho'), races: [G1_WIN] };
    expect(gains(c).at(-1)).toBe('勝つと G1 2連勝！');
  });

  it('カモの画面の札と、「まだ走る」の説明に、G1 の連勝を出す', () => {
    const once = { ...at('kessho'), name: 'ガー子', races: [G1_WIN] };
    expect(g1RunTag(once)).toBe('');
    expect(g1RunTag({ ...once, races: [G1_WIN, G1_WIN] })).toContain('G1 2連勝中');
    expect(finalAskHtml(once, false)).toContain('G1 の連勝もねらえます');
  });

  it('G1 の3連勝の実績の数', () => {
    const c: Career = { ...at('kessho', 0), stage: 'retired', races: [G1_WIN, G1_WIN, G1_WIN] };
    expect(careerStats([c]).g1Streak).toBe(3);
  });
});

describe('結果のタイム（D414。持ち主の「結果に関して数字が見えないことがある」）', () => {
  // 3羽の、レースの時計の区間タイム（1着から 20.0・20.4・22.3 秒）
  const TABLE = [
    [10.4, 0, 10],
    [10, 0, 10],
    [12.3, 0, 10],
  ];
  const ORDER = [1, 0, 2];
  it('勝ったときは2着との差、負けたときは自分のタイム（差は見出しにある）', () => {
    expect(timeHtml(TABLE, ORDER, 1)).toContain('タイム 20.0秒　2着に 0.4秒差');
    expect(timeHtml(TABLE, ORDER, 2)).toContain('タイム 22.3秒');
    expect(timeHtml(TABLE, ORDER, 2)).not.toContain('差');
  });
  it('1分からは「1:05.0」の形で、「秒」をつけない', () => {
    expect(timeHtml([[65], [66]], [0, 1], 0)).toContain('タイム 1:05.0　');
  });
  it('2着と同じタイムで勝ったら、「0.0秒差」ではなく、同じタイムと書く', () => {
    expect(timeHtml([[10], [10]], [0, 1], 0)).toContain('2着と同じタイム');
  });
});
