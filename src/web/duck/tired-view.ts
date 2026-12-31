/**
 * 疲れ（決まりの版33。D447。決まりは src/core/ducktired.ts）の見せ方: 出走前の絵の上の札・カモのひとこと・3枚の札のひとこと。
 * 元気なうちは何も出さない（はじめての人に、覚えることを増やさない）。
 */
import type { Plan } from '../../core/duckplanrules.ts';
import { retireRisk, type Career, type Motivation, type RaceOption } from '../../core/duckrace.ts';
import { TIRED_MAX, tiredNow, tiredStep } from '../../core/ducktired.ts';
import { t as tr } from './i18n.ts';

/** 疲れの段（元気・疲れぎみ・くたくた）の名前と、カモのひとこと。 */
const STEP_NAME = ['', '疲れぎみ', 'くたくた'];
const STEP_SAY = ['', 'ちょっと、疲れたな', 'もう、くたくた…'];
/** 疲れていても、やる気があるときのひとこと（となりの火が大きいのに、疲れたとだけ言うと食いちがって見えた。D449）。 */
const STEP_EAGER = ['', '疲れたけど、走る！', 'くたくたでも、走る！'];
/** 疲れている日の、札のひとこと（「きたえる」にも、もっと疲れることを言う。D454）。 */
const RESTS: Record<Plan, string> = { win: '疲れが全部抜ける', up: '疲れが少し抜ける', drill: 'もっと疲れる' };

/** 疲れているときの、カモのひとこと（日本語。元気なら空）。mood は、いまのやる気。 */
export const tiredSay = (level: number, mood: Motivation = 0): string => (mood > 0 ? STEP_EAGER : STEP_SAY)[tiredStep(level)] ?? '';
/** 札のひとこと（日本語。元気な日は空）。 */
export const tiredNote = (plan: Plan, level: number): string => (level > 0 ? RESTS[plan] : '');

/** 札で「抜ける」と言う疲れの数。走ったら引退する1戦（KAMO CUP・KAMO DERBY・20戦目）では、抜けても次がないので 0。 */
export const restNeed = (c: Career, race: RaceOption): number => (race.cup !== undefined || retireRisk(c, race.grade)?.kind === 'last' ? 0 : tiredNow(c));

/** 絵の上に出す、いまの疲れの札（HTML。4つの目盛りと名前。元気なら空）。 */
export function tiredTagHtml(level: number): string {
  if (level <= 0) return '';
  const name = tr(STEP_NAME[tiredStep(level)] ?? '');
  const pips = Array.from({ length: TIRED_MAX }, (_, k) => `<i${k < level ? ' class="on"' : ''}></i>`).join('');
  return `<div class="tired-tag dot" data-tired="${String(level)}"><b>${name}</b><span class="tired-pips" aria-hidden="true">${pips}</span></div>`;
}
