/** 画素の板を、キャンバスに写す（「競走ガモに生まれたら」と、最初の画面の映像で使う。D438 で life/main.ts から分けた）。 */
import { PALETTE_KEYS, type Raster } from '../pixel/raster.ts';
import { COLORS } from './ui.ts';

/** 色（#rrggbb）を読むときの、16進と、色ごとのずらし（ビット）。 */
const HEX = 16;
const BYTE = 0xff;
const SHIFT = { green: 8, blue: 16 } as const;
const OPAQUE = 0xff_00_00_00;

/** 色の番号ごとの、キャンバスの画素の値（ABGR）。 */
const INKS = PALETTE_KEYS.map((key) => {
  const rgb = Number.parseInt(COLORS[key]!.slice(1), HEX);
  return (OPAQUE | ((rgb & BYTE) << SHIFT.blue) | (rgb & (BYTE << SHIFT.green)) | (rgb >> SHIFT.blue)) >>> 0;
});

/** 画素の板を、キャンバスに写す。 */
export function putRaster(canvas: HTMLCanvasElement, r: Raster): void {
  if (canvas.width !== r.w || canvas.height !== r.h) {
    canvas.width = r.w;
    canvas.height = r.h;
  }
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(r.w, r.h);
  const pixels = new Uint32Array(image.data.buffer);
  for (const [k, ink] of r.data.entries()) pixels[k] = INKS[ink]!;
  context.putImageData(image, 0, 0);
}
