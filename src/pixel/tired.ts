/**
 * 疲れたカモの、飛ぶ汗と、ハアハアいう白い息（決まりの版33。D447）。作戦・結果の絵（duck-stage.ts）と、レースの絵（src/web/duck/race-view.ts）で同じものを使う。
 * 点の置き方（put）は、呼ぶ側が決める。
 */

/** 汗ひとつぶと、広がっていく息の3つのコマ。 */
const DROP = ['..k..', '.ksk.', 'kswsk', 'ksssk', '.kkk.'];
const PUFFS = [
  ['.kk.', 'kwwk', '.kk.'],
  ['.kkk.', 'kwwwk', 'kwwwk', '.kkk.'],
  ['.kkkk..', 'kwwwwkk', 'kwwwwwk', '.kkkkk.'],
];
/** 絵の文字の色。 */
const INK: Record<string, string> = { k: 'ink', s: 'sky', w: 'white' };

/** (x, y) に、その色の点を1つ置く。 */
type Put = (x: number, y: number, color: string) => void;

/** 文字の絵を、左上を (x, y) にして置く。 */
function place(rows: readonly string[], x: number, y: number, put: Put): void {
  for (const [j, row] of rows.entries())
    for (let i = 0; i < row.length; i++) {
      const color = INK[row.charAt(i)];
      if (color) put(x + i, y + j, color);
    }
}

/** 頭のうしろへ飛ぶ汗（2つぶが、かわりばんこ）。(x, y) は頭のうしろ。 */
function drawSweat(put: Put, x: number, y: number, seconds: number): void {
  for (const start of [0, 0.5]) {
    const part = (seconds * 1.3 + start) % 1;
    place(DROP, Math.round(x - 4 - part * 10), Math.round(y - 3 - Math.sin(part * Math.PI) * 5 + part * 5), put);
  }
}

/** くちばしの先の、白い息。(x, y) はくちばしの先。 */
function drawBreath(put: Put, x: number, y: number, seconds: number): void {
  const part = (seconds * 1.4) % 1;
  const puff = PUFFS[Math.floor(part * 4)];
  if (puff) place(puff, Math.round(x + 1 + part * 5), Math.round(y - 1 - Math.floor(part * 4)), put);
}

/** 息も出る疲れの数（それより少ないうちは、汗だけ）。 */
const BREATH_FROM = 2;

/** 疲れの数 tired に合わせて、汗と息を出す。back は頭のうしろ、beak はくちばしの先（1目盛り分の点で数えた場所）。 */
export function drawTired(put: Put, at: { back: readonly [number, number]; beak: readonly [number, number] }, tired: number, seconds: number): void {
  if (tired <= 0) return;
  drawSweat(put, ...at.back, seconds);
  if (tired >= BREATH_FROM) drawBreath(put, ...at.beak, seconds);
}
