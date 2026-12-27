/** 見せ場のカットイン（D229。大逆転・KAMO CUP 優勝・覚醒）: レースの絵の上に、大きな文字をしばらく出す。 */
import { AWAKE_CUT_DELAY_MS, AWAKE_CUT_MS, CUT_IN_MS } from './timing.ts';
import { t as tr } from './i18n.ts';
import { play as sfx } from './sound.ts';

/** 文字 text を出す（kind で色が変わる。ms は出しておく長さ）。 */
export function showCut(cut: HTMLElement, kind: string, text: string, ms = CUT_IN_MS): void {
  cut.textContent = text;
  cut.dataset.cut = kind;
  cut.classList.remove('hide');
  sfx('levelup');
  setTimeout(() => {
    cut.classList.add('hide');
  }, ms);
}

/** 覚醒のカットイン（D418）。目が光ってから出す。その前に「結果へ」でレースの画面を離れたら出さない。 */
export function showAwakeCut(cut: HTMLElement): void {
  setTimeout(() => {
    if (cut.isConnected) showCut(cut, 'awake', tr('覚醒！'), AWAKE_CUT_MS);
  }, AWAKE_CUT_DELAY_MS);
}
