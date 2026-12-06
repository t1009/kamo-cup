/**
 * YouTube のサムネイル（1280×720）を描く（開発用。持ち主の「YouTube っぽいサムネイル。引きが欲しい」。D356）。
 * 画像生成は使わず、引退カードと同じ画素の板（src/pixel/raster.ts）・ドット文字・パレットで描く。
 * 左に引きの言葉を大きく（「得意を読んで／くちばし差／で勝つ。」。競馬の言葉は使わない。タイトルとは別のことを言う。D366）と、ロゴと「カモ育成レース」の札。
 * 右に縦のスマホで、KAMO CUP の写真判定（ゴールの線に、自分のカモと相手の2羽のくちばしがかかったところ。S4 の NOSE と同じ四角）を5倍に（録画のコマを、パレットの色に合わせてはめる。「写真判定」の札）。
 * 自分のカモは「このカモ」の矢印で指す（ゲームの ▼ は、横 320 では7番と9番のどちらを指すか分からなかった。5回目の5組のレビュー）。
 * コマと矢印の場所は、録画の記録（session.json）から出す（前はコマの番号と場所を手で書いていて、撮りなおすとずれても止まらなかった。6回目のレビュー。D368）。
 * 左下の大きなカモと後ろの光・紙ふぶき・「スマホで無料」の札は、飾りに見えて目が散るので外した（同じレビュー。D366）。
 * 使い方: npx tsx scripts/build-thumb.ts [出力の PNG] [s4 の録画の session.json]
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PALETTES } from '../src/generated/art.ts';
import { drawWordmark } from '../src/pixel/logo.ts';
import { encodePng, Raster } from '../src/pixel/raster.ts';
import { drawText, missingChars, textWidth } from '../src/pixel/text.ts';
import { mineAt } from './rec-follow.ts';
import { frameAt, localTimes, markTime, raceRectFor, type RecSession } from './rec-marks.ts';
import { say } from './shorts-kit.ts';
import { NOSE, NOSE_AT } from '../video/s4.ts';

const OUT = process.argv[2] ?? 'docs/sns/youtube-thumb-guide.png';
/** s4 の録画の記録（raw は git に入れない）。スマホの画面にするのは、KAMO CUP のゴールで写真判定の札が出る直前（S4 の NOSE_AT と同じ）のコマ。 */
const SESSION = JSON.parse(readFileSync(process.argv[3] ?? 'docs/sample/video/raw/s4/session.json', 'utf8')) as RecSession;
const AT = markTime(SESSION.frames, SESSION.marks, 'cupGoal', 0, NOSE_AT);
const SCREEN = frameAt(SESSION.frames, AT);
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/**
 * スマホの画面に映す、録画のコマの部分（CSS。ゴールの線と、くちばし差のカモたち）と、倍率と、縦のスマホの画面の左上。
 * 前は横向きのスマホに横長に入れて、7番がゴールの線の手前で「差」に見えなかった（5回目のレビュー）ので、D366 で線にかかるカモたちが入る縦長にした。
 */
const CROP = NOSE;
const ZOOM = 5;
const PHONE = { x: 780, y: 84, w: CROP.w * ZOOM, h: CROP.h * ZOOM };
/** 矢印の先の、自分のカモの中心からのずれ（CSS。左の番号の札の手前・からだの高さのまん中）。 */
const POINT_FROM_MINE = { x: -28, y: 12 };
/** 「このカモ」の札の左の端（画素。引きの言葉の右・スマホの左）。 */
const POINTER_X = 630;
/** 自分のカモの、スマホの画面の中の場所（画素。矢印の先）。録画の記録から出し、画面の外なら止める。 */
const MINE = (() => {
  const rect = raceRectFor(SESSION, 'cupGoal');
  // 自分のカモの記録は手元の時計（印と同じ物差し）なので、コマの時刻 AT をもどしてから引く（別の目のレビュー。D368）
  const local = localTimes(SESSION.frames, AT, 1, 1)[0]!;
  const c = rect && SESSION.mine ? mineAt(rect, SESSION.mine, local) : null;
  if (!c) throw new Error('録画に、KAMO CUP の自分のカモの場所がありません');
  const p = { x: Math.round((c.x + POINT_FROM_MINE.x - CROP.x) * ZOOM), y: Math.round((c.y + POINT_FROM_MINE.y - CROP.y) * ZOOM) };
  if (p.x < 0 || p.y < 0 || p.x >= PHONE.w || p.y >= PHONE.h)
    throw new Error(`自分のカモが、スマホの画面の外です（${String(p.x)}, ${String(p.y)}）。NOSE を見なおしてください`);
  return p;
})();
const W = 1280;
const H = 720;
/** 引きの言葉（3行）と、ゲームだと分かる札と、矢印の札。 */
const HOOK = ['得意を読んで', 'くちばし差', 'で勝つ。'];
const BADGE = 'カモ育成レース';
const MINE_LABEL = 'このカモ';
/** スマホの画面の札（写真判定の決着）と、その上の端（画素。2羽の下の水の上）。 */
const PHOTO = '写真判定';
const PHOTO_Y = PHONE.y + PHONE.h - 84;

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

