/**
 * 出走前の「どこを走る？」（決まりの版31。D435）の、絵（src/pixel/duck-stage.ts）に並べる相手と、自分のカモの性格の向き。
 * 出走表と作戦の板（field-view.ts）の下に、いままでに分かった、自分のカモの性格の向きを1行。どこを走るとよいかの答えは言わない（相手の並びと性格の両方から、自分で読む）。
 */
import { leanSeen, leanSure } from '../../core/ducklean.ts';
import type { Career, Entrant } from '../../core/duckrace.ts';
import { rulesOf, SIDE_RULES } from '../../core/duckrules.ts';
import { SIDES, sideOf } from '../../core/duckside.ts';
import type { StageRival } from '../../pixel/duck-stage.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** 走らせて確かめた、性格の向きの1行。 */
const LEAN_TEXT = {
  front: '{name}は、<b class="dot">前へ行きたがる</b>',
  back: '{name}は、<b class="dot">後ろが好き</b>',
  either: '{name}は、<b class="dot">前でも後ろでも走れる</b>',
  unknown: '{name}の好きな場所は、まだ分からない',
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

/** 自分のカモの性格の向き（HTML。版30までの卵は空）。 */
export function leanLine(c: Career): string {
  if (rulesOf(c) < SIDE_RULES) return '';
  const seen = c.races.map((r) => r.clues ?? {});
  const key = leanKey(leanSeen(seen));
  const text = (leanSure(seen) ? LEAN_TEXT : LEAN_GUESS)[key];
  return `<p class="lean-line" data-lean="${key}">${tr(text, { name: esc(c.name) })}</p>`;
}

/** 絵に並べる順（右へ走るので、左から 後ろ・まんなか・前）。 */
export const LEFT_TO_RIGHT = SIDES.toReversed();

/** 絵に並べる相手（自分は、どこを走るかをまだ決めていないので入れない）。 */
export const stageRivals = (field: readonly Pick<Entrant, 'isPlayer' | 'tactic' | 'look' | 'lane'>[]): StageRival[] =>
  field.filter((x) => !x.isPlayer).map(({ look, lane, tactic }) => ({ look, lane, side: LEFT_TO_RIGHT.indexOf(sideOf(tactic)) }));
