/**
 * 成長の型（早熟・ふつう・晩成）の見せ方（D400。持ち主の「成長タイプが1回しか出ない」）。
 * 信頼がいちばん上がって読めるようになったら結果の画面で知らせ、そのあとは、出走前・今日のカモ・引退の画面にいつも出す。
 */
import { TRUST_FOR, trustOf } from '../../core/duckmemo.ts';
import { growthSpec } from '../../core/duckgrowth.ts';
import { careerV2, GROWTH_LABEL, growthOf, type Career } from '../../core/duckrace.ts';
import { GROWTH_PEAK_RULES, rulesOf } from '../../core/duckrules.ts';
import { t as tr } from './i18n.ts';

/** 読めているか（引退したら、いつも見せる。読み当ての問題は、区間・天気・性格だけ）。 */
const known = (c: Career): boolean => careerV2(c) && (c.stage === 'retired' || trustOf(c.races) >= TRUST_FOR.traits);

/** 型の名前と、いちばん強い戦目（「晩成（いちばん強いのは14戦目ごろ）」。前の決まりの卵は名前だけ）。 */
export function growthText(c: Career): string {
  const type = growthOf(c);
  const name = tr(GROWTH_LABEL[type]);
  const rules = rulesOf(c);
  // peak 戦を走り終えると衰えはじめるので、いちばん強いのは、その次の1戦
  return rules >= GROWTH_PEAK_RULES ? tr('{g}（いちばん強いのは{n}戦目ごろ）', { g: name, n: growthSpec(rules, type).peak + 1 }) : name;
}

/** いつも見せる1行（HTML。まだ読めなければ空）。 */
export const growthLine = (c: Career): string => (known(c) ? `<div class="small growth-line" data-growth>${tr('成長')}：<b>${growthText(c)}</b></div>` : '');

/** このレースで読めるようになったときの、結果の画面の知らせ（HTML。ほかのときは空）。 */
export const growthNewsHtml = (before: Career, after: Career): string =>
  !known(before) && known(after) && after.stage !== 'retired'
    ? `<div class="waza-new" data-growth-news><span class="dot">${tr('成長の型が読めた！')}</span><div class="small"><b>${growthText(after)}</b></div></div>`
    : '';
