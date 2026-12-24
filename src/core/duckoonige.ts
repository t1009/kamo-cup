/**
 * 大逃げが残る条件（D390。持ち主の「大逃げが有利になる展開が読めないんだけど」）。
 * 強さをそろえた 9,000 レースで、大逃げを選んだときに1着になる割合は、3つそろうと 52%、2つで 21%、1つで 14%、0で 9%（8羽なら、ふつうは 13% ほど）。
 */
import { courseLength, isFront, SECTION_LABEL, type Course, type Section, type Tactic } from './duckrace.ts';

/** 「長いコース」とみなす全長（m）。版14の短いコースと、前の日までのコース（240〜420m）。 */
const LONG_M = { short: 180, before: 360 } as const;
/** 前に行くカモが残りやすい、最後の区間。 */
const HOLD_LAST: ReadonlySet<Section> = new Set(['fly', 'swim']);

/** 条件の1つ: そろっているか・文（tr の鍵）・文に入れる値。 */
export interface OonigeCheck {
  ok: boolean;
  text: string;
  values: { n?: number; min?: number; m?: number; s?: string };
}

/**
 * 大逃げが残る3つの条件（ほかに前に行くカモがいない・長いコース・最後が空か水）。
 * @param rivals 自分のほかのカモの作戦（出走表に見えているもの）
 */
export function oonigeChecks(rivals: readonly (Tactic | undefined)[], course: Course): OonigeCheck[] {
  const fronts = rivals.filter(isFront).length;
  const m = courseLength(course);
  const min = course.paceLen === undefined ? LONG_M.before : LONG_M.short;
  const last = course.segments.at(-1)!.kind;
  return [
    { ok: fronts === 0, text: 'ほかに前に行くカモがいない（{n}羽）', values: { n: fronts } },
    { ok: m >= min, text: 'コースが{min}m以上（{m}m）', values: { min, m } },
    { ok: HOLD_LAST.has(last), text: '最後の区間が空か水（{s}）', values: { s: SECTION_LABEL[last] } },
  ];
}
