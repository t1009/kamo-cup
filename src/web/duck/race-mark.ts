/**
 * レースの絵の、自分のカモの目印（揺れる黄色い三角。ふちを黒で囲み、どの背景でも見える大きさ）。race-view.ts から分けた（D459）。
 * 番号の札の後ろの▶。頭の上の▼は、上のカモに重なって「となりのカモが自分に見える」ので、やめた（羽数の多いレースは D459、少ないレースも D460）。
 */

/** 四角を塗る（x・y・幅・高さ・色の名前）。 */
type Fill = (x: number, y: number, w: number, h: number, color: string) => void;
/** 三角の段の数と、1 tick に揺れる速さ。 */
const MARK = { rows: 5, sway: 3 } as const;
/** ▶の左のふち（カモの絵の左上から）と、先の高さ。しっぽの後ろの番号の札（2けたで 11 ドット）の、さらに後ろ（D460。札の番号に重なっていた）。 */
const SIDE = { x: -18, y: 6 } as const;

/** カモの絵の左上 at から、目印を描く。 */
export function drawMark(fill: Fill, at: { x: number; y: number }, tick: number): void {
  const x = at.x + SIDE.x + (Math.floor(tick * MARK.sway) % 2);
  const y = at.y + SIDE.y;
  /** 三角の、根もとから step 段めの1列（太さの半分が half）。 */
  const line = (step: number, half: number, color: string): void => {
    fill(x + step, y - half, 1, half * 2 + 1, color);
  };
  line(-1, MARK.rows, 'ink');
  for (let row = 0; row < MARK.rows; row++) {
    const half = MARK.rows - 1 - row;
    line(row, half + 1, 'ink');
    line(row, half, 'yellow');
  }
  line(MARK.rows, 0, 'ink');
}
