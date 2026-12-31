/**
 * どの札でも起きる出来事（決まりの版31。D434。決まりは src/core/duckluck.ts）の見せ方: 予告の札のひとこと・札を選んだあとの知らせ・ゴールのあとのふりかえり。
 * 札を選ぶ前の画面には、予告のある日のほかは何も出さない（出すと、うれしい裏切りにならない）。同じカモには、同じ文を続けて出さない。
 */
import type { Section } from '../../core/duckcourse.ts';
import { planEvent, type PlanEvent } from '../../core/duckluck.ts';
import type { PlanCard } from '../../core/duckplan.ts';
import { practiceGrow } from '../../core/duckpractice.ts';
import { tiredToday } from '../../core/ducktired.ts';
import type { Plan } from '../../core/duckplanrules.ts';
import { practiceOf, SECTION_LABEL, type Career, type RaceRecord } from '../../core/duckrace.ts';
import type { EventPart } from '../../core/duckreason.ts';
import { roll } from '../../core/duckwonder.ts';
import { esc, px } from '../ui.ts';
import { t as tr } from './i18n.ts';
import { mateOf } from './mate.ts';
import { bakeBox } from './wonder-view.ts';

/** 予告のある日の、札のひとこと。 */
const TOLD_NOTE: Record<'win' | 'up', string> = {
  win: '勝ちやすくて、ぐんと伸びる',
  up: '負けても伸びる',
};
/** 予告のある日でも、コースが合わなそうな「勝ちにいく」のひとこと（となりの「合わなそう」と「勝ちやすくて」が食いちがった。D449）。 */
const TOLD_POOR = '合わなくても、ぐんと伸びる';
/** 予告のある日の、札のひとこと。poor は、コースが合わなそうか。 */
export const toldNote = (plan: 'win' | 'up', poor = false): string => tr(poor && plan === 'win' ? TOLD_POOR : TOLD_NOTE[plan]);

/** 見出しと、その下の文。{s} は練習した区間、{name} は先輩のカモ。 */
type News = readonly [title: string, text: string];
/** 札を選んだあとに分かるチャンス。 */
const HIDDEN: Record<Plan, readonly News[]> = {
  win: [
    ['今日は体が軽い！', 'いつもより速く走れて、{s}もぐんと伸びる'],
    ['朝から羽がつやつや！', '足どりも軽い。{s}もぐんと伸びる'],
    ['何かをつかんだ顔をしている！', '走りにキレが出て、{s}もぐんと伸びる'],
  ],
  drill: [
    ['先輩の{name}がやってきた！', '{s}がぐんと伸びて、今日の走りにも勢いがつく'],
    ['いい風が吹いてきた！', '練習がはかどって、{s}がぐんと伸びる。走りにも勢いがつく'],
    ['急にコツをつかんだ！', '{s}がぐんと伸びて、疲れも気にならない'],
  ],
  up: [
    ['強い相手を見て、燃えてきた！', '走りに勢いがついて、{s}もぐんと伸びる'],
    ['あこがれのカモと目が合った！', 'いいところを見せたい。走りに勢いがついて、{s}もぐんと伸びる'],
    ['大きな舞台に、胸が高鳴る！', '走りに勢いがついて、{s}もぐんと伸びる'],
  ],
};

/** そのカモの何回目の出来事かで、文を選ぶ（はじめの文はカモごとにちがい、同じカモには、ひとめぐりするまで同じ文が出ない）。 */
function pickNews<T>(list: readonly T[], c: Career, before: number): T {
  const first = Math.floor(roll('news', { ...c, races: [] }) * list.length);
  return list[(first + before) % list.length]!;
}

/** この札で、区間 training を練習して走ると起きる出来事（計算と同じ関数で決めるので、画面だけが言うことはない）。 */
const eventOf = (c: Career, { plan, race }: PlanCard, training: string): PlanEvent | null =>
  planEvent(c, practiceOf(c), { plan, training, ...(race.cup === undefined ? {} : { cup: race.cup }) });
