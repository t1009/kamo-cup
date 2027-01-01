/**
 * レースの実況の1行の見せ方（main.ts から分けた。D418）: 話す動物の絵・ハプニングと覚醒の札・文。
 */
import type { CastEvent } from '../../core/duckcast.ts';
import { TALK_PHOTO } from '../../core/ducktalk.ts';
import { esc, px } from '../ui.ts';
import { t as tr } from './i18n.ts';
import type { TalkItem } from './talkqueue.ts';
import { trx } from './trx.ts';

/** 札（ハプニングは赤。D198。覚醒は金。D418）。 */
function tagHtml(hap: CastEvent['hap']): string {
  if (!hap) return '';
  return hap === 'awake' ? `<span class="hap-tag gold dot">${tr('覚醒')}</span>` : `<span class="hap-tag dot">${tr('ハプニング')}</span>`;
}

/** 実況の1行のわけ: 自分のカモの行か・その場で音を鳴らしたか・1着のゴールの行か。 */
export interface LineState {
  mine: boolean;
  quiet: boolean;
  goal: boolean;
}

/** 写真判定を待つあいだの行（争っている2羽の番号だけ。D459）。すぐ出す。 */
export const photoItem = (lanes: readonly number[]): TalkItem => ({
  ...talkItem({ tick: 1, who: 'kuma', text: TALK_PHOTO(lanes) }, { mine: true, quiet: false, goal: false }),
  first: true,
});

/**
 * 実況の1行。大事な行（スタート・自分のカモの行・覚醒・ゴール）は捨てない（D330）。ほかのカモのハプニングは、遅れたら捨てる（D459）。
 * 覚醒・自分のカモのハプニング・ゴールは、待っている行を捨ててすぐ出す（絵と合わせる。D418・D419）。
 */
export const talkItem = (event: CastEvent, { mine, quiet, goal }: LineState): TalkItem => ({
  html: `<div class="line${event.hap ? ' hap' : ''}">${px(event.who, 2, { flip: event.who === 'kitsune' })}<span>${tagHtml(event.hap)}${esc(trx(event.text))}</span></div>`,
  key: event.tick === 0 || mine || goal || event.hap === 'awake',
  quiet,
  goal,
  ...(event.cue && { [event.cue]: true }),
  ...(event.lead !== undefined && { lead: event.lead }),
  first: goal || event.hap === 'awake' || (mine && event.hap !== undefined),
});
