/**
 * X と Gmail のアカウントのアイコンを描き出す（D228。持ち主の「アイコンつくってもらえませんか。X用とGMail用で」）。
 * 絵は、アプリのアイコンと同じ16×16のカモ（王冠の見た目）を整数倍にしたもの。画像生成 AI は使わない。
 * どちらも丸く切られて表示されるので、カモは真ん中の円の中に収める。
 * - docs/sns/kamocup-x-400.png      … X のプロフィール画像（400×400。夜の空と地面にカモ1羽）
 * - docs/sns/kamocup-gmail-512.png  … Gmail（Google アカウント）のプロフィール写真（512×512。小さく出ても分かるよう、空色の地にカモの頭を大きく）
 * 使い方: npx tsx scripts/build-sns-icons.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { PALETTES } from '../src/generated/art.ts';
import { duckGrid } from '../src/web/duck/look.ts';

const colors = PALETTES.jikkyo!.colors;
/** PNG に書くための圧縮。 */
const deflate = (raw: Uint8Array<ArrayBuffer>) => Promise.resolve(new Uint8Array(deflateSync(raw)));
/** アプリのアイコンと同じカモ（王冠とほっぺのクリーム色）。 */
const LOOK = 530;
const OUT = 'docs/sns';

/** 格子のうち、絵のある範囲（行と列のはし）。 */
function boundsOf(g: (string | null)[][], rows = g.length, fromCol = 0): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity;
  let x1 = -1;
  let y0 = Infinity;
  let y1 = -1;
  g.slice(0, rows).forEach((row, y) =>
    row.forEach((k, x) => {
      if (!k || x < fromCol) return;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }),
  );
  return { x0, x1, y0, y1 };
}

/** X: 夜の空に星、地面にカモ1羽（アプリのアイコンと同じ並び）。 */
async function xIcon(): Promise<void> {
  const size = 400;
  const scale = 16;
  const g = duckGrid(LOOK, 0, 'run1', false);
  const b = boundsOf(g);
  const r = new Raster(size, size, 'night');
  // 星（丸く切られても見える真ん中寄りに、少しだけ）
  for (const [x, y] of [
    [96, 88],
    [300, 72],
    [250, 120],
    [130, 150],
    [330, 160],
  ] as const)
    r.rect(x, y, 8, 8, 'yellow');
  const ox = Math.floor((size - (b.x1 - b.x0 + 1) * scale) / 2) - b.x0 * scale;
  const oy = Math.floor((size - (b.y1 - b.y0 + 2) * scale) / 2) - b.y0 * scale + 24;
  r.rect(0, oy + (b.y1 + 1) * scale - Math.floor(scale / 2), size, size, 'dusk');
  g.forEach((row, y) => row.forEach((k, x) => k && r.rect(ox + x * scale, oy + y * scale, scale, scale, k)));
  writeFileSync(`${OUT}/kamocup-x-400.png`, await encodePng(r, colors, deflate));
}

/** Gmail: 空色の地に、カモの頭（上の10行・右の9列）を大きく。受信箱の小さな丸でもカモと分かるように（黄色の地だと王冠が溶ける）。 */
async function gmailIcon(): Promise<void> {
  const size = 512;
  const scale = 40;
  const g = duckGrid(LOOK, 0, 'run1', false);
  const head = 10;
  const fromCol = 7;
  const b = boundsOf(g, head, fromCol);
  const r = new Raster(size, size, 'sky');
  const ox = Math.floor((size - (b.x1 - b.x0 + 1) * scale) / 2) - b.x0 * scale;
  const oy = Math.floor((size - (b.y1 - b.y0 + 1) * scale) / 2) - b.y0 * scale;
  g.slice(0, head).forEach((row, y) => row.forEach((k, x) => k && x >= fromCol && r.rect(ox + x * scale, oy + y * scale, scale, scale, k)));
  writeFileSync(`${OUT}/kamocup-gmail-512.png`, await encodePng(r, colors, deflate));
}

mkdirSync(OUT, { recursive: true });
await xIcon();
await gmailIcon();
process.stdout.write(`アイコン: ${OUT}/kamocup-x-400.png / ${OUT}/kamocup-gmail-512.png\n`);
