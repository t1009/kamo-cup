/**
 * X と Gmail のアカウントのアイコンを描き出す（D228。持ち主の「アイコンつくってもらえませんか。X用とGMail用で」）。
 * 絵は、アプリのアイコンと同じ16×16のカモ（王冠の見た目）を整数倍にしたもの。画像生成 AI は使わない。
 * どちらも丸く切られて表示されるので、カモは真ん中の円の中に収める。
 * - docs/sns/kamocup-x-400.png      … X のプロフィール画像（400×400。夜の空と地面にカモ1羽）
 * - docs/sns/kamocup-gmail-512.png  … Gmail（Google アカウント）のプロフィール写真（512×512。小さく出ても分かるよう、空色の地にカモの頭を大きく）
 * - docs/sns/kamocup-x-header-1500x500.png … X のヘッダー（夜の空にロゴとひとこと、池のふちを走るカモたち。左下はアイコンが重なるので、カモは真ん中から右に）
 * - docs/sns/kamocup-youtube-banner-2560x1440.png … YouTube のチャンネルのバナー（真ん中の 1235×338 にロゴと字、横いっぱいの帯に走るカモ）
 * 使い方: npx tsx scripts/build-sns-icons.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { PALETTES } from '../src/generated/art.ts';
import { duckGrid, type Frame } from '../src/web/duck/look.ts';
import { drawWordmark, type WordmarkStyle } from '../src/pixel/logo.ts';
import { drawText, textWidth } from '../src/pixel/text.ts';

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

/** ロゴの字の幅（build-logo.ts と同じ数え方）。 */
function markWidth(text: string, scale: number): number {
  const chars = Array.from(text);
  return (chars.reduce((a, ch) => a + textWidth(ch), 0) + (chars.length - 1) + 1) * scale;
}

/** X のヘッダー（1500×500）。夜の空に星・ロゴ・ひとこと、池のふちを走るカモ5羽。 */
async function xHeader(): Promise<void> {
  const W = 1500;
  const H = 500;
  const ground = 392;
  const r = new Raster(W, H, 'night');
  // 星（ドットの大きさは2つ。決まった並び）
  for (let k = 0; k < 46; k++) {
    const x = (k * 337 + 71) % W;
    const y = (k * 151 + 23) % 300;
    const d = k % 3 ? 6 : 10;
    r.rect(x, y, d, d, k % 4 ? 'cream' : 'yellow');
  }
  // 池のふち: 陸の帯と、水の帯にさざなみ
  r.rect(0, ground, W, 18, 'moss');
  r.rect(0, ground + 18, W, H - ground - 18, 'sea');
  for (let k = 0; k < 30; k++) r.rect(((k * 211) % W) + 20, ground + 38 + ((k * 37) % 60), 36, 6, 'sky');
  // ロゴ（真ん中）とひとこと
  const gold: WordmarkStyle = {
    scale: 9,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 6,
    shadow: 'red',
    shadowOffset: 7,
    highlight: 'white',
    bold: true,
  };
  const mw = markWidth('KAMO CUP', gold.scale);
  const top = 40;
  drawWordmark(r, 'KAMO CUP', Math.round((W - mw) / 2), top, gold);
  const sub = 'お金を賭けない、ドット絵のカモレース';
  const subScale = 3;
  drawText(r, sub, Math.round((W - textWidth(sub) * subScale) / 2), top + 17 * gold.scale + 24, 'cream', subScale);
  // 走るカモ（左下のアイコンにかからないよう、真ん中から右へ。みんな右向き）
  const scale = 6;
  const ducks: [number, number, Frame][] = [
    [505, 560, 'run1'],
    [110, 720, 'run2'],
    [530, 880, 'run1'],
    [342, 1040, 'run2'],
    [777, 1200, 'run1'],
  ];
  for (const [look, x, frame] of ducks)
    duckGrid(look, 0, frame, false).forEach((row, yy) =>
      row.forEach((k, xx) => k && r.rect(x + xx * scale, ground - 15 * scale + yy * scale, scale, scale, k)),
    );
  writeFileSync(`${OUT}/kamocup-x-header-1500x500.png`, await encodePng(r, colors, deflate));
}

