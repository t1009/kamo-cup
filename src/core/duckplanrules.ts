/** 出走前の札の決まりの数（版19。D397）。duckrace.ts から読むので、ここからは読み込まない。 */
import { AIM_RULES } from './duckrules.ts';

/** 出走前の札: 勝ちにいく・きたえる・格上に挑む。 */
export type Plan = 'win' | 'drill' | 'up';

/** 札ごとの、調教の伸びの倍率と、そのレースの調子（速さの割合。きたえた日は疲れて少し遅い。cond は版32まで。版33からは ducktired.ts）。シミュレーションで決めた。 */
export const PLAN_EFFECT: Record<Plan, { grow: number; cond: number }> = {
  win: { grow: 1, cond: 0 },
  drill: { grow: 2.5, cond: -0.1 },
  up: { grow: 1, cond: 0 },
};

/** その札のレースの調子（札のない版18までは 0）。 */
export const planCond = (p: Plan | undefined): number => (p ? PLAN_EFFECT[p].cond : 0);
/** 突発の出来事（コツの日・併せ鴨）か会心の調教の日の、「きたえる」の伸びにさらにかける倍率。 */
export const CHANCE_GROW = 2;
/** 版25からの「きたえる」の伸びにかける割合（G1 の仕上げで勝ちやすくなる分を戻す。D415）。 */
const AIM_GROW = 0.7;
/** その札の調教の伸びの倍率（chance は、突発の出来事か会心の調教の日。rules は決まりの版）。 */
export const planGrow = (p: Plan, chance: boolean, rules: number): number =>
  PLAN_EFFECT[p].grow * (chance ? CHANCE_GROW : 1) * (p === 'drill' && rules >= AIM_RULES ? AIM_GROW : 1);

/** 信頼が1上がるまでのレースの数（いっしょに走るほど、読みメモが読めるようになる。版18までは「ふれあう」をした数）。 */
export const RACES_PER_TRUST = 2;
