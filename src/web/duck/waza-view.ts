/**
 * わざの見せ方（札・効き目・コツの点・出やすさの段）。D372 で50種類にして段（よく出る・ときどき・めったに出ない・まぼろし）をつけたので、
 * main.ts から分けた。めったに出ないわざ・まぼろしのわざは、札の色を変え、覚えたときに段の名前を出す。
 */
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';
import { KOTSU_NEED, WAZA_NAME, WAZA_NOTE, WAZA_RANK, WAZA_RANK_LABEL, type Waza } from '../../core/duckrace.ts';
import { wazaNote } from '../../core/duckwaza.ts';

/** わざの札（名前。押さえると、その決まりの版の覚え方と効き目）。札の色は出やすさの段で変わる。 */
export const wazaChips = (ws: readonly Waza[], rules: number): string =>
  ws.map((w) => `<span class="tag waza r-${WAZA_RANK[w]}" title="${esc(tr(wazaNote(w, rules)))}">${esc(tr(WAZA_NAME[w]))}</span>`).join('');

/** わざの効き目だけ（説明の「→」より後ろ）。 */
export function wazaEffect(w: Waza): string {
  const n = tr(WAZA_NOTE[w]);
  const k = n.indexOf('→');
  return k === -1 ? n : n.slice(k + 1).trim();
}

/** 覚えたときの、出やすさの段の印（よく出るわざは出さない）。 */
export function wazaRankTag(w: Waza): string {
  const rank = WAZA_RANK[w];
  return rank === 'common' ? '' : ` <span class="waza-rank r-${rank}">${esc(tr(WAZA_RANK_LABEL[rank]))}</span>`;
}

/** コツの数を、2つの点で見せる（つかんだ分だけ明るい）。 */
export const kotsuPips = (n: number): string => Array.from({ length: KOTSU_NEED }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('');
