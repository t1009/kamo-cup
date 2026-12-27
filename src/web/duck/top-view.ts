/**
 * 初めての人の卵の画面の言葉（D417。持ち主の「トップで、どんなゲームか説明できたほうがいい？」）: 何のゲームかの1行・見出し・流れの3つ。
 * 前の見出し「得意は、陸・水・空のどれ？」（D387）は、クイズのゲームに見えた。
 */
import { px } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** レースの見本の下の、何のゲームかの1行。 */
export const topWhat = (): string => tr('ドット絵のカモの育成レース（無料）');
/** 見出し。 */
export const topHeadHtml = (): string => tr('カモを育てて、G1 へ！');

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
