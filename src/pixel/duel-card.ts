/**
 * 挑戦状カード（1200×630。D172）。友だちに送る挑戦状のリンク（/c/合言葉）の OGP。
 * これまでは小さなロゴの絵だけで、タイムラインで目立たなかった。挑戦するカモ・クラス・コース・天気を絵にして「勝てる？」と問う。
 * 勝ち負けの数は載せない（絵は長くしまうので、変わる数字を入れると古くなる）。
 * 的中カード（hit-card.ts）・引退カード（kamo-card.ts）と同じ枠・ロゴ・文字・パレットでそろえる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { duckGrid } from '../web/duck/look.ts';

export const DUEL_CARD_W = 1200;
export const DUEL_CARD_H = 630;

export interface DuelCardData {
  /** 挑戦した人の呼び名。 */
  owner: string;
  /** カモの名前・見た目・ハンデの段の言葉（G1 優勝・G1・重賞・L・未勝利）。 */
  name: string;
  look: number;
  stage: string;
  /** 厩舎の引退したカモ。 */
  stable: boolean;
  /** コースの名前と天気の言葉（晴れ・雨・風）。 */
  courseName: string;
  weather: 'hare' | 'ame' | 'kaze';
  weatherLabel: string;
}

/** 幅に収まるいちばん大きい倍率。 */
function fit(s: string, maxW: number, maxScale: number, minScale = 1): number {
  for (let k = maxScale; k > minScale; k--) if (textWidth(s) * k <= maxW) return k;
  return minScale;
}

/** 文字を右寄せで書く。 */
function drawRight(r: Raster, s: string, right: number, y: number, key: string, scale: number): void {
  drawText(r, s, right - textWidth(s) * scale, y, key, scale);
}

/** 挑戦状カードを描く。 */
export function renderDuelCard(d: DuelCardData): Raster {
  const W = DUEL_CARD_W;
  const H = DUEL_CARD_H;
  const r = new Raster(W, H, 'night');
  // 挑戦状らしく、外の枠は赤
  r.frame(12, 12, W - 24, H - 24, 8, 'red');
  r.frame(28, 28, W - 56, H - 56, 4, 'dusk');
  drawWordmark(r, 'KAMO CUP', 52, 46, { scale: 3, top: 'yellow', bottom: 'orange', outline: 'ink', outlineWidth: 3, shadow: 'red', shadowOffset: 3, highlight: 'white', bold: true });
  drawRight(r, '#KAMOCUP', W - 56, 62, 'stone', 1);

  // 左: 昼のコース（空と芝）と天気、待ちかまえるカモ（16×16 を 18倍、右向きのまま）
  const SX = 52;
  const SY = 132;
  const SW = 400;
  const SH = 432;
  const sky = d.weather === 'ame' ? 'stone' : 'sky';
  r.rect(SX, SY, SW, SH, sky);
  if (d.weather === 'hare') {
    // お日さま（四角を重ねた丸）。カモの頭やかぶりものにかからない左上に
    r.rect(SX + 24, SY + 24, 48, 48, 'yellow');
    r.rect(SX + 16, SY + 36, 64, 24, 'yellow');
    r.rect(SX + 36, SY + 16, 24, 64, 'yellow');
  } else if (d.weather === 'ame') {
    for (let k = 0; k < 18; k++) r.rect(SX + 12 + ((k * 53) % (SW - 24)), SY + 16 + ((k * 37) % 220), 4, 16, 'sea');
  } else {
    for (let k = 0; k < 5; k++) r.rect(SX + 24 + ((k * 71) % 200), SY + 32 + k * 44, 96 + (k % 2) * 48, 4, 'white');
  }
  r.rect(SX, SY + SH - 96, SW, 96, 'moss');
  r.rect(SX, SY + SH - 96, SW, 8, 'leaf');
  const S = 18;
  const grid = duckGrid(d.look, 0, 'smile');
  const feet = grid.reduce((last, row, yy) => (row.some((k) => k) ? yy : last), 15);
  const dx = SX + SW / 2 - 8 * S;
  const dy = SY + SH - 96 - (feet + 1) * S;
  grid.forEach((row, yy) => row.forEach((k, xx) => k && r.rect(dx + xx * S, dy + yy * S, S, S, k)));
  // 芝の上にコースと天気（2行。1行にすると小さくなりすぎる）
  drawText(r, d.courseName, SX + 16, SY + SH - 96 + 16, 'white', fit(d.courseName, SW - 32, 2));
  drawText(r, `天気 ${d.weatherLabel}`, SX + 16, SY + SH - 96 + 52, 'cream', 2);

  // 右: 挑戦状・だれから・カモ・クラス・勝てる？
  const RX = 488;
  const RW = W - 56 - RX;
  drawText(r, '挑戦状', RX, 140, 'red', 5);
  const from = `${d.owner}さんから`;
  drawText(r, from, RX + 16 * 5 * 3 + 24, 172, 'cream', fit(from, RW - 16 * 15 - 24, 2));
  drawText(r, d.stable ? '厩舎の引退カモ' : '今日のカモ', RX, 236, 'stone', 2);
  const nm = d.name;
  const ns = fit(nm, RW - textWidth(d.stage) * 2 - 48, 4, 2);
  drawText(r, nm, RX, 268, 'white', ns);
  // クラスの札（黄色の箱）
  const tw = textWidth(d.stage) * 2 + 24;
  const tx = RX + textWidth(nm) * ns + 24;
  r.rect(tx, 272, tw, 48, 'yellow');
  drawText(r, d.stage, tx + 12, 280, 'ink', 2);
  // 問いかけ
  r.rect(RX, 352, RW, 88, 'ink');
  const q = 'このカモに勝てる？';
  const qs = fit(q, RW - 32, 4, 2);
  drawText(r, q, RX + 16, 352 + Math.floor((88 - 16 * qs) / 2), 'yellow', qs);
  drawText(r, '登録なし・1分で勝負。挑めるのは3回まで', RX, 462, 'cream', 2);
  drawRight(r, 'お金を賭けないカモレース', W - 56, 560, 'stone', 2);
  return r;
}
