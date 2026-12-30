/**
 * 記者の予想の印のドット絵（D175。フォントの ◎○▲△ はなめらかな線で、ドットの画面で浮くので、9×9 の絵にする）。
 */
import { px } from '../ui.ts';

/** 印と、その絵の名前。 */
const MARK_SPRITE: Record<string, string> = { '◎': 'mark-honmei', '○': 'mark-taiko', '▲': 'mark-tanana', '△': 'mark-renka' };
/** 印をドット絵で出す（絵のない印は文字のまま）。 */
export const markIcon = (m: string | undefined): string => (m && MARK_SPRITE[m] ? px(MARK_SPRITE[m], 2, { title: m }) : (m ?? ''));
