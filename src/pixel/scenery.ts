/**
 * カモのまわりの絵の部品（最初の画面の映像 top-film.ts と、出走前・作戦・結果の絵 duck-stage.ts で使う。D440）: 紙ふぶき・雲・砂ぼこり・波・主役の目印。
 * 場所はどれもドットで、seconds は場面が始まってからの秒。
 */
import { SPRITES } from '../generated/art.ts';
import type { Raster } from './raster.ts';
import { wrapAt } from './wrap.ts';

/** 紙ふぶきと観客の色。 */
export const CONFETTI = ['yellow', 'rose', 'sky', 'cream'] as const;

/** 横に流れるものの場所（反対のはしから出す。ドットにそろえる）。 */
export const wrap = (x: number, width: number): number => Math.round(wrapAt(x, width));

/** ふってくる紙ふぶき（deep は、ふる高さ）。 */
export function drawConfetti(r: Raster, deep: number, seconds: number): void {
  for (let k = 0; k < r.w / 5; k++) r.rect((k * 47) % r.w, (k * 29 + Math.floor(seconds * 40)) % deep, 2, k % 3 ? 2 : 4, CONFETTI[k % 4]!);
}

/** 流れる雲（heights は1つずつの高さ、shift は左へ流れた長さ）。 */
export function drawClouds(r: Raster, heights: readonly number[], shift: number): void {
  for (const [k, y] of heights.entries()) r.sprite(SPRITES.kumo!, wrap(k * 80 - shift, r.w + 30) - 20, y);
}

/** 走るカモの後ろの砂ぼこり（left はカモの左のはし、floor は足もと）。 */
export function drawDust(r: Raster, left: number, floor: number, seconds: number): void {
  for (let k = 0; k < 6; k++) r.rect(Math.round(left - 6 - ((seconds * 70 + k * 9) % 34)), floor - 2 - (k % 3) * 3, 2, 2, 'cream');
}

/** 水面に流れる波（top から deep の深さまで）。 */
export function drawWaves(r: Raster, top: number, deep: number, seconds: number): void {
  for (let k = 0; k < r.w / 10; k++) r.rect(wrap(k * 31 - seconds * 90, r.w), top + ((k * 7) % deep), 6, 1, 'sky');
}

/** 主役の目印（下向きの赤い三角。middle はまんなか、size は高さ）。 */
export function drawMark(r: Raster, middle: number, top: number, size: number): void {
  for (let k = 0; k < size; k++) r.rect(middle - size + k, top + k, (size - k) * 2, 1, 'red');
}
