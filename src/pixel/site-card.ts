/**
 * サイトのカード（1200×630。D173・D438）。トップページ（/）や、挑戦状などが見つからないときの OGP。ビルドのとき（scripts/build-logo.ts）に静的な PNG にする。
 * 同じ1羽の「卵を割る → きたえる → G1 で1着」を3コマで並べて、カモを育てるゲームだと、開く前に分かるようにする
 * （D438。前の絵は、大きなロゴと、知らないカモ6羽のレースだった）。「お金を賭けない」は書かない（かえって賭けごとを思わせる）。予想レースも書かない（しまってある。D349）。
 */
import { SPRITES } from '../generated/art.ts';
import { drawBird, HERO_LOOK } from './bird.ts';
import { drawWordmark } from './logo.ts';
import { Raster } from './raster.ts';
import { drawCenter, drawRight } from './text-lay.ts';

const SITE_CARD_W = 1200;
const SITE_CARD_H = 630;
/** コマの大きさと、上のはし・左のはし。地面の高さは 60。 */
const PANEL = { y: 160, w: 344, h: 300, ground: 60 };
const LEFTS = [36, 428, 820] as const;
/** カモの足の裏と、トロフィー・卵の底の高さ。 */
const FOOT = PANEL.y + PANEL.h - 30;
const BIRD = 12;

/** コマの枠と景色（空・地面・地面のふち）。 */
function drawPanel(r: Raster, x: number, tones: readonly [sky: string, ground: string, edge: string]): void {
  const { y, w, h, ground } = PANEL;
  r.rect(x - 6, y - 6, w + 12, h + 12, 'ink');
  r.rect(x, y, w, h, tones[0]);
  r.rect(x, y + h - ground, w, ground, tones[1]);
  r.rect(x, y + h - ground, w, 8, tones[2]);
}

/** ドット絵を、左右の真ん中と底の高さで置く。 */
function drawArt(r: Raster, id: string, at: { x: number; bottom: number }, scale: number): void {
  const art = SPRITES[id]!;
  r.sprite(art, Math.round(at.x - (art.rows[0]!.length * scale) / 2), at.bottom - art.rows.length * scale, scale);
}

/** 1コマ目: 夜の巣の卵。 */
function drawEgg(r: Raster, x: number): void {
  drawPanel(r, x, ['dusk', 'bark', 'wood']);
  for (let k = 0; k < 12; k++) r.rect(x + 20 + ((k * 71) % 300), PANEL.y + 16 + ((k * 43) % 130), 8, 8, k % 3 ? 'stone' : 'cream');
  drawArt(r, 'tamago', { x: x + PANEL.w / 2, bottom: FOOT - 10 }, 11);
}

/** 2コマ目: 走りこみ（右上に、伸びの棒）。 */
function drawTraining(r: Raster, x: number): void {
  drawPanel(r, x, ['sky', 'wood', 'bark']);
  drawArt(r, 'kumo', { x: x + 70, bottom: PANEL.y + 66 }, 5);
  drawBird(r, { look: HERO_LOOK, frame: 'run2' }, x + 70, FOOT - 15 * BIRD, BIRD);
  for (let k = 0; k < 6; k++) r.rect(x + 24 + (k % 3) * 18, FOOT - 94 + k * 14, 12, 6, 'white');
  drawArt(r, 'nobi-5', { x: x + PANEL.w - 54, bottom: PANEL.y + 76 }, 4);
}

/** 3コマ目: 1着のよろこび（紙ふぶきとトロフィー）。 */
function drawWin(r: Raster, x: number): void {
  drawPanel(r, x, ['sea', 'moss', 'leaf']);
  for (let k = 0; k < 26; k++) r.rect(x + 8 + ((k * 61) % 324), PANEL.y + 10 + ((k * 37) % 170), 8, k % 2 ? 8 : 14, ['yellow', 'rose', 'sky', 'cream'][k % 4]!);
  drawBird(r, { look: HERO_LOOK, frame: 'joy' }, x + 26, FOOT - 15 * BIRD, BIRD);
  drawArt(r, 'trophy', { x: x + 268, bottom: FOOT - 4 }, 7);
}

/** サイトのカードを描く。 */
export function renderSiteCard(): Raster {
  const r = new Raster(SITE_CARD_W, SITE_CARD_H, 'night');
  // 見出し（1ドットずらして重ねて、太くする）
  for (const shift of [-3, 3]) drawCenter(r, 'カモを育てて、G1 へ！', SITE_CARD_W / 2 + shift, 34, 'yellow', 6);
  const [egg, training, win] = LEFTS;
  drawEgg(r, egg);
  drawTraining(r, training);
  drawWin(r, win);
  for (const [k, words] of ['卵を割る', 'きたえる', 'G1 で1着'].entries()) drawCenter(r, words, LEFTS[k]! + PANEL.w / 2, 474, k === 2 ? 'yellow' : 'cream', 3);
  // コマのあいだの、右向きの三角
  for (const x of [training, win]) for (let k = 0; k < 7; k++) r.rect(x - 36 + k * 4, PANEL.y + PANEL.h / 2 - 28 + k * 4, 4, 56 - k * 8, 'yellow');
  drawWordmark(r, 'KAMO CUP', 40, 548, {
    scale: 3,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 3,
    shadow: 'red',
    shadowOffset: 3,
    highlight: 'white',
    bold: true,
  });
  drawRight(r, '登録なし・無料・1羽10分ほど', SITE_CARD_W - 40, 562, 'cream', 2);
  return r;
}
