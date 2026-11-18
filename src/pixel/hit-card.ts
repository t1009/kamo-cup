/**
 * 的中カード（1200×630。D167）。今夜の予想レースを当てた人が、ネタばれせずに「何人中、何人だけが当てたか」をシェアする。
 * 載せるのは: 日付・レースの名前・当てたカモ（枠・名前・見た目）・〇人中△人だけ・倍率・名前の横に出している実績。
 * 2連単・ワイド（D168）は、当てた2羽を並べ、組み合わせ（3→5・3-5）を大きく出す。
 * 引退カード（kamo-card.ts）と同じ枠・ロゴ・文字（DotGothic16 の格子）・パレットでそろえる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { duckGrid } from '../web/duck/look.ts';

export const HIT_CARD_W = 1200;
export const HIT_CARD_H = 630;

export interface HitCardData {
  /** 英語で描く（決まり文句。名前・日付・レース名・実績は呼ぶ側が訳して渡す）。 */
  en?: boolean;
  /** 「11月13日の夜」。 */
  dayLabel: string;
  /** 「KAMO CUP 本戦」「ファイナルレース」など。 */
  raceName: string;
  /** 予想の種類（なければ単勝）。 */
  kind?: 'win' | 'exacta' | 'wide';
  /** 2連単・ワイドの2羽目（2連単は2着のカモ）。 */
  second?: { lane: number; name: string; look: number };
  lane: number;
  name: string;
  look: number;
  odds: number;
  /** 予想した人の数と、当てた人の数。 */
  total: number;
  winners: number;
  /** 名前の横に出している実績（なければ null）。 */
  title?: string | null;
}

/** 文字を右寄せで書く。 */
function drawRight(r: Raster, s: string, right: number, y: number, key: string, scale: number): void {
  drawText(r, s, right - textWidth(s) * scale, y, key, scale);
}

/** 的中カードを描く。 */
export function renderHitCard(d: HitCardData): Raster {
  const W = HIT_CARD_W;
  const H = HIT_CARD_H;
  const r = new Raster(W, H, 'night');
  r.frame(12, 12, W - 24, H - 24, 8, 'yellow');
  r.frame(28, 28, W - 56, H - 56, 4, 'dusk');
  drawWordmark(r, 'KAMO CUP', 52, 46, { scale: 3, top: 'yellow', bottom: 'orange', outline: 'ink', outlineWidth: 3, shadow: 'red', shadowOffset: 3, highlight: 'white', bold: true });
  drawRight(r, d.dayLabel, W - 56, 56, 'cream', 2);
  drawRight(r, '#KAMOCUP', W - 56, 94, 'stone', 1);

  // 左: 夜のレースの舞台（照明と観客）と、喜ぶカモ（16×16 を 18倍）
  const SX = 52;
  const SY = 132;
  const SW = 400;
  const SH = 432;
  r.rect(SX, SY, SW, SH, 'dusk');
  for (let k = 0; k < (SW - 16) / 16; k++) {
    const x = SX + 8 + k * 16;
    r.rect(x, SY + 24 + (k % 2) * 6, 8, 8, ['rose', 'sky', 'cream', 'yellow'][k % 4]!);
    r.rect(x + 8, SY + 52 + (k % 2) * 6, 8, 8, ['sky', 'cream', 'yellow', 'rose'][k % 4]!);
  }
  // 照明（左右の上から）
  for (let k = 0; k < 6; k++) {
    r.rect(SX + 16 + k * 6, SY + 8 + k * 6, 8, 8, 'yellow');
    r.rect(SX + SW - 24 - k * 6, SY + 8 + k * 6, 8, 8, 'yellow');
  }
  r.rect(SX, SY + SH - 96, SW, 96, 'moss');
  r.rect(SX, SY + SH - 96, SW, 8, 'leaf');
  // カモ: 単勝は1羽を18倍で真ん中に、2連単・ワイドは2羽を11倍で並べる
  const put = (look: number, lane: number, S: number, cx: number) => {
    const grid = duckGrid(look, lane, 'joy');
    const feet = grid.reduce((last, row, yy) => (row.some((k) => k) ? yy : last), 15);
    const dx = cx - 8 * S;
    const dy = SY + SH - 96 - (feet + 1) * S;
    grid.forEach((row, yy) => row.forEach((k, xx) => k && r.rect(dx + xx * S, dy + yy * S, S, S, k)));
  };
  if (d.second) {
    put(d.look, d.lane, 11, SX + SW / 4 + 8);
    put(d.second.look, d.second.lane, 11, SX + (SW * 3) / 4 - 8);
  } else put(d.look, d.lane, 18, SX + SW / 2);

  // 右: 的中！・レース・カモ・何人中何人だけ・倍率
  const RX = 488;
  drawText(r, d.en ? 'HIT!' : '的中！', RX, 140, 'yellow', 5);
  const kindName = d.kind === 'exacta' ? (d.en ? 'Exacta' : '2連単') : d.kind === 'wide' ? (d.en ? 'Wide' : 'ワイド') : '';
  drawText(r, kindName ? `${d.raceName}・${kindName}` : d.raceName, RX, 236, 'cream', 2);
  if (d.second) {
    // 組み合わせを大きく、その下に2羽の名前
    drawText(r, `${d.lane} ${d.kind === 'exacta' ? '→' : '-'} ${d.second.lane}`, RX, 266, 'white', 3);
    drawText(r, `${d.name}${d.kind === 'exacta' ? ' → ' : '・'}${d.second.name}`, RX + 168, 282, 'cream', 2);
  } else drawText(r, `${d.lane}${d.en ? ' ' : '番 '}${d.name}`, RX, 280, 'white', 3);
  const rare = d.en
    ? (d.winners === 1 ? `Only 1 of ${d.total} hit it` : `Only ${d.winners} of ${d.total} hit it`)
    : (d.winners === 1 ? `${d.total}人中 ひとりだけ` : `${d.total}人中 ${d.winners}人だけ`);
  r.rect(RX, 352, W - 56 - RX, 88, 'ink');
  drawText(r, rare, RX + 16, 364, 'yellow', 4);
  drawText(r, d.en ? `${d.odds.toFixed(1)}x payout` : `倍率 ${d.odds.toFixed(1)}倍`, RX, 460, 'orange', 3);
  if (d.title) drawText(r, d.en ? `Achievement: ${d.title}` : `実績「${d.title}」`, RX, 516, 'cream', 2);
  drawRight(r, d.en ? 'Duck racing, no money' : 'お金を賭けないカモレース', W - 56, 560, 'stone', 2);
  return r;
}
