/** 牧場の絵の部品（出走前・結果の絵 duck-stage.ts と、お別れの絵 bye-stage.ts で使う。D460 で duck-stage.ts から分けた）: 丘と草・柵・夕日・表彰台・スタンドの観客・雨。 */
import type { Raster } from './raster.ts';
import { CONFETTI, wrap } from './scenery.ts';

/** 1秒に speed 回、0 と 1 を行き来する。 */
export const beatOf = (seconds: number, speed: number): number => Math.floor(seconds * speed) % 2;

/** 遠くの丘と、草の地面（floor は、地面の上のはし）。 */
export function meadow(r: Raster, floor: number, ground: string): void {
  for (let x = 0; x < r.w; x++) {
    const high = 7 + Math.round(4 * Math.sin(x / 17) + 3 * Math.sin(x / 7.3));
    r.rect(x, floor - high, 1, high, ground === 'moss' ? 'ink' : 'moss');
  }
  r.rect(0, floor, r.w, r.h - floor, ground);
  const deep = Math.max(4, r.h - floor - 6);
  for (let k = 0; k < r.w / 7; k++) r.rect((k * 41) % r.w, floor + 4 + ((k * 13) % deep), 3, 1, ground === 'moss' ? 'leaf' : 'moss');
}

/** 牧場の柵。 */
export function fence(r: Raster, floor: number): void {
  r.rect(0, floor - 9, r.w, 2, 'cream');
  r.rect(0, floor - 4, r.w, 2, 'cream');
  for (let x = 6; x < r.w; x += 18) r.rect(x, floor - 11, 3, 13, 'white');
}

/** 丸い日（middle・top は、まんなかと上のはし、size は直径）。 */
export function drawSun(r: Raster, middle: number, top: number, size: number): void {
  const half = size / 2;
  for (let k = 0; k < size; k++) {
    const wide = Math.round(Math.sqrt(half * half - (k - half + 0.5) ** 2));
    r.rect(middle - wide, top + k, wide * 2, 1, 'yellow');
  }
}

/** 夕焼けの空（上から、暮れはじめ・だいだい・もも色）と、沈む夕日と、横にのびる雲。sun は、夕日のまんなか・上のはし・直径。 */
export function sunset(r: Raster, floor: number, seconds: number, sun: readonly [number, number, number]): void {
  r.rect(0, 0, r.w, r.h, 'orange');
  // くちばし（だいだい）のうしろは、もも色（同じ色の空に溶けて、くちばしが消えていた。D459）
  r.rect(0, 0, r.w, Math.round(floor * 0.2), 'dusk');
  r.rect(0, Math.round(floor * 0.45), r.w, r.h, 'rose');
  drawSun(r, ...sun);
  for (let k = 0; k < 4; k++) r.rect(wrap(k * 67 - seconds * 2, r.w), 8 + k * 7, 26 - k * 4, 2, 'rose');
}

/** 夜のスタンドの観客（top から floor まで。lively は、手をふる速さ）。 */
export function crowd(r: Raster, top: number, floor: number, seconds: number, lively: number): void {
  r.rect(0, top, r.w, floor - top, 'dusk');
  for (let k = 0; k < (r.w * (floor - top)) / 160; k++) {
    const y = top + 2 + ((k * k * 5 + k * 3 + beatOf(seconds + k / 9, lively)) % Math.max(1, floor - top - 8));
    r.rect((k * 97 + k * k * 31) % r.w, y, 2, 2, k % 5 ? 'ink' : CONFETTI[k % 4]!);
  }
}

/** 表彰台（middle はまんなか、foot は台の上のはし、half は幅の半分）。 */
export function podium(r: Raster, middle: number, foot: number, half: number): void {
  r.rect(middle - half - 2, foot, half * 2 + 4, r.h - foot, 'ink');
  r.rect(middle - half, foot + 2, half * 2, r.h - foot - 2, 'yellow');
  r.rect(middle - half, foot + 10, half * 2, 4, 'orange');
}

/** ふる雨。 */
export function drawRain(r: Raster, seconds: number): void {
  for (let k = 0; k < (r.w * r.h) / 430; k++) r.rect((k * 47) % r.w, (k * 29 + Math.floor(seconds * 90)) % r.h, 1, 4, 'sky');
}
