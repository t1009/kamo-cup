/**
 * YouTube のサムネイル（1280×720）を描く（開発用。持ち主の「YouTube っぽいサムネイル。引きが欲しい」。D356）。
 * 画像生成は使わず、引退カードと同じ画素の板（src/pixel/raster.ts）・ドット文字・ゲームのカモの絵とパレットで描く。
 * 引きの言葉を大きく（「得意を読んで／ハナ差で勝つ。」。動画のタイトルと同じ言葉。D365）。右下に横向きのスマホで、KAMO CUP の写真判定（ゴールの線にくちばしがかかった自分のカモ）を6倍に
 * （録画のコマを、パレットの色に合わせてはめる。「写真判定」の札）、左下に大きな主役のカモ（動画のカモ。勝つのが先に分かるメダルは置かない。D365）。右上にロゴと「カモ育成レース」「スマホで無料」の札で、
 * ゲームだと分かるように（D356・D357）。3回目の5組のレビュー（「スマホの中のレースが小さくて読めない・主役のカモが動画のカモとちがう」）で D359 に直した。
 * 使い方: npx tsx scripts/build-thumb.ts [出力の PNG] [スマホの画面にするコマ（1080×1920 の PNG）]
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PALETTES } from '../src/generated/art.ts';
import { drawWordmark } from '../src/pixel/logo.ts';
import { encodePng, Raster } from '../src/pixel/raster.ts';
import { drawText, missingChars, textWidth } from '../src/pixel/text.ts';
import { duckGrid } from '../src/web/duck/look.ts';
import { say } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sns/youtube-thumb-guide.png';
/** スマホの画面にするコマ（s4 の録画の、KAMO CUP のゴールで写真判定の札が出る直前。▼が自分のカモ。raw は git に入れない。D365）。 */
const SCREEN = process.argv[3] ?? 'docs/sample/video/raw/s4/f-05508.png';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/**
 * スマホの画面に映す、録画のコマの部分（CSS。ゴールの線と、くちばしの差のカモ2羽・▼）と、倍率と、横向きのスマホの画面の左上。
 * 前は縦の画面ぜんぶを1倍、次にレースの絵を4倍で入れて、一覧の大きさではまだ何か分からなかった（5組のレビュー。D357・D359）。
 * 横 320 で番号の札と ▼ が重なって塊に見えた（4回目のレビュー）ので、D365 で自分のカモ（▼）とゴールの線だけが入るところにした。
 */
const CROP = { x: 176, y: 322, w: 120, h: 74 };
const ZOOM = 6;
const PHONE = { x: 512, y: 260, w: CROP.w * ZOOM, h: CROP.h * ZOOM };
const W = 1280;
const H = 720;
/** 引きの言葉（2行）と、ゲームだと分かる札（右上）と、ロゴの横の札（持ち主の「KAMO CUP という『ゲーム』であることがわからない」）。 */
const HOOK = ['得意を読んで', 'ハナ差で勝つ。'];
const BADGE = 'カモ育成レース';
const FREE = 'スマホで無料';
/** スマホの画面の左上の札（写真判定の決着）。 */
const PHOTO = '写真判定';
/** 主役のカモの見た目（動画のカモ「ガー子」。D365 で撮りなおしたカモ）。 */
const STAR_LOOK = 853;
/** 主役のカモと、後ろの丸い光の、横のまん中（画素）。 */
const STAR_X = 270;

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
 * 録画のコマ（1080×1920）を、CSS と同じ大きさに（3画素に1つ。ゲームの絵は CSS の整数倍なので、ドットは崩れない）して CROP を切り出し、
 * ZOOM 倍に（ドットのまま）して、1画素ずつパレットのいちばん近い色に合わせ、板の (x, y) にはめる（字のふちの中間色も、パレットの色になる）。
 */
