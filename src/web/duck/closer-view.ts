/**
 * G1 の1着に、前より近づいたこと（D454。レビューの「差は縮んだのに、画面は言わない」）。G1 のクラスで勝てない日が続いても、進んでいることが見える。
 */
import { clockSec } from '../../core/duckclock.ts';
import { courseLength, coursesFor } from '../../core/duckcourse.ts';
import type { Career, RaceRecord } from '../../core/duckrace.ts';
import { t as tr } from './i18n.ts';

/** 言う、いちばん小さいちぢみ（秒。画面の時計の1目盛り）。 */
const LEAST_SEC = 0.1;
/** 秒の差を、画面の時計の1目盛りに丸める。 */
const TENTHS_PER_SEC = 10;

/** その G1 の長さ（m。記録にコースがなければ undefined）。 */
function metersOf(date: string, race: RaceRecord): number | undefined {
  const course = coursesFor(date, 'kessho').find((x) => x.id === race.course);
  return course && courseLength(course);
}

/** 最後の1戦が負けた G1 で、これまでの、同じ長さのいちばん惜しかった G1 より1着との差がちぢんでいれば、その文（なければ空）。 */
export function g1Closer({ date, races }: Pick<Career, 'date' | 'races'>): string {
  const finals = races.filter((r) => r.stage === 'kessho' && r.cup === undefined);
  const last = finals.at(-1);
  if (!last || last !== races.at(-1) || last.place === 1 || last.margin === undefined) return '';
  const past = finals.slice(0, -1);
  if (past.some((r) => r.place === 1)) return '';
  // コースは挑むたびに変わる（版34。D455）ので、長さのちがう G1 の秒の差とは、くらべない
  const meters = metersOf(date, last);
  const gaps = past.flatMap((r) => (r.margin === undefined || metersOf(date, r) !== meters ? [] : [clockSec(r.margin)]));
  const closer = Math.round((Math.min(...gaps) - clockSec(last.margin)) * TENTHS_PER_SEC) / TENTHS_PER_SEC;
  return Number.isFinite(closer) && closer >= LEAST_SEC ? tr('G1 の1着に、前より {n}秒 近づいた', { n: closer.toFixed(1) }) : '';
}
