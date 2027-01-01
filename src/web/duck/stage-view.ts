/**
 * 上のクラスへの進み具合と、クラスが変わった画面（勝ち上がり・降格）の文（main.ts から分けた。D393）。
 */
import { classIndex, CLASS_LABEL, CLASS_ORDER, EARLY_STAKES_RACES, earlyStakesRules, G1_LINE, motivationUpNote, type Career } from '../../core/duckrace.ts';
import { QUALIFY_RULES, rulesOf } from '../../core/duckrules.ts';
import { t as tr } from './i18n.ts';

/** やる気が動いたわけ（日本語の文。diff は動いた段の数）。勝っていないのに「勝って」と言わない（7着で降格した画面に出ていた）。 */
export function motivationChangeText(place: number, diff: number): string {
  if (diff < 0) return '大きく負けて、少ししょんぼり。好物・ひと休み・勝利で戻ります';
  return motivationUpNote(place);
}

/**
 * 上のクラスへの進み具合（D112）。未勝利戦・L は「上がるには 1着で〇〇へ」（「昇級」と書くと、昇級したように読めた。D260）。重賞は G1 までの収得賞金（●●○ あと1）。
 * @param gained このレースで入った収得賞金（出さないときは null）
 */
export function ptsHtml(c: Career, gained: number | null): string {
  const stage = c.stage;
  // 決まりの版3から版15まで、1・2戦目の未勝利戦は勝てば L をとばして重賞へ（D224）。そのときは「1着で重賞へ」（D275）
  const next = stage === 'maiden' && earlyStakesRules(c) && c.races.length < EARLY_STAKES_RACES ? 'junkessho' : CLASS_ORDER[classIndex(stage) + 1]!;
  if (stage === 'maiden' || stage === 'yosen')
    return `<div class="small pts-row"><span class="dot">${tr('上がるには')}</span><span>${tr('1着で、ひとつ上の「{cls}」へ', { cls: next === 'junkessho' && stage === 'maiden' ? tr('重賞') : tr(CLASS_LABEL[next]) })}</span></div>`;
  if (stage !== 'junkessho') return '';
  // 版24（D410）: 賞金はためず、着順で G1 に出られる
  if (rulesOf(c) >= QUALIFY_RULES) return `<div class="small pts-row"><span>${tr('G3 で1着か、G2 で2着までに入ると G1 へ')}</span></div>`;
  return pipsHtml(c, gained);
}

/** 重賞でためた収得賞金の「G1 まで ●●○ あと1」。 */
function pipsHtml(c: Career, gained: number | null): string {
  const have = Math.min(G1_LINE, c.earn ?? 0);
  const pips = Array.from({ length: G1_LINE }, (_, k) => `<i class="${k < have ? 'on' : ''}"></i>`).join('');
  const color = gained ? 'hit' : 'muted';
  const plus = gained === null ? '' : `<b class="${color}">+${gained}</b>`;
  return `<div class="small pts-row"><span class="dot">${tr('G1 まで')}</span><span class="pips">${pips}</span>${plus}<span>${tr('あと{n}（G3 1着 2・G2 1着 3・2着 1）', { n: G1_LINE - have })}</span></div>`;
}
