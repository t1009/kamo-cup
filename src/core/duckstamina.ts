/**
 * 育てるとスタミナもつく決まり（版29。D428）。
 * 前は、卵のスタミナ（5〜6）が引退まで変わらず、G1 の相手（平均 9.4）と、最後の区間で約0.9秒の差がついていた。しかも、札にも結果にも出ていなかった。
 */
import type { Plan } from './duckplanrules.ts';
import { LAST_CUP_RULES, STAMINA_RULES } from './duckrules.ts';

/** 版29の、札ごとの、1戦でつくスタミナ（着順にはよらない。能力の上限は 10）。 */
const STAMINA_GROW_V29: Readonly<Record<Plan, number>> = { win: 0, drill: 0.3, up: 0.2 };
/** 版30（D432）から。版29では、きたえつづけて G1 に挑むカモの6割半が G1 を勝った（前の決まりでは3割ほど）ので、減らした。 */
const STAMINA_GROW_V30: Readonly<Record<Plan, number>> = { win: 0, drill: 0.15, up: 0.15 };
/** 育ててつくスタミナの上限。 */
const STAMINA_MAX = 9.5;

/** その札で1戦を走ったあとのスタミナ（札のない前の決まりの記録では変わらない）。 */
export function staminaAfter(rules: number, stamina: number, plan: Plan | undefined): number {
  if (rules < STAMINA_RULES || !plan) return stamina;
  const grow = rules >= LAST_CUP_RULES ? STAMINA_GROW_V30 : STAMINA_GROW_V29;
  return Math.max(stamina, Math.min(STAMINA_MAX, stamina + grow[plan]));
}
