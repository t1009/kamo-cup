/**
 * G1 の連勝（D411。持ち主の「G1を連勝することってできないんですか？」）。G1 だけを数えるので、あいだに G2・G3 で負けても切れない。
 */
import { tailRunBy } from './streak.ts';

/** 数えるのに使う、1戦の記録。 */
interface G1Race {
  stage: string;
  place: number;
  cup?: number;
}

/** G1 のレースか（最後の1戦の KAMO DERBY・KAMO CUP は入れない）。 */
export const isG1 = (r: Omit<G1Race, 'place'>): boolean => r.stage === 'kessho' && r.cup === undefined;

/** いま、G1 を何回続けて勝っているか。 */
export const g1Run = (races: readonly G1Race[]): number =>
  tailRunBy(
    races.filter((r) => isG1(r)),
    (r) => r.place === 1,
  );

/** G1 を続けて勝った、いちばん多い数。 */
export const bestG1Run = (races: readonly G1Race[]): number => Math.max(0, ...races.map((_, k) => g1Run(races.slice(0, k + 1))));
