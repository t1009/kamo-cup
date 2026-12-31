/**
 * G1 の1着に、前より近づいたこと（D454。レビューの「差は縮んだのに、画面は言わない」）。G1 のクラスで勝てない日が続いても、進んでいることが見える。
 */
import { clockSec } from '../../core/duckclock.ts';
import type { RaceRecord } from '../../core/duckrace.ts';
import { t as tr } from './i18n.ts';

/** 言う、いちばん小さいちぢみ（秒。画面の時計の1目盛り）。 */
const LEAST_SEC = 0.1;
/** 秒の差を、画面の時計の1目盛りに丸める。 */
const TENTHS_PER_SEC = 10;

/** 最後の1戦が負けた G1 で、これまでのいちばん惜しかった G1 より1着との差がちぢんでいれば、その文（なければ空）。 */
export function g1Closer(races: readonly RaceRecord[]): string {
  const finals = races.filter((r) => r.stage === 'kessho' && r.cup === undefined);
  const last = finals.at(-1);
  const past = finals.slice(0, -1);
  if (!last || last !== races.at(-1) || last.place === 1 || last.margin === undefined || past.length === 0) return '';
  if (past.some((r) => r.place === 1)) return '';
  const gaps = past.flatMap((r) => (r.margin === undefined ? [] : [clockSec(r.margin)]));
  const closer = Math.round((Math.min(...gaps) - clockSec(last.margin)) * TENTHS_PER_SEC) / TENTHS_PER_SEC;
  return Number.isFinite(closer) && closer >= LEAST_SEC ? tr('G1 の1着に、前より {n}秒 近づいた', { n: closer.toFixed(1) }) : '';
}
