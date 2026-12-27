/**
 * レースの実況の1行の見せ方（main.ts から分けた。D418）: 話す動物の絵・ハプニングと覚醒の札・文。
 */
import type { RaceEvent } from '../../core/duckrace.ts';
import { esc, px } from '../ui.ts';
import { t as tr } from './i18n.ts';
import type { TalkItem } from './talkqueue.ts';
import { trx } from './trx.ts';

/** 札（ハプニングは赤。D198。覚醒は金。D418）。 */
function tagHtml(hap: RaceEvent['hap']): string {
  if (!hap) return '';
  return hap === 'awake' ? `<span class="hap-tag gold dot">${tr('覚醒')}</span>` : `<span class="hap-tag dot">${tr('ハプニング')}</span>`;
}

/** 実況の1行。大事な行（スタート・自分のカモの行・ハプニング）は捨てない（D330）。mine は自分のカモの行か、quiet はその場で音を鳴らしたか。 */
export const talkItem = (event: RaceEvent, mine: boolean, quiet: boolean): TalkItem => ({
  html: `<div class="line${event.hap ? ' hap' : ''}">${px(event.who, 2, { flip: event.who === 'kitsune' })}<span>${tagHtml(event.hap)}${esc(trx(event.text))}</span></div>`,
  key: event.tick === 0 || mine || event.hap !== undefined,
  quiet,
  first: event.hap === 'awake',
});
