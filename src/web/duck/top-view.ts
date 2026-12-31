/**
 * 初めての人の卵の画面の言葉（D417。持ち主の「トップで、どんなゲームか説明できたほうがいい？」）: 何のゲームかの1行・見出し・流れの3つ。
 * 前の見出し「得意は、陸・水・空のどれ？」（D387）は、クイズのゲームに見えた。
 */
import { px } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** 映像の下の、何のゲームかの1行。 */
export const topWhat = (): string => tr('ドット絵のカモの育成レース（無料）');
/** 見出し。 */
export const topHeadHtml = (): string => tr('カモを育てて、G1 へ！');

/** はじめての人のほかの、卵の画面の見出し（日本語は「1月1日の卵」、2羽目からは「1月1日の2羽目の卵」。D213・D449）。day は日付の文字、eggNo は 0 が1羽目。 */
export function eggTitle(day: string, eggNo: number, english: boolean): string {
  if (english) return eggNo > 0 ? `Today's egg #${String(eggNo + 1)} · ${day}` : `Today's egg · ${day}`;
  return eggNo > 0 ? `${day}の${String(eggNo + 1)}羽目の卵` : `${day}の卵`;
}
/** 今日のカモの画面の見出し（日本語は「1月1日のカモ」、2羽目からは「1月1日の2羽目」）。引数は eggTitle と同じ。 */
export function duckTitle(day: string, eggNo: number, english: boolean): string {
  if (english) return eggNo > 0 ? `Today's duck #${String(eggNo + 1)} · ${day}` : `Today's duck · ${day}`;
  return eggNo > 0 ? `${day}の${String(eggNo + 1)}羽目` : `${day}のカモ`;
}

/** 「卵を割る」のボタンの下の、遊び方の流れ。 */
export function topStepsHtml(): string {
  const steps = [
    { icon: 'tamago', head: tr('卵を割って、名前をつける'), note: tr('すぐ1戦目。登録はいりません') },
    { icon: 'tanren', head: tr('きたえて、走らせる'), note: tr('勝つたびに、上のクラスへ') },
    { icon: 'trophy', head: tr('いちばん大きなレース、G1 をめざす'), note: tr('引退したら、その子の卵が残る') },
  ];
  const items = steps.map(({ icon, head, note }) => `<li>${px(icon, 2)}<span><b class="dot">${head}</b><span class="small">${note}</span></span></li>`);
  return `<ol class="top-steps" data-top-steps>${items.join('')}</ol>`;
}
