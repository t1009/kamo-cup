/**
 * YouTube のサムネイル（1280×720）を描く（開発用。持ち主の「YouTube っぽいサムネイル。引きが欲しい」。D356）。
 * 画像生成は使わず、引退カードと同じ画素の板（src/pixel/raster.ts）・ドット文字・ゲームのカモの絵とパレットで描く。
 * 引きの言葉を大きく（「今日生まれて／今日引退。」）。右に、ゲームのスマホの画面（録画のレースのコマを、CSS と同じ1倍で、パレットの色に合わせてはめる）と、
 * そこから飛び出す王冠のカモ（優勝）。「カモ育成ゲーム」「スマホで無料」の札とロゴで、ゲームだと分かるように。
 * 使い方: npx tsx scripts/build-thumb.ts [出力の PNG] [スマホの画面にするコマ（1080×1920 の PNG）]
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { drawWordmark } from '../src/pixel/logo.ts';
import { encodePng, Raster } from '../src/pixel/raster.ts';
import { drawText, missingChars, textWidth } from '../src/pixel/text.ts';
import { duckGrid } from '../src/web/duck/look.ts';
import { say } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sns/youtube-thumb-guide.png';
/** スマホの画面にするコマ（S1 の録画の、晴れの空の区間のレース。KAMO CUP のロゴ・コースの帯・「あなた」の印が見える）。 */
const SCREEN = process.argv[3] ?? 'docs/sample/video/raw/s1/f-01511.png';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/** スマホの画面（CSS と同じ 360×640）と、その左上。 */
const PHONE = { x: 868, y: 48, w: 360, h: 640 };
const W = 1280;
const H = 720;
/** 引きの言葉（2行）と、ゲームだと分かる札（右上）と、ロゴの横の札（持ち主の「KAMO CUP という『ゲーム』であることがわからない」）。 */
const HOOK = ['今日生まれて', '今日引退。'];
const BADGE = 'カモ育成ゲーム';
const FREE = 'スマホで無料';
/** 主役のカモの見た目（王冠。アプリのアイコンと同じ 530）。 */
const STAR_LOOK = 530;

