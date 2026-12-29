/** 横に流れる絵の場所の計算（「競走ガモに生まれたら」と、最初の画面の映像で使う）。 */

/** 0 以上 width 未満にそろえる（横に流れる物が、反対のはしから出てくるように）。 */
export const wrapAt = (x: number, width: number): number => ((x % width) + width) % width;
