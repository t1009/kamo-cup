/**
 * 1レースの羽数（duckrace.ts から分けた。duckrace.ts から読むので、ここからは読み込まない）。
 * D126 でクラスごとに変え、D150 で持ち主の「重賞は8艇立て。KAMO CUP だけ10艇立て」に。
 * 版32（D442）から、持ち主の「G3を8羽固定、G2を10羽」「G1は10羽でも良い気がする」で、格が上がるほど多くする。
 */
import { FIELD_RULES } from './duckrules.ts';

/** レースの格（引退のほかのクラス）。 */
type Grade = 'maiden' | 'yosen' | 'junkessho' | 'g2' | 'kessho';

/** 版31までの、格ごとの羽数。 */
export const FIELD_SIZE: Readonly<Record<Grade, number>> = { maiden: 6, yosen: 6, junkessho: 8, g2: 8, kessho: 8 };
/** 版31までの、最後の1戦（KAMO DERBY・KAMO CUP）の羽数。 */
export const KAMO_CUP_FIELD = 10;
/** 版32からの、格ごとの羽数。G1 を12羽にしないのは、「6着以下が2回続くと引退」が、10羽ならちょうど後ろ半分だから。 */
const WIDE_SIZE: typeof FIELD_SIZE = { ...FIELD_SIZE, g2: 10, kessho: 10 };
/** 版32からの、最後の1戦の羽数。 */
const WIDE_FINAL = 12;

/** そのレースの羽数。cup は、最後の1戦の番号（ふつうのレースにはない）。 */
export function raceSize(rules: number, { grade, cup }: { grade: Grade; cup?: number }): number {
  const wide = rules >= FIELD_RULES;
  if (cup !== undefined) return wide ? WIDE_FINAL : KAMO_CUP_FIELD;
  return (wide ? WIDE_SIZE : FIELD_SIZE)[grade];
}