/** 16進の色（#rrggbb）を、赤・緑・青の数に。 */
function rgbOf(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** パレットの中で、いちばん近い色の名前。 */
function nearestKey(keys: readonly { key: string; rgb: [number, number, number] }[], rgb: readonly [number, number, number]): string {
  let best = Number.POSITIVE_INFINITY;
  let key = 'ink';
  for (const c of keys) {
    const d = (c.rgb[0] - rgb[0]) ** 2 + (c.rgb[1] - rgb[1]) ** 2 + (c.rgb[2] - rgb[2]) ** 2;
    if (d < best) [best, key] = [d, c.key];
  }
  return key;
}

/**
 * 録画のコマ（1080×1920）を、CSS と同じ 360×640 に（3画素に1つ。ゲームの絵は CSS の整数倍なので、ドットは崩れない）して、
 * 1画素ずつパレットのいちばん近い色に合わせ、板の (x, y) にはめる（字のふちの中間色も、パレットの色になる）。
 */
function blitScreen(r: Raster, file: string, x: number, y: number, colors: Record<string, string>): void {
  const out = spawnSync(
    FFMPEG,
    ['-loglevel', 'error', '-i', file, '-vf', `scale=${String(PHONE.w)}:${String(PHONE.h)}:flags=neighbor`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    {
      maxBuffer: PHONE.w * PHONE.h * 3 + 1024,
    },
  );
  if (out.status !== 0) throw new Error(`スマホの画面のコマを読めません: ${file}`);
  const keys = Object.entries(colors).map(([key, hex]) => ({ key, rgb: rgbOf(hex) }));
  const near = new Map<number, string>();
  for (let j = 0; j < PHONE.h; j++)
    for (let i = 0; i < PHONE.w; i++) {
      const o = (j * PHONE.w + i) * 3;
      const rgb = [out.stdout[o]!, out.stdout[o + 1]!, out.stdout[o + 2]!] as const;
      const id = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
      let key = near.get(id);
      if (!key) {
        key = nearestKey(keys, rgb);
        near.set(id, key);
      }
      r.rect(x + i, y + j, 1, 1, key);
    }
}

/** スマホ（墨の本体・角を欠いた縁・上のスピーカー）を描き、画面にコマをはめる。 */
function drawPhone(r: Raster, colors: Record<string, string>): void {
  const B = 16;
  r.rect(PHONE.x - B + 12, PHONE.y - 32 + 12, PHONE.w + 2 * B, PHONE.h + 64, 'night');
  r.rect(PHONE.x - B, PHONE.y - 32 + 8, PHONE.w + 2 * B, PHONE.h + 48, 'ink');
  r.rect(PHONE.x - B + 8, PHONE.y - 32, PHONE.w + 2 * B - 16, PHONE.h + 64, 'ink');
  r.rect(PHONE.x + PHONE.w / 2 - 40, PHONE.y - 20, 80, 8, 'stone');
  blitScreen(r, SCREEN, PHONE.x, PHONE.y, colors);
}

/** 字を、太い縁どり（ink）つきで書く（YouTube の小さなサムネイルでも読めるように）。 */
function outlined(r: Raster, s: string, x: number, y: number, key: string, scale: number, edge = 'ink'): void {
  const t = Math.max(2, Math.round(scale * 0.75));
  for (let dy = -t; dy <= t; dy += t) for (let dx = -t; dx <= t; dx += t) drawText(r, s, x + dx, y + dy + t, edge, scale);
  drawText(r, s, x, y, key, scale);
}

/** カモ（16×16 の絵）を、足が y にのるように、scale 倍で描く。 */
function drawDuck(r: Raster, look: number, cx: number, feetY: number, scale: number): void {
  const grid = duckGrid(look, 0, 'joy');
  for (const [yy, row] of grid.entries())
    for (const [xx, k] of row.entries()) if (k) r.rect(cx - 8 * scale + xx * scale, feetY - 16 * scale + yy * scale, scale, scale, k);
}

const missing = missingChars([...HOOK, BADGE, FREE, '1日'].join(''));
if (missing.length > 0) throw new Error(`ドット文字にない字があります: ${missing.join('')}`);

const colors = PALETTES.jikkyo?.colors;
if (!colors) throw new Error('パレットがありません（npm run sprites）');
const r = new Raster(W, H, 'sky');
// 紙ふぶき（スマホとカモのまわり。決まった並びで）
const confetti = ['yellow', 'rose', 'white', 'leaf', 'orange'];
for (let k = 0; k < 40; k++) r.rect(560 + ((k * 131) % 300), 330 + ((k * 89) % 200), 12, k % 3 ? 12 : 24, confetti[k % confetti.length]!);
// 草地
r.rect(0, 560, W, 160, 'moss');
r.rect(0, 560, W, 12, 'leaf');
for (let k = 0; k < 32; k++) r.rect(20 + k * 40, 600 + (k % 2) * 28, 12, 12, 'leaf');
// ゲームのスマホの画面（右）
drawPhone(r, colors);
// スマホから飛び出す、王冠のカモ（優勝）とメダル
drawDuck(r, STAR_LOOK, 740, 700, 15);
const medal = SPRITES.medal;
if (medal) r.sprite(medal, 820, 420, 6);
// 引きの言葉（左上。いちばん大きく）
outlined(r, HOOK[0]!, 48, 36, 'white', 7);
outlined(r, HOOK[1]!, 48, 164, 'yellow', 9);
// ゲームだと分かる札（引きの言葉の下。赤地に白）と、「スマホで無料」
const bw = textWidth(BADGE) * 4 + 48;
r.rect(48 + 8, 336 + 8, bw, 88, 'ink');
r.rect(48, 336, bw, 88, 'red');
outlined(r, BADGE, 72, 346, 'white', 4);
const fw = textWidth(FREE) * 4 + 40;
r.rect(48 + 6, 448 + 6, fw, 76, 'ink');
r.rect(48, 448, fw, 76, 'yellow');
drawText(r, FREE, 68, 454, 'ink', 4);
// 草地の上に、大きなロゴ
drawWordmark(r, 'KAMO CUP', 48, 596, {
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

writeFileSync(OUT, await encodePng(r, colors, (raw) => Promise.resolve(new Uint8Array(deflateSync(raw)))));
say(`サムネイル: ${OUT}`);
