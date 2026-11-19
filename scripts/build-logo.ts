/**
 * KAMO CUP のロゴとファビコンを描き出す（ビルドのときに実行。npm run build に含まれる）。
 * - src/web/public/kamo-cup-header.png … 見出し用（背景は ink）
 * - src/web/public/kamo-cup-title.png  … タイトル画面用（背景は night。カモとカタカナの読みつき）
 * - src/web/public/kamo-favicon.svg    … ファビコン（カモの頭）
 * - src/web/public/kamo-cup-og.png     … サイトのカード（OGP。1200×630。D173）
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { drawText, textWidth } from '../src/pixel/text.ts';
import { drawWordmark, type WordmarkStyle } from '../src/pixel/logo.ts';
import { PALETTES } from '../src/generated/art.ts';
import { duckGrid } from '../src/web/duck/look.ts';
import { renderSiteCard } from '../src/pixel/site-card.ts';

const colors = PALETTES.jikkyo!.colors;
/** PNG に書くための圧縮（node:zlib の deflate を、encodePng が受け取る形にする）。 */
const deflate = (raw: Uint8Array<ArrayBuffer>) => Promise.resolve(new Uint8Array(deflateSync(raw)));
const NAME = 'KAMO CUP';
const gold: WordmarkStyle = {
  scale: 2,
  top: 'yellow',
  bottom: 'orange',
  outline: 'ink',
  outlineWidth: 2,
  shadow: 'red',
  shadowOffset: 2,
  highlight: 'white',
  bold: true,
};

/** 太字・字の間1ドットのときのロゴの幅（ドット）。 */
function markWidth(text: string, scale: number): number {
  const chars = Array.from(text);
  return (chars.reduce((a, ch) => a + textWidth(ch), 0) + (chars.length - 1) + 1) * scale;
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
  for (let y = 3; y < 11; y++)
    for (let x = 7; x < 16; x++) {
      const k = g[y]![x];
      if (k) rects.push(`<rect x="${x - 7}" y="${y - 3}" width="1" height="1" fill="${colors[k]}"/>`);
    }
  writeFileSync(
    'src/web/public/kamo-favicon.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" shape-rendering="crispEdges"><title>KAMO CUP</title>${rects.join('')}</svg>`,
  );
}
writeFileSync('src/web/public/kamo-cup-og.png', await encodePng(renderSiteCard(), colors, deflate));
process.stdout.write('ロゴ: kamo-cup-header.png / kamo-cup-title.png / kamo-favicon.svg / kamo-cup-og.png\n');

// ホーム画面のアイコンと manifest（PWA。D148）: 王冠とほっぺのクリーム色のカモ1羽（16×16）を整数倍で、夜の色の上に置く
{
  const g = duckGrid(530, 0, 'run1', false);
  // 絵のある範囲（上の空いた段を数えずに、真ん中に置く）
  let x0 = 16,
    x1 = 0,
    y0 = 16,
    y1 = 0;
  g.forEach((row, y) =>
    row.forEach((k, x) => {
      if (!k) return;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }),
  );
  const icon = async (file: string, size: number, scale: number) => {
    const r = new Raster(size, size, 'night');
    const ox = Math.floor((size - (x1 - x0 + 1) * scale) / 2) - x0 * scale;
    // 地面の1段ぶん上に寄せる
    const oy = Math.floor((size - (y1 - y0 + 2) * scale) / 2) - y0 * scale;
    // 足もとの地面（カモが浮いて見えないように）
    r.rect(0, oy + (y1 + 1) * scale - Math.floor(scale / 2), size, size, 'dusk');
    g.forEach((row, y) => row.forEach((k, x) => k && r.rect(ox + x * scale, oy + y * scale, scale, scale, k)));
    writeFileSync(`src/web/public/${file}`, await encodePng(r, colors, deflate));
  };
  await icon('kamo-icon-192.png', 192, 9);
  await icon('kamo-icon-512.png', 512, 24);
  // まわりを丸く切られても欠けないよう、真ん中の円の中に収める（maskable）
  await icon('kamo-icon-maskable-512.png', 512, 18);
  await icon('kamo-apple-touch-icon.png', 180, 8);
  const manifest = {
    name: 'KAMO CUP カモカップ',
    short_name: 'KAMO CUP',
    description: 'お金を賭けない、ドット絵のカモレース。毎日の卵を、その日のうちに未勝利から G1 へ。',
    id: '/',
    start_url: '/?from=home',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'ja',
    background_color: colors.night,
    theme_color: '#14141f',
    icons: [
      { src: '/kamo-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/kamo-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/kamo-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  writeFileSync('src/web/public/manifest.webmanifest', `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write('アイコン: kamo-icon-192.png / kamo-icon-512.png / kamo-icon-maskable-512.png / kamo-apple-touch-icon.png / manifest.webmanifest\n');
}
