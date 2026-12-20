/**
 * サイトのカード（1200×630。D173）。トップページ（/）や、挑戦状などが見つからないときの OGP。
 * これまでは小さなタイトルの絵（twitter:card summary）で、URL を貼ってもタイムラインで目立たなかった。
 * 大きなロゴ・ひとこと・カモたちのレースの場面・毎日の予定を1枚にする。ビルドのとき（scripts/build-logo.ts）に静的な PNG にする。
 * 的中カード・引退カード・挑戦状カードと同じ枠・ロゴ・文字・パレットでそろえる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { duckGrid, type Frame } from '../web/duck/look.ts';

export const SITE_CARD_W = 1200;
export const SITE_CARD_H = 630;

/** 太字・字の間1ドットのときのロゴの幅（ドット）。 */
function markWidth(text: string, scale: number): number {
  return (Array.from(text).reduce((a, ch) => a + textWidth(ch), 0) + (Array.from(text).length - 1) + 1) * scale;
}

/** 真ん中そろえで書く。 */
function drawCenter(r: Raster, s: string, y: number, key: string, scale: number): void {
  drawText(r, s, Math.round((SITE_CARD_W - textWidth(s) * scale) / 2), y, key, scale);
}

/** サイトのカードを描く。 */
export function renderSiteCard(): Raster {
  const W = SITE_CARD_W;
  const H = SITE_CARD_H;
  const r = new Raster(W, H, 'night');
  r.frame(12, 12, W - 24, H - 24, 8, 'yellow');
  r.frame(28, 28, W - 56, H - 56, 4, 'dusk');

  // 大きなロゴと、ひとこと
  const ms = 6;
  drawWordmark(r, 'KAMO CUP', Math.round((W - markWidth('KAMO CUP', ms)) / 2), 52, {
    scale: ms,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 5,
    shadow: 'red',
    shadowOffset: 6,
    highlight: 'white',
    bold: true,
  });
  drawCenter(r, 'お金を賭けない、ドット絵のカモレース', 196, 'cream', 3);

  // レースの場面: 夜の観客の明かり・芝のコース・ゴールの白黒の柱・走る6羽
  const SX = 52;
  const SY = 268;
  const SW = W - 104;
  const SH = 252;
  r.rect(SX, SY, SW, SH, 'dusk');
  for (let k = 0; k < SW / 16 - 1; k++) {
    const x = SX + 8 + k * 16;
    r.rect(x, SY + 16 + (k % 2) * 6, 8, 8, ['rose', 'sky', 'cream', 'yellow'][k % 4]!);
    r.rect(x + 8, SY + 40 + (k % 2) * 6, 8, 8, ['sky', 'cream', 'yellow', 'rose'][k % 4]!);
  }
  const GY = SY + SH - 64;
  r.rect(SX, GY, SW, 64, 'moss');
  r.rect(SX, GY, SW, 8, 'leaf');
  // ゴール（右の端に白黒の柱）
  const FX = SX + SW - 72;
  for (let k = 0; k < (SH - 64) / 16; k++) r.rect(FX, SY + 64 + k * 16, 16, 16, k % 2 ? 'ink' : 'white');
  r.rect(FX, GY, 16, 64, 'white');
  // 6羽（枠の色のゼッケン。少しずつずらして、競り合っているように。16×16 を 7倍）
  const S = 7;
  const looks = [530, 64, 120, 310, 210, 505];
  const xs = [880, 740, 620, 490, 360, 220];
  const frames: Frame[] = ['run1', 'run2', 'run1', 'run2', 'run1', 'run2'];
  // 奥の列（偶数）を先に、手前の列（奇数）をあとに描く
  [0, 2, 4, 1, 3, 5].forEach((k) => {
    const look = looks[k]!;
    const grid = duckGrid(look, k + 1, frames[k]!);
    const feet = grid.reduce((last, row, yy) => (row.some((c) => c) ? yy : last), 15);
    // 奥の列と手前の列を交互に（重なりすぎないように）
    const dy = GY + (k % 2 ? 44 : 14) - (feet + 1) * S;
    grid.forEach((row, yy) => row.forEach((c, xx) => c && r.rect(SX + xs[k]! + xx * S, dy + yy * S, S, S, c)));
  });

  // 毎日の予定（予想レースはしまってあるので書かない。D349・D383）
  drawCenter(r, '毎日0時に新しい卵　1日3分　登録なし', 548, 'yellow', 2);
  return r;
}
