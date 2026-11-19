/**
 * タイトルのロゴを描く（ドット絵）。手持ちのドット文字（DotGothic16 を16ドットの格子にしたもの）を整数倍にし、
 * 黒い縁取り・影・2色の塗り分け（上と下で色を変える。グラデーションは使わない）・ハイライトの線を付ける。
 */
import { Raster, keyIndex } from './raster.ts';
import { charWidth, drawText } from './text.ts';

export interface WordmarkStyle {
  /** 文字の倍率（整数）。 */
  scale: number;
  /** 塗りの上半分・下半分の色。 */
  top: string;
  bottom: string;
  /** 縁取りの色と太さ（ドット）。 */
  outline: string;
  outlineWidth: number;
  /** 影の色とずらし（ドット）。 */
  shadow: string;
  shadowOffset: number;
  /** 上の縁に入れるハイライトの色（なしは null）。 */
  highlight: string | null;
  /** 太字（文字の格子で右と下に1ドット広げてから拡大する）。 */
  bold?: boolean;
  /** 字と字の間（文字の格子のドット）。既定は太字なら1。 */
  tracking?: number;
}

/**
 * 文字列のロゴを r の (x, y) に描く。
 * @returns 描いた幅（ドット）
 */
export function drawWordmark(r: Raster, text: string, x: number, y: number, st: WordmarkStyle): number {
  const pad = st.bold ? 1 : 0;
  const track = st.tracking ?? pad;
  const chars = Array.from(text);
  const gw = chars.reduce((a, ch) => a + charWidth(ch), 0) + track * Math.max(0, chars.length - 1) + pad;
  const gh = 16 + pad;
  const w = gw * st.scale;
  const h = gh * st.scale;
  // 文字の形を取り出す（1倍で別の板に白で描き、白の画素を形とみなす。太字なら右と下に広げる）
  const tmp = new Raster(gw, gh, 'ink');
  let cx = 0;
  for (const ch of chars) {
    drawText(tmp, ch, cx, 0, 'white', 1);
    cx += charWidth(ch) + track;
  }
  const white = keyIndex('white');
  const g = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < gw && gy < gh && tmp.data[gy * gw + gx] === white;
  const gb = (gx: number, gy: number) => g(gx, gy) || (pad > 0 && (g(gx - 1, gy) || g(gx, gy - 1) || g(gx - 1, gy - 1)));
  const mask = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < w && yy < h && gb(Math.floor(xx / st.scale), Math.floor(yy / st.scale));
  // 文字の上下の端（塗り分けの境目を決める）
  let top = h;
  let bottom = 0;
  for (let yy = 0; yy < h; yy++)
    for (let xx = 0; xx < w; xx++)
      if (mask(xx, yy)) {
        top = Math.min(top, yy);
        bottom = Math.max(bottom, yy);
      }
  const mid = top + Math.round((bottom - top) * 0.55);
  const o = st.outlineWidth;
  const paint = (dx: number, dy: number, key: (xx: number, yy: number) => string | null) => {
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++) {
        if (!mask(xx, yy)) continue;
        const k = key(xx, yy);
        if (k) r.rect(x + xx + dx, y + yy + dy, 1, 1, k);
      }
  };
  // 影 → 縁取り → 塗り → ハイライト
  for (let dy = -o; dy <= o; dy++) for (let dx = -o; dx <= o; dx++) paint(dx + st.shadowOffset, dy + st.shadowOffset, () => st.shadow);
  for (let dy = -o; dy <= o; dy++) for (let dx = -o; dx <= o; dx++) paint(dx, dy, () => st.outline);
  paint(0, 0, (_, yy) => (yy < mid ? st.top : st.bottom));
  if (st.highlight) {
    const hl = st.highlight;
    paint(0, 0, (xx, yy) => (!mask(xx, yy - st.scale) && yy < mid ? hl : null));
  }
  return w;
}
