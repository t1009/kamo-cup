/**
 * レースの絵の、自分のカモの目印（揺れる黄色い三角。ふちを黒で囲み、どの背景でも見える大きさ）。race-view.ts から分けた（D459）。
 * 羽数の少ないレースは頭の上の▼。羽数の多いレースは、上のカモに重なって「となりのカモが自分に見える」ので、しっぽの後ろの▶。
 */
import { ZOOM_DUCKS } from './camera.ts';

/** 四角を塗る（x・y・幅・高さ・色の名前）。 */
type Fill = (x: number, y: number, w: number, h: number, color: string) => void;
/** ▼の上のふち（カモの絵の左上から）と、段の数・1 tick に揺れる速さ。 */
const MARK = { x: 9, y: -7, rows: 5, sway: 3 } as const;
/** ▶の左のふち（カモの絵の左上から）と、先の高さ。 */
const SIDE = { x: -7, y: 10 } as const;

/** カモの絵の左上 at から、目印を描く。ducks は羽数。 */
export function drawMark(fill: Fill, at: { x: number; y: number }, tick: number, ducks: number): void {
  const crowded = ducks > ZOOM_DUCKS;
  const sway = Math.floor(tick * MARK.sway) % 2;
  const [x, y] = crowded ? [at.x + SIDE.x + sway, at.y + SIDE.y] : [at.x + MARK.x, at.y + MARK.y + sway];
  /** 三角の、根もとから step 段めの1列（太さの半分が half）。 */
  const line = (step: number, half: number, color: string): void => {
    if (crowded) fill(x + step, y - half, 1, half * 2 + 1, color);
    else fill(x - half, y + step, half * 2 + 1, 1, color);
  };
  line(-1, MARK.rows, 'ink');
  for (let row = 0; row < MARK.rows; row++) {
    const half = MARK.rows - 1 - row;
    line(row, half + 1, 'ink');
    line(row, half, 'yellow');
  }
  line(MARK.rows, 0, 'ink');
}
