/**
 * 重賞を勝ったカモの引退の決まり（D299・D377）。
 * 版5〜10（D299）: 重賞（G3・G2・G1）を勝ったカモは、4着以下が続いても引退せず、6着以下を1回とったら引退。
 * 版11（D377。持ち主の「晩成型なのに、重賞勝って次戦で6着で引退してしまった。引退基準は3戦連続6着以下にしたほうがいい」）:
 * 6着以下が3回続いたら引退（4着・5着をはさめば数え直し）。勝っていないカモ（4着以下が3回続いたら引退）より早く引退しないように。
 */
import { tailRunBy } from './streak.ts';
import { WAZA50_RULES } from './duckwaza.ts';

/** 1戦の、格と着順（duckrace.ts の RaceRecord の一部）。 */
interface Run {
  stage: string;
  place: number;
}

/** 重賞を勝ったカモが引退する着順（この着順以下。D299）。 */
export const GRADED_WINNER_OUT_PLACE = 6;
/** 版11の、重賞を勝ったカモが GRADED_WINNER_OUT_PLACE 着以下を何回続けたら引退か（D377）。 */
const GRADED_OUT_STREAK_V11 = 3;
/** 6着以下の続きで引退する決まりの版（D377。版11）。 */
const GRADED_STREAK_RULES = WAZA50_RULES;

/** 重賞（G3・G2・G1）の格。 */
const GRADED_STAGES: ReadonlySet<string> = new Set(['junkessho', 'g2', 'kessho']);

/** 重賞（G3・G2・G1）を勝ったことがあるか（D299）。 */
export function wonGraded(races: readonly Run[]): boolean {
  return races.some((r) => r.place === 1 && GRADED_STAGES.has(r.stage));
}

/** 重賞を勝ったカモが、GRADED_WINNER_OUT_PLACE 着以下を何回続けたら引退か（その決まりの版で。版10までは1回）。 */
export function gradedOutNeed(rules: number): number {
  return rules >= GRADED_STREAK_RULES ? GRADED_OUT_STREAK_V11 : 1;
}

/** 最後から何回続けて GRADED_WINNER_OUT_PLACE 着以下か（格は問わない。勝ったレースで切れるので、重賞を勝ったあとの数になる）。 */
export function gradedOutRun(races: readonly Run[]): number {
  return tailRunBy(races, (r) => r.place >= GRADED_WINNER_OUT_PLACE);
}
