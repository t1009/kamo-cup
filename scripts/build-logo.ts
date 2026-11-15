/**
 * KAMO CUP のロゴとファビコンを描き出す（ビルドのときに実行。npm run build に含まれる）。
 * - src/web/public/kamo-cup-header.png … 見出し用（背景は ink）
 * - src/web/public/kamo-cup-title.png  … タイトル画面用（背景は night。カモとカタカナの読みつき）
 * - src/web/public/kamo-favicon.svg    … ファビコン（カモの頭）
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { drawText, textWidth } from '../src/pixel/text.ts';
import { drawWordmark, type WordmarkStyle } from '../src/pixel/logo.ts';
import { PALETTES } from '../src/generated/art.ts';
import { duckGrid } from '../src/web/duck/look.ts';

const colors = PALETTES.jikkyo!.colors;
const deflate = async (raw: Uint8Array<ArrayBuffer>) => new Uint8Array(deflateSync(raw));
const NAME = 'KAMO CUP';
const gold: WordmarkStyle = { scale: 2, top: 'yellow', bottom: 'orange', outline: 'ink', outlineWidth: 2, shadow: 'red', shadowOffset: 2, highlight: 'white', bold: true };

/** 太字・字の間1ドットのときのロゴの幅（ドット）。 */
function markWidth(text: string, scale: number): number {
  return ([...text].reduce((a, ch) => a + textWidth(ch), 0) + ([...text].length - 1) + 1) * scale;
}

// 見出し用
{
  const s = 2;
  const w = markWidth(NAME, s) + 8;
  const r = new Raster(w, 17 * s + 8, 'ink');
  drawWordmark(r, NAME, 3, 3, { ...gold, scale: s, outlineWidth: 1, shadowOffset: 2 });
  writeFileSync('src/web/public/kamo-cup-header.png', await encodePng(r, colors, deflate));
}

// タイトル画面用
{
  // スマホ（幅360px）でも縮めずに収まる大きさ（整数倍のまま表示する）
  const s = 4;
  const mw = markWidth(NAME, s);
  const W = mw + 24;
  const H = 17 * s + 74;
  const r = new Raster(W, H, 'night');
  drawWordmark(r, NAME, 10, 10, { ...gold, scale: s, outlineWidth: 4, shadowOffset: 5 });
  const sub = 'カモカップ';
  const sw = textWidth(sub) * 2;
  const sx = Math.round((W - sw) / 2);
  drawText(r, sub, sx, 17 * s + 30, 'cream', 2);
  // 両わきにカモ（王冠と、はちまき）
  const duck = (look: number, x: number, y: number, flip: boolean) =>
    duckGrid(look, 0, 'run1', false).forEach((row, yy) => row.forEach((k, xx) => k && r.rect(x + (flip ? 15 - xx : xx) * 3, y + yy * 3, 3, 3, k)));
  duck(505, sx - 60, H - 52, false);
  duck(110, sx + sw + 12, H - 52, true);
  writeFileSync('src/web/public/kamo-cup-title.png', await encodePng(r, colors, deflate));
}

// ファビコン（カモの頭のまわりを切り出す）
{
  const g = duckGrid(0, 0, 'run1', false);
  const rects: string[] = [];
  for (let y = 3; y < 11; y++) for (let x = 7; x < 16; x++) {
    const k = g[y]![x];
    if (k) rects.push(`<rect x="${x - 7}" y="${y - 3}" width="1" height="1" fill="${colors[k]}"/>`);
  }
  writeFileSync('src/web/public/kamo-favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" shape-rendering="crispEdges"><title>KAMO CUP</title>${rects.join('')}</svg>`);
}
process.stdout.write('ロゴ: kamo-cup-header.png / kamo-cup-title.png / kamo-favicon.svg\n');