/** その札で区間 training を練習した日に、絵に出す疲れ（練習がうまくいったと分かっている日は、たまらない。D447）。 */
export const tiredBy = (c: Career, card: PlanCard, training: string): number =>
  tiredToday(c, card.plan, eventOf(c, card, training) === 'hidden' || practiceGrow(practiceOf(c), training) > 1);
/** 予告のあるチャンスの札か。 */
export const isTold = (c: Career, card: PlanCard): boolean => eventOf(c, card, card.training) === 'told';

/** 練習のあとの、予告のなかったチャンスの知らせ（なければ空）。大化けは、ゴールのあとまで何も言わない。 */
export function hiddenHtml(c: Career, card: PlanCard | null, s: Section | null): string {
  if (!card || s === null || eventOf(c, card, s) !== 'hidden') return '';
  const { plan } = card;
  const before = c.races.filter((r) => r.lucky === 'hidden' && r.plan === plan).length;
  const [title, text] = pickNews(HIDDEN[plan], c, before);
  const name = esc(mateOf({ kind: 'awase', pick: roll('mate', c) }, c.date)?.name ?? '');
  return `<div class="bake-box" data-hidden>${px('star', 2)}<b class="dot">${tr(title, { name })}</b><span class="small">${tr(text, { s: tr(SECTION_LABEL[s]) })}</span></div>`;
}

/** 練習のあとのひとこと: 予告のあったチャンスの札を選んだか、選んだあとにチャンスが分かったら「ぐんと伸びた！」。なければ、いつもの文 usual。 */
export function luckyFeel(c: Career, card: PlanCard | null, s: Section, usual: string): string {
  const event = card && eventOf(c, card, s);
  return event === 'told' || event === 'hidden' ? tr('{s}がぐんと伸びた！', { s: tr(SECTION_LABEL[s]) }) : usual;
}

/** 今日の出来をよくした出来事の、「くわしく」での名前（なければ undefined）。 */
export function eventPart({ plan, lucky, bake }: Pick<RaceRecord, 'plan' | 'lucky' | 'bake'>): EventPart | undefined {
  if (bake) return 'bake';
  if (!lucky || !plan) return undefined;
  if (plan === 'win') return 'light';
  if (plan === 'drill') return 'practice';
  return lucky === 'hidden' ? 'fire' : undefined;
}

/** ゴールのあとに見るもの（走ったあとの記録）。 */
type Ran = Pick<RaceRecord, 'lucky' | 'bake' | 'training' | 'place' | 'firstRank'>;

/** 大化けの日の、ふりかえりの文。 */
function bakeText({ place, firstRank = place }: Ran): string {
  if (place === 1) return '{s}が何倍も伸びて、そのまま勝ちきった';
  if (firstRank > place) return '{s}が何倍も伸びて、{a}番手から{b}着まで来た';
  return '今日の走りは届かなくても、{s}が何倍も伸びた';
}
/** チャンスの日の、ふりかえりの文。 */
function luckyText({ place, firstRank = place }: Ran): string {
  if (place === 1) return '{s}がぐんと伸びて、その勢いのまま勝った';
  if (firstRank > place) return '{s}がぐんと伸びて、{a}番手から{b}着まで来た';
  return '{s}がぐんと伸びた';
}

/** 結果の画面の、出来事のふりかえり（HTML。なければ空）。retired は、このレースで引退したか。 */
export function luckNews(last: Ran, retired: boolean): string {
  if (!last.bake && !last.lucky) return '';
  const words = { s: tr(SECTION_LABEL[last.training as Section]), a: last.firstRank ?? last.place, b: last.place };
  if (last.bake) return bakeBox(tr(bakeText(last), words));
  const stays = retired ? '' : `<br>${tr('伸びた分は、次のレースからも残る')}`;
  return `<div class="waza-new" data-lucky><span class="dot">${tr('チャンスをつかんだ！')}</span><div class="small">${tr(luckyText(last), words)}${stays}</div></div>`;
}
