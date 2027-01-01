/** 画素の板に、カモを1羽描く（サイトのカード・最初の画面の映像・「競走ガモに生まれたら」で使う。D438 で life-scene.ts から分けた。字の絵のデータを読み込まない）。 */
import { duckGrid, type Frame } from '../web/duck/look.ts';
import type { Raster } from './raster.ts';

/** 入口の主役のカモの見た目（リンクの絵と、最初の画面の映像で、同じ1羽にする。D438）。 */
export const HERO_LOOK = 12;

/** カモを1羽描く（scale は、絵の1ドットの大きさ。flip なら、左を向く）。 */
export function drawBird(r: Raster, bird: { look: number; frame: Frame; lane?: number; flip?: boolean }, x: number, y: number, scale: number): void {
  const [left, top] = [Math.round(x), Math.round(y)];
  for (const [row, line] of duckGrid(bird.look, bird.lane ?? 0, bird.frame).entries())
    for (const [column, key] of (bird.flip ? line.toReversed() : line).entries()) if (key) r.rect(left + column * scale, top + row * scale, scale, scale, key);
}
