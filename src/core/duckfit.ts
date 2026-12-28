/**
 * 3枚の札のコースを、読みメモでくらべる（決まりの版31。D434）。
 * 前は札ごとに「合いそう」を出していて、8戦目からは4日に3日、3枚とも「合いそう」になり、くらべられなかった。
 */
import { courseLength } from './duckcourse.ts';
import { weatherFit, type Memo } from './duckmemo.ts';
import type { RaceOption } from './duckrace.ts';

/** いちばん合う・ふつう・合わなそう。 */
export type CardFit = 'best' | 'mid' | 'poor';
/** 点の差が same より小さければ、どれも同じ。いちばん低い札は、いちばん高い札と poor 以上はなれたら「合わなそう」。 */
const GAP = { same: 0.2, poor: 0.6 } as const;

/** 点を丸める細かさ（区間を足す順で出る小数の誤差を、ちがいと見なさない）。 */
const STEPS_PER_POINT = 1000;

/** コースの合い方の点（区間の長さで重みをつけた、手がかりの点の平均 ＋ 天気）。まだ読めない区間があれば null。 */
function scoreOf(memo: Memo, { course, weather }: RaceOption): number | null {
  const total = courseLength(course);
  let sum = weatherFit(memo, weather);
  for (const { kind, len } of course.segments) {
    const { average } = memo.sections[kind];
    if (average === undefined) return null;
    sum += (average * len) / total;
  }
  return Math.round(sum * STEPS_PER_POINT) / STEPS_PER_POINT;
}

/** 札のレースごとの、合い方（くらべられなければ、ぜんぶ null）。 */
export function compareFits(races: readonly RaceOption[], memo: Memo): (CardFit | null)[] {
  const scores = races.map((race) => scoreOf(memo, race)).filter((x) => x !== null);
  const [best, worst] = [Math.max(...scores), Math.min(...scores)];
  if (scores.length < races.length || best - worst < GAP.same) return races.map(() => null);
  return scores.map((x) => {
    if (x === best) return 'best';
    return x === worst && best - worst >= GAP.poor ? 'poor' : 'mid';
  });
}
