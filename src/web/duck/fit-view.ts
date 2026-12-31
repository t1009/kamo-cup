/**
 * 3枚の札の「合いそう」（読みメモから）と、「勝ちにいく」がいちばん勝ちやすいと言えるか。
 * 版31（D434）からは3枚をくらべた言葉（いちばん合う・ふつう・合わなそう）。版30までは、札ごとの合いそう度のまま。
 */
import { compareFits, type CardFit } from '../../core/duckfit.ts';
import { optionFit, type Memo } from '../../core/duckmemo.ts';
import { winsMost, type PlanCard } from '../../core/duckplan.ts';
import { rulesOf, SIDE_RULES } from '../../core/duckrules.ts';
import { MARK_CLASS } from './memo-view.ts';
import { t as tr } from './i18n.ts';

/** 3枚でくらべた言葉と、札の色（memo-view.ts の印と同じ色）。 */
const FIT_TAG: Record<CardFit, readonly [name: string, mark: keyof typeof MARK_CLASS]> = {
  best: ['いちばん合う', '◎'],
  mid: ['ふつう', '○'],
  poor: ['合わなそう', '△'],
};
/** 札1つ（HTML）。 */
const tagHtml = (name: string, mark: keyof typeof MARK_CLASS): string => `<span class="fit f${String(MARK_CLASS[mark])} dot">${tr(name)}</span>`;

/** 3枚をくらべた結果: 札ごとの「合いそう」（HTML。まだ読めなければ空）と、合わなそうか（版30までは、いつも false）、「勝ちにいく」が3枚の中でいちばん勝ちやすいと言えるか。 */
interface CardFits {
  tags: string[];
  poor: boolean[];
  best: boolean;
}
/** 3枚の札の「合いそう」をくらべる。 */
export function cardFits(c: { date: string }, cards: readonly PlanCard[], memo: Memo): CardFits {
  if (rulesOf(c) < SIDE_RULES) {
    const tags = cards.map(({ race }) => {
      const { mark, label } = optionFit(memo, race);
      return mark === '？' ? '' : tagHtml(label, mark);
    });
    return { tags, poor: cards.map(() => false), best: winsMost(cards, memo) };
  }
  const fits = compareFits(
    cards.map((card) => card.race),
    memo,
  );
  // 「勝ちにいく」の勝率は、いちばん合う 34%・ふつう 24%・合わなそう 19%。合わなそうな日だけ、いちばん勝ちやすいとは言わない（D434）
  const win = cards.findIndex((card) => card.plan === 'win');
  const poor = fits.map((fit) => fit === 'poor');
  return { tags: fits.map((fit) => (fit ? tagHtml(...FIT_TAG[fit]) : '')), poor, best: cards.length > 1 && win !== -1 && !poor[win] };
}