function blitScreen(r: Raster, file: string, x: number, y: number, colors: Record<string, string>): void {
  const out = spawnSync(
    FFMPEG,
    [
      '-loglevel',
      'error',
      '-i',
      file,
      '-vf',
      `scale=360:640:flags=neighbor,crop=${String(CROP.w)}:${String(CROP.h)}:${String(CROP.x)}:${String(CROP.y)},scale=${String(PHONE.w)}:${String(PHONE.h)}:flags=neighbor`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-',
    ],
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

/** 横向きのスマホ（墨の本体・角を欠いた縁・左のカメラ）を描き、画面にコマをはめる。 */
function drawPhone(r: Raster, colors: Record<string, string>): void {
  const S = 32;
  const T = 16;
  r.rect(PHONE.x - S + 12, PHONE.y - T + 12, PHONE.w + 2 * S, PHONE.h + 2 * T, 'night');
  r.rect(PHONE.x - S, PHONE.y - T + 8, PHONE.w + 2 * S, PHONE.h + 2 * T - 16, 'ink');
  r.rect(PHONE.x - S + 8, PHONE.y - T, PHONE.w + 2 * S - 16, PHONE.h + 2 * T, 'ink');
  r.rect(PHONE.x - S + 12, PHONE.y + PHONE.h / 2 - 8, 8, 16, 'stone');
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

/** カモの後ろの丸い光（ドットの段々の円。そら色のカモが空に溶けないように。D359）。 */
function drawGlow(r: Raster, cx: number, cy: number, radius: number, block: number): void {
  for (const [edge, key] of [
    [radius, 'yellow'],
    [radius - 3 * block, 'cream'],
  ] as const)
    for (let y = -edge; y < edge; y += block)
      for (let x = -edge; x < edge; x += block) if ((x + block / 2) ** 2 + (y + block / 2) ** 2 <= edge ** 2) r.rect(cx + x, cy + y, block, block, key);
}

const missing = missingChars([...HOOK, BADGE, FREE, PHOTO].join(''));
if (missing.length > 0) throw new Error(`ドット文字にない字があります: ${missing.join('')}`);

const colors = PALETTES.jikkyo?.colors;
if (!colors) throw new Error('パレットがありません（npm run sprites）');
const r = new Raster(W, H, 'sky');
drawGlow(r, STAR_X, 560, 200, 10);
// 草地
r.rect(0, 600, W, 120, 'moss');
r.rect(0, 600, W, 12, 'leaf');
for (let k = 0; k < 32; k++) r.rect(20 + k * 40, 636 + (k % 2) * 28, 12, 12, 'leaf');
// 紙ふぶき（カモのまわり。決まった並びで）
const confetti = ['yellow', 'rose', 'white', 'leaf', 'orange'];
for (let k = 0; k < 24; k++) r.rect(40 + ((k * 131) % 420), 380 + ((k * 89) % 120), 12, k % 3 ? 12 : 24, confetti[k % confetti.length]!);
// 横向きのスマホに、写真判定のくちばしの差（右下。6倍）と「写真判定」の札
drawPhone(r, colors);
const pw = textWidth(PHOTO) * 4 + 32;
// 札は左下（カモと ▼ にかぶらないところ。D365）
const py = PHONE.y + PHONE.h - 16 - 72;
r.rect(PHONE.x + 16 + 6, py + 6, pw, 72, 'ink');
r.rect(PHONE.x + 16, py, pw, 72, 'red');
outlined(r, PHOTO, PHONE.x + 32, py + 6, 'white', 4);
// 主役のカモ（左下にいちばん大きく。メダルは、勝つのが先に分かるので置かない。D365）
drawDuck(r, STAR_LOOK, STAR_X, 712, 17);
// 引きの言葉（左上。いちばん大きく）
outlined(r, HOOK[0]!, 40, 28, 'white', 6);
outlined(r, HOOK[1]!, 40, 128, 'yellow', 7);
// 右上: ロゴと「カモ育成レース」（赤）と「スマホで無料」（黄）
drawWordmark(r, 'KAMO CUP', 780, 20, {
  scale: 4,
  top: 'yellow',
  bottom: 'orange',
  outline: 'ink',
  outlineWidth: 4,
  shadow: 'red',
  shadowOffset: 4,
  highlight: 'white',
  bold: true,
});
const bw = textWidth(BADGE) * 3 + 36;
r.rect(780 + 6, 104 + 6, bw, 64, 'ink');
r.rect(780, 104, bw, 64, 'red');
outlined(r, BADGE, 798, 112, 'white', 3);
const fw = textWidth(FREE) * 3 + 32;
r.rect(780 + 6, 176 + 6, fw, 52, 'ink');
r.rect(780, 176, fw, 52, 'yellow');
drawText(r, FREE, 796, 178, 'ink', 3);

writeFileSync(OUT, await encodePng(r, colors, (raw) => Promise.resolve(new Uint8Array(deflateSync(raw)))));
say(`サムネイル: ${OUT}`);
