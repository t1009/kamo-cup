/**
 * G1 に挑める回数（決まりの版34。D455。南口さんの「G1 のくり返しを減らす」）: 1羽で3回まで。
 * 3回とも負けたら引退。一度でも勝っていれば、残るのは最後の1戦（KAMO DERBY か KAMO CUP）だけ。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { isG1 } from './duckg1run.ts';
import { rulesOf, TRIES_RULES } from './duckrules.ts';

/** 1羽が G1 に挑める回数。 */
export const G1_TRIES = 3;

/** 数えるのに見るもの（Career）。 */
interface Raced {
  date: string;
  races: readonly { stage: string; cup?: number }[];
}

/** 引退が、4着以下の続きではなく、G1 に挑む回数で決まるカモか（版34の G1 のクラス）。 */
export const countsTries = (c: { date: string; stage: string }): boolean => rulesOf(c) >= TRIES_RULES && c.stage === 'kessho';

/** これまでに G1 に挑んだ回数（最後の1戦は数えない）。 */
export const g1Tried = (races: Raced['races']): number => races.filter((r) => isG1(r)).length;

/** G1 に挑めるのは、あと何回か（回数の決まりがない版33までは null）。 */
export const g1TriesLeft = ({ date, races }: Raced): number | null => (rulesOf({ date }) < TRIES_RULES ? null : Math.max(0, G1_TRIES - g1Tried(races)));
