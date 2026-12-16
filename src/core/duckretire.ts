/**
 * 重賞を勝ったカモの引退の決まり（D299・D379）。
 * 12/16 までの卵（D299）: 重賞（G3・G2・G1）を勝ったカモは、4着以下が続いても引退せず、6着以下を1回とったら引退。
 * 12/17 の卵から（D379。持ち主の「重賞勝って6着以下即引退って微妙。2連続6着以下で引退、3連続4着以下での引退がいい」）:
 * 6着以下が2回続くか、4着以下が3回続いたら引退（4着以下の続きは、勝っていないカモと同じ数え方）。
 * D377 の「版11は6着以下が3回続いたら」は、始まる前（12/21 から）にこれに置きかえた（3回だと重賞を勝ったカモの半分が1日20戦まで走った）。
 */
import { tailRunBy } from './streak.ts';

/** 1戦の、格と着順（duckrace.ts の RaceRecord の一部）。 */
interface Run {
  stage: string;
  place: number;
}

/** 重賞を勝ったカモが引退する着順（この着順以下。D299）。 */
export const GRADED_WINNER_OUT_PLACE = 6;
/** 重賞を勝ったカモの引退を、6着以下の2回・4着以下の3回の続きにする卵の日（D379）。 */
const GRADED_STREAK_FROM = '2026-12-17';
/** 12/17 の卵からの、重賞を勝ったカモが GRADED_WINNER_OUT_PLACE 着以下を何回続けたら引退か（D379）。 */
export const GRADED_OUT_STREAK = 2;

/** 重賞（G3・G2・G1）の格。 */
const GRADED_STAGES: ReadonlySet<string> = new Set(['junkessho', 'g2', 'kessho']);

/** 重賞（G3・G2・G1）を勝ったことがあるか（D299）。 */
export function wonGraded(races: readonly Run[]): boolean {
  return races.some((r) => r.place === 1 && GRADED_STAGES.has(r.stage));
}

/** その日の卵で、重賞を勝ったカモの引退が「6着以下2回・4着以下3回の続き」の決まりか（D379）。 */
export function gradedStreakRule(date: string): boolean {
  return date >= GRADED_STREAK_FROM;
}

/** 重賞を勝ったカモが、GRADED_WINNER_OUT_PLACE 着以下を何回続けたら引退か（12/16 までの卵は1回）。 */
export function gradedOutNeed(date: string): number {
  return gradedStreakRule(date) ? GRADED_OUT_STREAK : 1;
}

/** 最後から何回続けて GRADED_WINNER_OUT_PLACE 着以下か（格は問わない。勝ったレースで切れるので、重賞を勝ったあとの数になる）。 */
export function gradedOutRun(races: readonly Run[]): number {
  return tailRunBy(races, (r) => r.place >= GRADED_WINNER_OUT_PLACE);
}
