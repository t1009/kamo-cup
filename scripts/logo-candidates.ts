/**
 * タイトルとロゴの候補を PNG に描き出す（見比べ用）。
 * 使い方: tsx scripts/logo-candidates.ts [出力先]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { drawText, textWidth } from '../src/pixel/text.ts';
import { drawWordmark, type WordmarkStyle } from '../src/pixel/logo.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { duckGrid, type Frame } from '../src/web/duck/look.ts';

const OUT = process.argv[2] ?? 'docs/sample/logo';
mkdirSync(OUT, { recursive: true });
const colors = PALETTES.jikkyo!.colors;
const W = 1200;
const H = 630;

/** カモを scale 倍で置く（見た目の番号と枠の色）。 */
function duck(r: Raster, look: number, lane: number, frame: Frame, x: number, y: number, scale: number, flip = false): void {
  duckGrid(look, lane, frame).forEach((row, yy) => row.forEach((k, xx) => {
    if (k) r.rect(x + (flip ? 15 - xx : xx) * scale, y + yy * scale, scale, scale, k);
  }));
}

function center(text: string, scale: number): number {
  return Math.round((W - textWidth(text) * scale) / 2);
}

interface Candidate { id: string; name: string; reading: string; draw: (r: Raster) => void }

const gold: WordmarkStyle = { scale: 7, top: 'yellow', bottom: 'orange', outline: 'ink', outlineWidth: 6, shadow: 'red', shadowOffset: 10, highlight: 'white', bold: true };