/** 縦のスマホ（墨の本体・角を欠いた縁・上のカメラ）を描き、画面にコマをはめる。 */
function drawPhone(r: Raster, colors: Record<string, string>): void {
  const S = 16;
  const T = 32;
  r.rect(PHONE.x - S + 12, PHONE.y - T + 12, PHONE.w + 2 * S, PHONE.h + 2 * T, 'night');
  r.rect(PHONE.x - S, PHONE.y - T + 8, PHONE.w + 2 * S, PHONE.h + 2 * T - 16, 'ink');
  r.rect(PHONE.x - S + 8, PHONE.y - T, PHONE.w + 2 * S - 16, PHONE.h + 2 * T, 'ink');
  r.rect(PHONE.x + PHONE.w / 2 - 8, PHONE.y - T + 12, 16, 8, 'stone');
  blitScreen(r, SCREEN, PHONE.x, PHONE.y, colors);
}

/** 字を、太い縁どり（ink）つきで書く（YouTube の小さなサムネイルでも読めるように）。 */
function outlined(r: Raster, s: string, x: number, y: number, key: string, scale: number, edge = 'ink'): void {
  const t = Math.max(2, Math.round(scale * 0.75));
  for (let dy = -t; dy <= t; dy += t) for (let dx = -t; dx <= t; dx += t) drawText(r, s, x + dx, y + dy + t, edge, scale);
  drawText(r, s, x, y, key, scale);
}

/** 「このカモ」の札と、自分のカモを指す右向きの矢印（ドットの三角。墨の縁）。札の左上 (x, y)、矢印の先 (tipX, 札の高さのまん中)。 */
function drawPointer(r: Raster, x: number, y: number, tipX: number): void {
  const scale = 3;
  const h = 64;
  const w = textWidth(MINE_LABEL) * scale + 32;
  const mid = y + h / 2;
  const head = 40;
  // 墨の縁（影）→ 黄の本体
  for (const [d, key] of [
    [6, 'ink'],
    [0, 'yellow'],
  ] as const) {
    r.rect(x + d, y + d, w, h, key);
    r.rect(x + w + d, mid - 8 + d, tipX - head - x - w, 16, key);
    for (let k = 0; k < head; k += 4) r.rect(tipX - head + k + d, mid - (head - k) / 2 + d, 4, head - k, key);
  }
  drawText(r, MINE_LABEL, x + 16, y + 8, 'ink', scale);
}

const missing = missingChars([...HOOK, BADGE, MINE_LABEL, PHOTO].join(''));
if (missing.length > 0) throw new Error(`ドット文字にない字があります: ${missing.join('')}`);

const colors = PALETTES.jikkyo?.colors;
if (!colors) throw new Error('パレットがありません（npm run sprites）');
const r = new Raster(W, H, 'sky');
// 草地
r.rect(0, 640, W, 80, 'moss');
r.rect(0, 640, W, 12, 'leaf');
for (let k = 0; k < 32; k++) r.rect(20 + k * 40, 668 + (k % 2) * 24, 12, 12, 'leaf');
// 縦のスマホに、写真判定のくちばし差（右。5倍）と「写真判定」の札（下の左。カモと線にかぶらない水の上）
drawPhone(r, colors);
const pw = textWidth(PHOTO) * 3 + 28;
r.rect(PHONE.x + 12 + 6, PHOTO_Y + 6, pw, 60, 'ink');
r.rect(PHONE.x + 12, PHOTO_Y, pw, 60, 'red');
outlined(r, PHOTO, PHONE.x + 26, PHOTO_Y + 4, 'white', 3);
// 左上: ロゴと「カモ育成レース」（赤）
drawWordmark(r, 'KAMO CUP', 40, 24, {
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
r.rect(380 + 6, 30 + 6, bw, 64, 'ink');
r.rect(380, 30, bw, 64, 'red');
outlined(r, BADGE, 398, 38, 'white', 3);
// 引きの言葉（左。いちばん大きく）
outlined(r, HOOK[0]!, 40, 140, 'white', 6);
outlined(r, HOOK[1]!, 40, 260, 'yellow', 7);
outlined(r, HOOK[2]!, 40, 390, 'yellow', 7);
// 自分のカモを指す矢印（スマホの画面の自分のカモへ）
drawPointer(r, POINTER_X, PHONE.y + MINE.y - 32, PHONE.x + MINE.x);

writeFileSync(OUT, await encodePng(r, colors, (raw) => Promise.resolve(new Uint8Array(deflateSync(raw)))));
say(`サムネイル: ${OUT}`);