/**
 * YouTube のチャンネルのバナー（2560×1440。持ち主の「Youtubeのバナー画像を作ってください」2026-11-26）。
 * どの画面でも見えるのは真ん中の 1235×338（ロゴと字はこの中）。パソコンでは真ん中の横いっぱい × 423 の帯が見える（カモと池はこの帯に）。
 * テレビでは全体が見えるので、帯の外も夜の空と池でうめる。
 */
async function ytBanner(): Promise<void> {
  const W = 2560;
  const H = 1440;
  /** どの画面でも見える範囲（YouTube の決まり）。 */
  const safe = { w: 1235, h: 338 };
  const safeTop = Math.round((H - safe.h) / 2);
  const ground = 872;
  const r = new Raster(W, H, 'night');
  /** 決まった散らばり（0〜n の整数。かけ算の並びだと斜めの線にそろって見えるので、まぜる）。 */
  const spread = (k: number, salt: number, n: number) => {
    let h = Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 12)) >>> 0) % n;
  };
  // ロゴと字のまわり（星を置かない）
  const textBox = { x0: Math.round((W - safe.w) / 2) - 40, x1: Math.round((W + safe.w) / 2) + 40, y0: safeTop - 30, y1: safeTop + 270 };
  // 星（地面より上。字のまわりはあける）
  for (let k = 0; k < 170; k++) {
    const x = spread(k, 1, W);
    const y = spread(k, 2, ground - 60);
    if (x > textBox.x0 && x < textBox.x1 && y > textBox.y0 && y < textBox.y1) continue;
    const d = k % 3 ? 8 : 12;
    r.rect(x, y, d, d, k % 4 ? 'cream' : 'yellow');
  }
  // 池のふち: 陸の帯と、水の帯にさざなみ
  r.rect(0, ground, W, 20, 'moss');
  r.rect(0, ground + 20, W, H - ground - 20, 'sea');
  for (let k = 0; k < 110; k++) r.rect(spread(k, 3, W - 44), ground + 44 + spread(k, 4, H - ground - 70), 44, 7, 'sky');
  // ロゴ・ひとこと・URL（真ん中の見える範囲に）
  const gold: WordmarkStyle = {
    scale: 7,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 5,
    shadow: 'red',
    shadowOffset: 6,
    highlight: 'white',
    bold: true,
  };
  const top = safeTop + 4;
  drawWordmark(r, 'KAMO CUP', Math.round((W - markWidth('KAMO CUP', gold.scale)) / 2), top, gold);
  const textScale = 3;
  const sub = 'カモを育てて走らせる、無料のブラウザゲーム';
  const subTop = top + 17 * gold.scale + 18;
  drawText(r, sub, Math.round((W - textWidth(sub) * textScale) / 2), subTop, 'cream', textScale);
  const url = 'kamocup.app';
  drawText(r, url, Math.round((W - textWidth(url) * textScale) / 2), subTop + 16 * textScale + 4, 'yellow', textScale);
  // 走るカモ（横いっぱいに。真ん中の5羽はスマホでも見える。みんな右向き）
  const scale = 5;
  const looks = [211, 505, 110, 530, 342, 777, 77, 610, 260];
  const step = 250;
  const x0 = Math.round(W / 2 - ((looks.length - 1) * step) / 2 - 8 * scale);
  looks.forEach((look, i) =>
    duckGrid(look, 0, i % 2 ? 'run2' : 'run1', false).forEach((row, yy) =>
      row.forEach((k, xx) => k && r.rect(x0 + i * step + xx * scale, ground - 15 * scale + yy * scale, scale, scale, k)),
    ),
  );
  writeFileSync(`${OUT}/kamocup-youtube-banner-2560x1440.png`, await encodePng(r, colors, deflate));
}

mkdirSync(OUT, { recursive: true });
await xIcon();
await gmailIcon();
await xHeader();
await ytBanner();
process.stdout.write(
  `アイコン: ${OUT}/kamocup-x-400.png / ${OUT}/kamocup-gmail-512.png / ${OUT}/kamocup-x-header-1500x500.png / ${OUT}/kamocup-youtube-banner-2560x1440.png\n`,
);