const candidates: Candidate[] = [
  {
    id: 'a-camon-cup', name: 'カモンカップ', reading: 'かけ声の「カモン！」とカモ',
    draw: (r) => {
      // 夜の競技場。スポットライトの帯と観客席
      r.rect(0, 0, W, H, 'night');
      for (let x = 0; x < W; x += 8) for (let y = 380; y < 430; y += 8) if ((x * 7 + y * 3) % 5 < 2) r.rect(x, y, 4, 4, ['rose', 'yellow', 'cream', 'sky'][(x + y) % 4]!);
      r.rect(0, 430, W, 200, 'moss');
      r.rect(0, 430, W, 8, 'leaf');
      for (let x = 0; x < W; x += 160) r.rect(x, 470, 80, 8, 'leaf');
      const t = 'カモンカップ';
      drawWordmark(r, t, center(t, 7), 110, gold);
      const sub = '陸・水・空　6羽のカモの一番勝負';
      drawText(r, sub, center(sub, 3), 270, 'cream', 3);
      [0, 1, 2, 3, 4, 5].forEach((k) => duck(r, [505, 12, 333, 248, 71, 916][k]!, k + 1, k % 2 ? 'run2' : 'run1', 150 + k * 160, 470, 6));
    },
  },
  {
    id: 'b-yochiyochi-derby', name: 'よちよちダービー', reading: 'カモの歩き方そのまま',
    draw: (r) => {
      // 昼の池のほとり
      r.rect(0, 0, W, H, 'sky');
      const kumo = SPRITES.kumo;
      if (kumo) [[80, 60], [900, 90], [520, 30]].forEach(([x, y]) => r.sprite(kumo, x!, y!, 6));
      r.rect(0, 440, W, 190, 'sea');
      for (let x = 0; x < W; x += 24) r.rect(x, 470 + ((x / 24) % 3) * 30, 12, 4, 'sky');
      r.rect(0, 432, W, 8, 'cream');
      const t = 'よちよちダービー';
      drawWordmark(r, t, center(t, 6), 150, { scale: 6, top: 'white', bottom: 'cream', outline: 'sea', outlineWidth: 6, shadow: 'ink', shadowOffset: 8, highlight: null, bold: true });
      const sub = '今日の卵から、世界にひとつのカモ';
      drawText(r, sub, center(sub, 3), 300, 'ink', 3);
      duck(r, 260, 0, 'swim1', 260, 430, 7);
      duck(r, 401, 0, 'swim2', 500, 440, 6);
      duck(r, 87, 0, 'swim1', 760, 432, 7);
    },
  },
  {
    id: 'c-suirikuku', name: '水陸空カモ杯', reading: 'すいりくくう かもはい',
    draw: (r) => {
      // 陸・水・空の3つの帯
      r.rect(0, 0, W, 210, 'sky');
      r.rect(0, 210, W, 210, 'sea');
      r.rect(0, 420, W, 210, 'wood');
      for (let x = 0; x < W; x += 30) r.rect(x, 216 + ((x / 30) % 4) * 40, 14, 4, 'sky');
      for (let x = 0; x < W; x += 26) r.rect(x, 440 + ((x / 26) % 5) * 34, 6, 6, 'bark');
      const kumo = SPRITES.kumo;
      if (kumo) [[60, 40], [980, 70]].forEach(([x, y]) => r.sprite(kumo, x!, y!, 5));
      const t1 = '水陸空';
      const t2 = 'カモ杯';
      const s1 = 5;
      const s2 = 9;
      const w1 = textWidth(t1) * s1;
      const w2 = textWidth(t2) * s2;
      drawWordmark(r, t1, Math.round((W - w1) / 2), 70, { scale: s1, top: 'white', bottom: 'white', outline: 'ink', outlineWidth: 5, shadow: 'sea', shadowOffset: 6, highlight: null, bold: true });
      drawWordmark(r, t2, Math.round((W - w2) / 2), 200, { ...gold, scale: s2 });
      duck(r, 919, 0, 'fly1', 100, 70, 6);
      duck(r, 263, 0, 'swim1', 120, 300, 6);
      duck(r, 538, 0, 'run1', 990, 470, 6, true);
      const sub = '走って、泳いで、飛んで、勝ち上がれ';
      drawText(r, sub, Math.round((W - textWidth(sub) * 3) / 2), 560, 'cream', 3);
    },
  },
  {
    id: 'd-quack-derby', name: 'QUACK DERBY', reading: 'クワック・ダービー（鳴き声のクワッ）',
    draw: (r) => {
      r.rect(0, 0, W, H, 'night');
      // 電光掲示板の枠
      r.rect(60, 60, W - 120, 300, 'ink');
      for (let x = 70; x < W - 70; x += 12) { r.rect(x, 68, 6, 6, 'yellow'); r.rect(x, 346, 6, 6, 'yellow'); }
      const t = 'QUACK';
      const t2 = 'DERBY';
      drawWordmark(r, t, center(t, 10) - 30, 82, { ...gold, scale: 10, shadowOffset: 8 });
      drawWordmark(r, t2, center(t2, 6) - 20, 262, { scale: 6, top: 'white', bottom: 'cream', outline: 'ink', outlineWidth: 4, shadow: 'sea', shadowOffset: 6, highlight: null, bold: true });
      r.rect(0, 430, W, 200, 'wood');
      r.rect(0, 430, W, 8, 'bark');
      [0, 1, 2, 3, 4, 5].forEach((k) => duck(r, [212, 640, 375, 58, 799, 123][k]!, k + 1, k % 2 ? 'run2' : 'run1', 150 + k * 160, 460, 6));
      const sub = 'クワック・ダービー';
      drawText(r, sub, center(sub, 3), 380, 'cream', 3);
    },
  },
  {
    id: 'e-run-swim-fly', name: 'RUN SWIM FLY', reading: 'ラン・スイム・フライ（陸・水・空）',
    draw: (r) => {
      r.rect(0, 0, 400, H, 'wood');
      r.rect(400, 0, 400, H, 'sea');
      r.rect(800, 0, 400, H, 'sky');
      for (let x = 400; x < 800; x += 26) r.rect(x, 60 + ((x / 26) % 6) * 90, 12, 4, 'sky');
      for (let x = 0; x < 400; x += 22) r.rect(x, 50 + ((x / 22) % 7) * 80, 6, 6, 'bark');
      const kumo = SPRITES.kumo;
      if (kumo) [[880, 60], [1020, 470]].forEach(([x, y]) => r.sprite(kumo, x!, y!, 5));
      const st: WordmarkStyle = { ...gold, scale: 7, shadow: 'ink', shadowOffset: 8 };
      drawWordmark(r, 'RUN', 200 - (3 * 8 * 7) / 2, 150, st);
      drawWordmark(r, 'SWIM', 600 - (4 * 8 * 7) / 2, 150, { ...st, top: 'white', bottom: 'sky' });
      drawWordmark(r, 'FLY', 1000 - (3 * 8 * 7) / 2, 150, { ...st, top: 'white', bottom: 'cream' });
      duck(r, 538, 0, 'run1', 150, 340, 6);
      duck(r, 263, 0, 'swim1', 550, 350, 6);
      duck(r, 919, 0, 'fly1', 950, 320, 6);
      const sub = 'ラン・スイム・フライ　カモの一番勝負';
      r.rect(0, 540, W, 90, 'ink');
      drawText(r, sub, center(sub, 3), 565, 'yellow', 3);
    },
  },
  {
    id: 'f-kamo-cup', name: 'KAMO CUP', reading: 'カモカップ（カモは、カモにされる側でもある）',
    draw: (r) => {
      r.rect(0, 0, W, H, 'night');
      for (let k = 0; k < 60; k++) r.rect((k * 197) % W, (k * 89) % 400, 4, 4, k % 3 ? 'stone' : 'yellow');
      const t = 'KAMO CUP';
      drawWordmark(r, t, center(t, 9) - 4, 120, { ...gold, scale: 9 });
      const sub = 'カモカップ　だれがカモか、勝負！';
      drawText(r, sub, center(sub, 3), 330, 'cream', 3);
      r.rect(0, 430, W, 200, 'sea');
      for (let x = 0; x < W; x += 24) r.rect(x, 450 + ((x / 24) % 4) * 40, 12, 4, 'sky');
      for (let x = 0; x < W; x += 8) r.rect(x, 430, 4, 4, (x / 8) % 2 ? 'red' : 'white');
      duck(r, 505, 0, 'swim1', 520, 440, 8);
    },
  },
];

const compare = new Raster(W, (H / 2 + 40) * candidates.length + 20, 'ink');
for (const [k, c] of candidates.entries()) {
  const r = new Raster(W, H, 'ink');
  c.draw(r);
  writeFileSync(`${OUT}/${c.id}.png`, await encodePng(r, colors, async (raw) => new Uint8Array(deflateSync(raw))));
  // 見比べ用（半分に縮める＝2ドットを1ドットに）
  const y0 = 20 + k * (H / 2 + 40);
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) compare.data[(y0 + y) * W + x + 20] = r.data[y * 2 * W + x * 2]!;
  drawText(compare, `${String.fromCharCode(65 + k)}  ${c.name}`, W / 2 + 50, y0 + 40, 'yellow', 3);
  drawText(compare, c.reading, W / 2 + 50, y0 + 110, 'cream', 2);
  process.stdout.write(`${c.id}.png\n`);
}
writeFileSync(`${OUT}/compare.png`, await encodePng(compare, colors, async (raw) => new Uint8Array(deflateSync(raw))));
process.stdout.write('compare.png\n');
