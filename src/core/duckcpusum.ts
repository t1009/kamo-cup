/**
 * CPU の相手の強さ（区間の適性の合計の平均）の、クラスごとの表（D273・D394。duckrace.ts から分けた）。
 */
import { LADDER_RULES } from './duckrules.ts';

/** クラスごとの、陸・水・空の合計の平均。 */
export type CpuSums = Readonly<Record<'maiden' | 'yosen' | 'junkessho' | 'g2' | 'kessho', number>>;

/** CPU の強さをそろえ、その日の調子のぶれを大きくする決まりの版（D273）。 */
export const FIELD_BALANCE_RULES = 4;
/**
 * 版4の CPU の区間の適性の合計の平均（クラスの強さ。版3の CPU の平均にそろえる。版3は上限で削られた分だけ平均が下がっていた）。
 * 合計は、この平均の切り捨てか切り上げのどちらか（平均がちょうどになる割合で）。
 */
const CPU_SUM_V4: CpuSums = { maiden: 17, yosen: 19.9, junkessho: 20.4, g2: 21.55, kessho: 23.75 };
/** 版16（D394）: L を、未勝利戦と重賞のまんなかに（前は G3 とほとんど同じで、段階になっていなかった）。 */
const CPU_SUM_V16: CpuSums = { ...CPU_SUM_V4, yosen: 18.5 };

/** その決まりの版の CPU の強さの表（版3までは、表でなく強さの式で決めるので undefined）。 */
export function cpuSumsFor(rules: number): CpuSums | undefined {
  if (rules >= LADDER_RULES) return CPU_SUM_V16;
  return rules >= FIELD_BALANCE_RULES ? CPU_SUM_V4 : undefined;
}
