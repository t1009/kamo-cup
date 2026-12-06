/**
 * 自分のカモを追うカメラ（D341・D354。D359 でロング動画から出して、Remotion のショートでも使う）。録画のレースの絵の場所と、レース中の自分のカモの場所の記録（shorts-kit.ts の sampleMine）から、
 * 出力のコマごとに、切り出す四角の左上（CSS）を決める。ロング動画（duck-guide-video.ts）と Remotion のショート（remotion-frames.ts）で同じものを使う。
 */
import type { RecMine, RecRect } from './rec-marks.ts';

/** 自分のカモの絵の中心（描いた場所から、ドット）。 */
const MINE_CENTER = { x: 8, y: 2 };
/** レースの絵の、ドット1つの CSS の大きさ（2倍で描いている）。 */
const RACE_DOT = 2;
/** 追うカメラのなめらかさ（1コマで、目あてとの差の何割だけ寄せるか）。 */
const FOLLOW_EASE = 0.15;
/** 追うカメラを、場面の頭の何秒前から動かしておくか（なめらかさ 0.15 なら、1秒で目あてに追いつく。D354）。 */
const FOLLOW_WARM_SEC = 2;

/** v を lo から hi のあいだに収める。 */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * 時刻 w（手元の時計の秒）の自分のカモの中心（CSS）: その時刻より前の、いちばん新しい記録（記録より前なら最初の記録）。記録がなければ null。
 * 追うカメラと、サムネイルの「このカモ」の矢印（scripts/build-thumb.ts。D368）が同じものを使う。
 */
export function mineAt(rect: RecRect, mine: readonly RecMine[], w: number): { x: number; y: number } | null {
  let m = mine[0];
  for (const r of mine) if (r.w <= w) m = r;
  return m ? { x: rect.x + (m.x + MINE_CENTER.x) * RACE_DOT, y: rect.y + (m.y + MINE_CENTER.y) * RACE_DOT } : null;
}

/**
 * 自分のカモを追う切り出しの左上（CSS）を、出力のコマごとに決める（なめらかに寄せる。レースの絵の外には出さない）。
 * @param times 出力のコマごとの時刻（自分のカモの記録と同じ、手元の時計の秒）
 * @param rect レースの絵の場所（CSS）
 * @param mine 自分のカモの場所の記録（手元の時計の秒と、絵の画素）
 * @param size 切り出しの大きさ（CSS）
 * @param fps 録画から選ぶコマの数／秒（ふつうは出力と同じ。ゆっくり見せる場面は多い。video/kit.ts の sourceFps。場面の頭の前から動かしておく分のコマの数にも使う。整数）
 */
export function followPositions(
  times: readonly number[],
  rect: RecRect,
  mine: readonly RecMine[],
  size: { w: number; h: number },
  fps: number,
): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let current: { x: number; y: number } | null = null;
  // 場面の頭の FOLLOW_WARM_SEC 秒前から、カメラを動かしておく（前の場面から続くとき、つなぎめでカメラがはね戻らない。D354）
  const first = times[0] ?? 0;
  const warm = Array.from({ length: FOLLOW_WARM_SEC * fps }, (_, k) => first - FOLLOW_WARM_SEC + k / fps);
  for (const [k, w] of [...warm, ...times].entries()) {
    const c = mineAt(rect, mine, w) ?? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const [cx, cy] = [c.x, c.y];
    const want = {
      x: clamp(cx - size.w / 2, rect.x, rect.x + rect.width - size.w),
      y: clamp(cy - size.h / 2, rect.y, rect.y + rect.height - size.h),
    };
    current = current ? { x: current.x + (want.x - current.x) * FOLLOW_EASE, y: current.y + (want.y - current.y) * FOLLOW_EASE } : want;
    if (k >= warm.length) out.push({ x: Math.round(current.x), y: Math.round(current.y) });
  }
  return out;
}
