/** 画素の板に文字を置くときの、幅の合わせ方と寄せ方（引退カードと「競走ガモに生まれたら」で使う。D430 で kamo-card.ts から分けた）。 */
import type { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';

/** 幅 dots（倍率をかける前）のものが収まる、いちばん大きい倍率（どれも収まらなければ、いちばん小さいもの）。 */
export function scaleFor(dots: number, width: number, scales: readonly number[]): number {
  return scales.find((s) => dots * s <= width) ?? scales.at(-1)!;
}

/** 文字が幅に収まる、いちばん大きい倍率（どれも収まらなければ、いちばん小さいもの）。 */
export function fitScale(text: string, width: number, scales: readonly number[]): number {
  return scaleFor(textWidth(text), width, scales);
}

/** 文字を左右の真ん中に書く。 */
export function drawCenter(r: Raster, s: string, cx: number, y: number, key: string, scale: number): void {
  drawText(r, s, cx - Math.round((textWidth(s) * scale) / 2), y, key, scale);
}

/** 文字を右寄せで書く。 */
export function drawRight(r: Raster, s: string, right: number, y: number, key: string, scale: number): void {
  drawText(r, s, right - textWidth(s) * scale, y, key, scale);
}

/** 影つきの文字を書く。 */
export function drawShadowed(r: Raster, text: string, x: number, y: number, tones: readonly [ink: string, shadow: string], scale: number): void {
  drawText(r, text, x + scale, y + scale, tones[1], scale);
  drawText(r, text, x, y, tones[0], scale);
}
