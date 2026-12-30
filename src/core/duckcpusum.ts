/**
 * CPU の相手の強さ（区間の適性の合計の平均）の、クラスごとの表（D273・D394。duckrace.ts から分けた）。
 */
import { FIELD_RULES, LADDER_RULES, STAMINA_RULES, WONDER_RULES } from './duckrules.ts';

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
/** 版26（D418）: 覚醒・大化け・びっくり卵で勝ちやすくなる分だけ、G1 の相手を強く。 */
const CPU_SUM_V26: CpuSums = { ...CPU_SUM_V16, kessho: 24.8 };
/** 版29（D428）: カモにスタミナがつく分だけ、L から上の相手を強く。FINAL は最後の1戦（KAMO DERBY）。 */
const CPU_SUM_V29: CpuSums = { ...CPU_SUM_V16, yosen: 19.3, junkessho: 21.9, g2: 23.55, kessho: 27 };
const FINAL_SUM_V29: CpuSums = { ...CPU_SUM_V16, kessho: 25.75 };
/** 版32（D442）: G1 が8羽から10羽に増えて勝ちにくくなる分の一部を、相手を弱くして戻す（きたえてから挑むカモで G1 を勝つのは、27 のままなら13%、この値で14%。8羽のときは23%）。 */
const CPU_SUM_V32: CpuSums = { ...CPU_SUM_V29, kessho: 26.4 };

/** 版29（D428）から、KAMO CUP の空き枠に入る名物のカモの、1区間ごとの足し前（合計で 24 → 27。版31までの G1 の相手と同じ強さ）。 */
const LEGEND_LIFT = 1;
/** その決まりの版の、名物のカモの1区間ごとの足し前。 */
export const legendLift = (rules: number): number => (rules >= STAMINA_RULES ? LEGEND_LIFT : 0);

/** その決まりの版の CPU の強さの表（版3までは、表でなく強さの式で決めるので undefined）。final は、最後の1戦（KAMO DERBY）か（G1 と同じ格で走るが、版26でも強くしない）。 */
export function cpuSumsFor(rules: number, final = false): CpuSums | undefined {
  if (rules >= FIELD_RULES && !final) return CPU_SUM_V32;
  if (rules >= STAMINA_RULES) return final ? FINAL_SUM_V29 : CPU_SUM_V29;
  if (rules >= WONDER_RULES && !final) return CPU_SUM_V26;
  if (rules >= LADDER_RULES) return CPU_SUM_V16;
  return rules >= FIELD_BALANCE_RULES ? CPU_SUM_V4 : undefined;
}
