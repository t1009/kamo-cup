/**
 * YouTube のサムネイル（1280×720）を描く（開発用。持ち主の「YouTube っぽいサムネイル。引きが欲しい」。D356）。
 * 画像生成は使わず、引退カードと同じ画素の板（src/pixel/raster.ts）・ドット文字・ゲームのカモの絵とパレットで描く。
 * 引きの言葉を大きく（「今日生まれて／今日引退。」）、卵 → 王冠のカモ（優勝）の流れを絵で見せる。右下は再生時間の表示がかぶるので空ける。
 * 使い方: npx tsx scripts/build-thumb.ts [出力の PNG]
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { drawWordmark } from '../src/pixel/logo.ts';
import { encodePng, Raster } from '../src/pixel/raster.ts';
import { drawText, missingChars, textWidth } from '../src/pixel/text.ts';
import { duckGrid } from '../src/web/duck/look.ts';
import { say } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sns/youtube-thumb-guide.png';
const W = 1280;
const H = 720;
/** 引きの言葉（2行）と、ゲームだと分かる札（右上）と、ロゴの横の札（持ち主の「KAMO CUP という『ゲーム』であることがわからない」）。 */
const HOOK = ['今日生まれて', '今日引退。'];
const BADGE = 'カモ育成ゲーム';
const FREE = 'スマホで無料';
/** 主役のカモの見た目（王冠。アプリのアイコンと同じ 530）。 */
const STAR_LOOK = 530;

/** 字を、太い縁どり（ink）つきで書く（YouTube の小さなサムネイルでも読めるように）。 */
function outlined(r: Raster, s: string, x: number, y: number, key: string, scale: number, edge = 'ink'): void {
  const t = Math.max(2, Math.round(scale * 0.75));
  for (let dy = -t; dy <= t; dy += t) for (let dx = -t; dx <= t; dx += t) drawText(r, s, x + dx, y + dy + t, edge, scale);
  drawText(r, s, x, y, key, scale);
}

/** 卵からカモへの、長い矢印（ドット絵らしく、角ばった三角の先。白に墨の縁）。x0 から x1 へ、太さのまん中が y。 */
function drawArrow(r: Raster, x0: number, x1: number, y: number): void {
  const T = 24;
  const HEAD = 6;
  const STEP = 12;
  r.rect(x0 - 6, y - T / 2 - 6, x1 - x0 - HEAD * STEP + 12, T + 12, 'ink');
  for (let k = 0; k < HEAD; k++) r.rect(x1 - HEAD * STEP + k * STEP - 6, y - (HEAD - k) * STEP - 6, STEP + 12, (HEAD - k) * STEP * 2 + 12, 'ink');
  r.rect(x0, y - T / 2, x1 - x0 - HEAD * STEP, T, 'white');
  for (let k = 0; k < HEAD; k++) r.rect(x1 - HEAD * STEP + k * STEP, y - (HEAD - k) * STEP, STEP, (HEAD - k) * STEP * 2, 'white');
}

/** カモ（16×16 の絵）を、足が y にのるように、scale 倍で描く。 */
function drawDuck(r: Raster, look: number, cx: number, feetY: number, scale: number): void {
  const grid = duckGrid(look, 0, 'joy');
  for (const [yy, row] of grid.entries())
    for (const [xx, k] of row.entries()) if (k) r.rect(cx - 8 * scale + xx * scale, feetY - 16 * scale + yy * scale, scale, scale, k);
}

const missing = missingChars([...HOOK, BADGE, FREE, '1日'].join(''));
if (missing.length > 0) throw new Error(`ドット文字にない字があります: ${missing.join('')}`);

const r = new Raster(W, H, 'sky');
// 空の雲（字にかからない右上）と、紙ふぶき（カモのまわり。決まった並びで）
const cloud = SPRITES.kumo;
if (cloud) r.sprite(cloud, 1120, 150, 6);
const confetti = ['yellow', 'rose', 'white', 'leaf', 'orange'];
for (let k = 0; k < 40; k++) r.rect(780 + ((k * 131) % 480), 150 + ((k * 89) % 300), 12, k % 3 ? 12 : 24, confetti[k % confetti.length]!);
// 草地
r.rect(0, 560, W, 160, 'moss');
r.rect(0, 560, W, 12, 'leaf');
for (let k = 0; k < 32; k++) r.rect(20 + k * 40, 600 + (k % 2) * 28, 12, 12, 'leaf');
// ゲームだと分かる札（右上。赤地に白）
const bw = textWidth(BADGE) * 4 + 48;
r.rect(1240 - bw + 8, 36 + 8, bw, 88, 'ink');
r.rect(1240 - bw, 36, bw, 88, 'red');
outlined(r, BADGE, 1240 - bw + 24, 46, 'white', 4);
// 表彰台と、王冠のカモ（右。いちばん大きく）
r.rect(820, 520, 360, 64, 'wood');
r.rect(820, 520, 360, 12, 'yellow');
r.rect(820, 572, 360, 12, 'bark');
drawDuck(r, STAR_LOOK, 1000, 532, 22);
const medal = SPRITES.medal;
if (medal) r.sprite(medal, 1132, 300, 8);
// 卵 →（1日）→ カモ（左下。1日の流れ）
const egg = SPRITES.tamago;
if (egg) r.sprite(egg, 80, 360, 11);
drawArrow(r, 250, 790, 470);
outlined(r, '1日', 440, 344, 'yellow', 6);
// 引きの言葉（左上。いちばん大きく）
outlined(r, HOOK[0]!, 56, 40, 'white', 7);
outlined(r, HOOK[1]!, 56, 168, 'yellow', 9);
// 草地の上に、大きなロゴと「スマホで無料」の札（右下は再生時間の表示がかぶるので、左に寄せる）
const logoRight =
  48 +
  drawWordmark(r, 'KAMO CUP', 48, 588, {
    scale: 5,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 5,
    shadow: 'red',
    shadowOffset: 5,
    highlight: 'white',
    bold: true,
  });
const fw = textWidth(FREE) * 4 + 40;
r.rect(logoRight + 32 + 6, 612 + 6, fw, 76, 'ink');
r.rect(logoRight + 32, 612, fw, 76, 'yellow');
drawText(r, FREE, logoRight + 52, 618, 'ink', 4);

const colors = PALETTES.jikkyo?.colors;
if (!colors) throw new Error('パレットがありません（npm run sprites）');
writeFileSync(OUT, await encodePng(r, colors, (raw) => Promise.resolve(new Uint8Array(deflateSync(raw)))));
say(`サムネイル: ${OUT}`);
