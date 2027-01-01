/**
 * レースの時計（D389）: 画面に出す秒数。
 * レースの計算は見やすいテンポ（300m を9秒ほど）で進むので、その秒のまま出すと時速120kmほどになり、カモの速さではなかった
 * （持ち主の「時速換算したらカモの走るスピードじゃないとおもうよ」）。画面に出すタイムと着差だけ、カモらしい速さ（時速20kmほど）の時計に読みかえる。
 * 計算と記録（tick・着差の秒・わざの覚え方の境目）は前のままなので、着順も、前のレースの再現も変わらない。
 */
import { SECTIONS, type Course } from './duckcourse.ts';

/** 1秒あたりの tick 数（レースの計算と再生）。 */
export const TICKS_PER_SEC = 16;
/**
 * 1着と2着のゴールの差がこれより小さい（tick）と、写真判定の札を出す（D365）。引退のふりかえりの「くちばし差」も同じ境目
 * （前は 0.1 秒＝1.6 tick で、画面の時計では 0.6秒もあいて見えた。D389。次の 0.6 tick でも、結果に「2着に 0.2秒差」と出て、写真がいらないと言われた。いまは画面の 0.1秒。D460）。
 */
export const PHOTO_FINISH_TICKS = 0.3;
/** 1着との差（レースの時計の秒）がこれより大きければ、「あと少し」「あと一歩」とは言わない（D456・D457）。 */
export const ALMOST_SEC = 1.5;
/** 計算の1秒が、レースの時計で何秒か。陸・水・空で同じにする（区間ごとに変えると、合計のタイムが着順と合わなくなる）。 */
const CLOCK_SCALE = 6;
/** 1分の秒数。 */
const MINUTE_SEC = 60;
/** 0.1 秒で丸めるための倍率。 */
const TENTH = 10;
/** 「1:05.0」の、秒のところの文字数。 */
const SEC_CHARS = 4;

/** 0.1 秒を1とした整数に丸める。 */
const tenths = (sec: number): number => Math.round(sec * TENTH);

/** 計算の秒（着差など）を、レースの時計の秒にする（0.1 秒で四捨五入）。 */
export const clockSec = (sec: number): number => tenths(sec * CLOCK_SCALE) / TENTH;

/** レースの時計の秒を書く（1分までは「54.6」、1分からは「1:31.2」）。 */
export function clockText(sec: number): string {
  const all = tenths(sec);
  const min = Math.floor(all / (MINUTE_SEC * TENTH));
  const rest = (all / TENTH - min * MINUTE_SEC).toFixed(1);
  return min ? `${String(min)}:${rest.padStart(SEC_CHARS, '0')}` : rest;
}

/** 1着との差（レースの時計の秒）: 結果の画面で見せた差（gap）が記録にあれば、それを使う。前の記録は、計算の秒から出す（丸め方がちがうので、0.1秒ずれることがある）。 */
export const clockGap = ({ gap, margin }: { gap?: number; margin?: number }): number | undefined =>
  gap ?? (margin === undefined ? undefined : clockSec(margin));

/** 1羽の合計のタイム（clockTable の3つの和。レースの時計の秒）。 */
export const clockTotal = (row: readonly number[]): number => tenths(row.reduce((sum, sec) => sum + sec, 0)) / TENTH;

/** 区間タイムの表の a と b の、合計の差（レースの時計の秒。a がおそいほど大きい）。 */
export const tableGap = (a: readonly number[], b: readonly number[]): number => tenths(clockTotal(a) - clockTotal(b)) / TENTH;

/**
 * 1羽の区間タイム（レースの時計の秒。[陸, 水, 空]。D276）。境目を通った時刻を 0.1 秒で四捨五入してから差をとるので、
 * 足すとゴールの時刻に合い、合計は着順どおりに並ぶ。
 * @param cross 区間の境目を通った tick（コースの順）
 */
export function clockTable(cross: readonly number[], course: Pick<Course, 'segments'>): number[] {
  const out = [0, 0, 0];
  let last = 0;
  for (const [k, segment] of course.segments.entries()) {
    const at = tenths((cross[k]! / TICKS_PER_SEC) * CLOCK_SCALE);
    out[SECTIONS.indexOf(segment.kind)]! += at - last;
    last = at;
  }
  return out.map((x) => x / TENTH);
}
