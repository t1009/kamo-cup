/**
 * ゴール前の2倍の寄りで、どこを映すか（D232。持ち主の「ゴール時の拡大がちょっと内と外で大きく分かれたときが、わかりにくい」）。
 * 先頭と横に近いカモ（ゴールを争っているカモ）の全員が、2倍の枠に入るときだけ寄る。入らない（内と外に分かれた）ときは寄らない。
 */

/** 囲む範囲（画素）。 */
export interface ZoomBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * 寄るなら、映す範囲（争っているカモを囲む）。寄らないなら null。
 * @param pts カモの絵の位置（出走表の添字の順）
 * @param order 前にいる順の添字（先頭から）
 * @param main 見るカモ（自分のカモ。見物なら先頭）
 * @param fw 枠に入れられる横の広さ（画素）。先頭からこの広さの中にいるカモを「争っている」とする
 * @param fh 枠に入れられる縦の広さ（画素）
 */
export function goalZoomBox(pts: readonly { x: number; y: number }[], order: readonly number[], main: number, fw: number, fh: number): ZoomBox | null {
  const lead = order[0];
  if (lead === undefined) return null;
  const leadX = pts[lead]!.x;
  const fight = order.filter((i) => leadX - pts[i]!.x <= fw);
  if (fight.length < 2 || !fight.includes(main)) return null;
  const xs = fight.map((i) => pts[i]!.x);
  const ys = fight.map((i) => pts[i]!.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  return box.y1 - box.y0 <= fh ? box : null;
}
