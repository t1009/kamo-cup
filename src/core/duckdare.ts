/**
 * 挑んだ負けは、引退の数に入らない（決まりの版35。D458。持ち主の「挑んだ大敗は数えない形で作って」）: 格上の札と G1 の札で負けても、
 * 「6着以下の2回続き」「4着以下の3回続き」に足さない。続きを切りもしない（はさんだだけになる）。
 * 挑んで5着は、6着以下の負けではないので、「6着以下の続き」はふつうに切れる（「4着以下の続き」は、足しも切りもしない）。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { isUpGrade } from './duckgrades.ts';
import type { Plan } from './duckplanrules.ts';
import { GRADED_WINNER_OUT_PLACE, gradedOutRun } from './duckretire.ts';
import { DARE_RULES, rulesOf } from './duckrules.ts';

/** 数えるのに見る、1戦の記録。 */
interface Run {
  stage: string;
  place: number;
  plan?: Plan;
}

/** 続きに数えない負けか（挑んだレースで、from 着以下。from は、どちらの続きを数えているか）。 */
export const isForgiven = (c: { date: string }, r: Run, from: number): boolean => rulesOf(c) >= DARE_RULES && r.plan === 'up' && r.place >= from;

/** 最後から何回続けて6着以下か（挑んだ負けは、はぶいて数える）。 */
export const bigLossRun = (c: { date: string; races: readonly Run[] }): number =>
  gradedOutRun(c.races.filter((r) => !isForgiven(c, r, GRADED_WINNER_OUT_PLACE)));

/** 引退の予告を試すときの札: そのクラスのカモが、この格を走るなら「挑む」札か（レースの格だけでは分からないので補う。版34までは要らない）。 */
export const darePlan = (c: { date: string; stage: string }, grade: string): { plan?: Plan } =>
  rulesOf(c) >= DARE_RULES && isUpGrade(c.stage, grade) ? { plan: 'up' } : {};
