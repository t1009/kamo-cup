/**
 * 育てるとスタミナもつく決まり（版29。D428）。
 * 前は、卵のスタミナ（5〜6）が引退まで変わらず、G1 の相手（平均 9.4）と、最後の区間で約0.9秒の差がついていた。しかも、札にも結果にも出ていなかった。
 */
import type { Plan } from './duckplanrules.ts';
import { STAMINA_RULES } from './duckrules.ts';

/** 札ごとの、1戦でつくスタミナ（着順にはよらない。能力の上限は 10）。 */
const STAMINA_GROW: Record<Plan, number> = { win: 0, drill: 0.3, up: 0.2 };
/** 育ててつくスタミナの上限。 */
const STAMINA_MAX = 9.5;

/** その札で1戦を走ったあとのスタミナ（札のない前の決まりの記録では変わらない）。 */
export function staminaAfter(rules: number, stamina: number, plan: Plan | undefined): number {
  if (rules < STAMINA_RULES || !plan) return stamina;
  return Math.max(stamina, Math.min(STAMINA_MAX, stamina + STAMINA_GROW[plan]));
}
