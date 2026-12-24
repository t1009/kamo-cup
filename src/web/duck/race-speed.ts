/**
 * レースを見せる速さ（D390）。計算どおりに流すと、60m は3秒ほどで終わり、実況を読む間もない。
 * 版14の短いコースは、短いほどゆっくり流す（変えるのは見せ方だけで、着順とタイムは同じ）。
 */
import { courseLength, type Course } from '../../core/duckrace.ts';

/** 前の日までのコース（240〜420m）の再生の速さ（1 で計算どおり。少しゆっくり見せて、追い上げや競り合いを見やすくする。D098）。 */
const BASE_SPEED = 0.8;
/** 計算での、カモのおよその速さ（1秒に m）。 */
const RUN_M_PER_SEC = 25;
/** 短いコースを、ゴールまで見せる秒数: どのコースでもかける分と、1m ごとに足す分（60m で8秒・120m で11秒・180m で13秒・240m で16秒ほど）。 */
const WATCH = { base: 6, perM: 0.04 } as const;
/** ゴール前のスローを始める、ゴールまでの距離（m）と、短いコースでの全長に対する割合。 */
const GOAL_SLOW = { m: 22, share: 0.12 } as const;

/** そのコースの再生の速さ（1 で計算どおり）。 */
export function playSpeed(course: Course): number {
  if (course.paceLen === undefined) return BASE_SPEED;
  const total = courseLength(course);
  return Math.min(BASE_SPEED, total / RUN_M_PER_SEC / (WATCH.base + WATCH.perM * total));
}

/** ふだんの速さ（BASE_SPEED）の何倍で流すか（レースの見本も、短いコースは同じだけゆっくりにする）。 */
export const playRate = (course: Course): number => playSpeed(course) / BASE_SPEED;

/** ゴール前のスローを始める、ゴールまでの距離（m）。 */
export const goalSlowM = (raceM: number): number => Math.min(GOAL_SLOW.m, raceM * GOAL_SLOW.share);
