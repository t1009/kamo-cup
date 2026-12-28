/**
 * 出走前の「どこを走る？」の盤（決まりの版31。D435）: 相手のカモが、前・まんなか・後ろのどこを走るかを、ボタンの上に並べて見せる。
 * その上に、いままでに分かった、自分のカモの性格の向きを1行。どこを走るとよいかの答えは言わない（相手の並びと性格の両方から、自分で読む）。
 */
import { leanSeen, leanSure } from '../../core/ducklean.ts';
import type { Career } from '../../core/duckrace.ts';
import { rulesOf, SIDE_RULES } from '../../core/duckrules.ts';
import { SIDES, sideOf, type Side } from '../../core/duckside.ts';
import type { Tactic } from '../../core/ducktactic.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** 盤に立たせる相手のカモ1羽: 作戦と、絵（HTML）。 */
export interface Standing {
  tactic: Tactic | undefined;
  duck: string;
}

/** 列の名前（読み上げ用。ボタンと同じ言葉）。 */
const SIDE_NAME: Record<Side, string> = { front: '前へ', middle: 'まんなか', back: '後ろから' };
/** 走らせて確かめた、性格の向きの1行。 */
const LEAN_TEXT = {
  front: '{name}は、<b class="dot">前へ行きたがる</b>',
  back: '{name}は、<b class="dot">後ろが好き</b>',
  either: '{name}は、<b class="dot">前でも後ろでも走れる</b>',
  unknown: '{name}が、前と後ろのどちらが好きかは、まだ分からない',
} as const;
/** 見えた性格からの見こみの1行（まだ言い切らない）。 */
const LEAN_GUESS = {
  ...LEAN_TEXT,
  front: '{name}は、<b class="dot">前が好きかも</b>',
  back: '{name}は、<b class="dot">後ろが好きかも</b>',
  either: '{name}は、<b class="dot">前でも後ろでも走れるかも</b>',
} as const;
/** 性格の向きを、文の番号にする。 */
function leanKey(lean: number | null): keyof typeof LEAN_TEXT {
  if (lean === null) return 'unknown';
  if (lean === 0) return 'either';
  return lean > 0 ? 'front' : 'back';
}

/** 自分のカモの性格の向き（HTML）。 */
function leanLine(c: Pick<Career, 'name' | 'races'>): string {
  const seen = c.races.map((r) => r.clues ?? {});
  const key = leanKey(leanSeen(seen));
  const text = (leanSure(seen) ? LEAN_TEXT : LEAN_GUESS)[key];
  return `<p class="lean-line" data-lean="${key}">${tr(text, { name: esc(c.name) })}</p>`;
}

/** 自分のカモの性格の1行と、相手が走るところの盤（HTML。版30までの卵は空）。 */
export function sideBoardHtml(c: Career, rivals: readonly Standing[]): string {
  if (rulesOf(c) < SIDE_RULES) return '';
  const columns = SIDES.map((side) => {
    const ducks = rivals.filter((x) => sideOf(x.tactic) === side).map((x) => x.duck);
    const label = tr('{side} {n}羽', { side: tr(SIDE_NAME[side]), n: ducks.length });
    return `<div class="sb-col" role="img" aria-label="${label}" data-rivals="${side}" data-count="${String(ducks.length)}">${ducks.join('')}</div>`;
  });
  return `${leanLine(c)}<div class="small muted">${tr('相手が走るところ')}</div><div class="side-board" data-side-board>${columns.join('')}</div>`;
}
