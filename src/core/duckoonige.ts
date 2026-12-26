/**
 * 大逃げが残る条件（D390。持ち主の「大逃げが有利になる展開が読めないんだけど」）。
 * 強さをそろえた 9,000 レースで、大逃げを選んだときに1着になる割合は、3つそろうと 52%、2つで 21%、1つで 14%、0で 9%（8羽なら、ふつうは 13% ほど）。
 */
import { courseLength, isFront, type Course, type Section, type Tactic } from './duckrace.ts';

/** 「長いコース」とみなす全長（m）。 */
const LONG_M = 180;
/** 前に行くカモが残りやすい、最後の区間。 */
const HOLD_LAST: ReadonlySet<Section> = new Set(['fly', 'swim']);

/**
 * 大逃げが残る3つの条件（ほかに前に行くカモがいない・長いコース・最後が空か水）が、それぞれそろっているか。
 * @param rivals 自分のほかのカモの作戦（出走表に見えているもの）
 */
export function oonigeChecks(rivals: readonly (Tactic | undefined)[], course: Course): boolean[] {
  return [!rivals.some((t) => isFront(t)), courseLength(course) >= LONG_M, HOLD_LAST.has(course.segments.at(-1)!.kind)];
}
