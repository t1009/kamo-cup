/**
 * 的中カード（1200×630。D167）。予想レース（毎時0分。D227 までは21時の回も）を当てた人が、ネタばれせずに「何人中、何人だけが当てたか」をシェアする。
 * 載せるのは: 日付・レースの名前・当てたカモ（枠・名前・見た目）・〇人中△人だけ・倍率・名前の横に出している実績。
 * 2連単・ワイド（D168）は、当てた2羽を並べ、組み合わせ（3→5・3-5）を大きく出す。
 * 引退カード（kamo-card.ts）と同じ枠・ロゴ・文字（DotGothic16 の格子）・パレットでそろえる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { LANE_COLOR, duckGrid } from '../web/duck/look.ts';

export const HIT_CARD_W = 1200;
export const HIT_CARD_H = 630;

export interface HitCardData {
  /** 英語で描く（決まり文句。名前・日付・レース名・実績は呼ぶ側が訳して渡す）。 */
  en?: boolean;
  /** 「11月13日の夜」。 */
  dayLabel: string;
  /** 「KAMO CUP 本戦」「G1 メインレース」など。 */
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

/** 幅に収まるいちばん大きい倍率（はみ出さないように。D169）。 */
function fit(s: string, maxW: number, maxScale: number, minScale = 1): number {
  for (let k = maxScale; k > minScale; k--) if (textWidth(s) * k <= maxW) return k;
  return minScale;
}

/**
 * 「〇人中△人だけ」の言い方（D169）。人が少ないとき・全員が当てたときは「だけ」と言わない。
 * @returns 大きく書く1行と、その下の小さい1行（当てた人の割合。なければ空）
 */
export function hitRareText(d: Pick<HitCardData, 'en' | 'total' | 'winners'>): { main: string; sub: string } {
  const pct = d.total ? Math.round((d.winners / d.total) * 1000) / 10 : 100;
  if (d.total <= 1) return { main: d.en ? 'The only pick, and a hit' : 'ひとりで予想して的中', sub: '' };
  if (d.winners >= d.total) return { main: d.en ? `All ${d.total} hit it` : `${d.total}人みんな的中`, sub: '' };
  if (d.total < 5) return { main: d.en ? `${d.winners} of ${d.total} hit it` : `${d.total}人中 ${d.winners}人が的中`, sub: '' };
  const main = d.en
    ? d.winners === 1
      ? `Only 1 of ${d.total}`
      : `Only ${d.winners} of ${d.total}`
    : d.winners === 1
      ? `${d.total}人中 ひとりだけ`
      : `${d.total}人中 ${d.winners}人だけ`;
  return { main, sub: d.en ? `Only ${pct}% hit it` : `当てたのは ${pct}%` };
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
  drawWordmark(r, 'KAMO CUP', 52, 46, {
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
  // 日付は3倍（D174）。#KAMOCUP はシェアの文に入るので絵には描かない
  drawRight(r, d.dayLabel, W - 56, 50, 'cream', 3);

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
  // 枠の番号の札（D171）: カモの足もとの芝に、枠の色の札と番号。2連単は「1着」「2着」も（どちらが何番か、絵だけで分かるように）
  const plate = (lane: number, cx: number, place: string) => {
    const col = LANE_COLOR[lane - 1] ?? 'stone';
    const num = String(lane);
    const lw = place ? textWidth(place) * 2 + 8 : 0;
    const x = Math.round(cx - (56 + lw) / 2);
    const y = SY + SH - 96 + 20;
    r.rect(x, y, 56, 56, 'ink');
    r.rect(x + 4, y + 4, 48, 48, col);
    const dark = col === 'ink' || col === 'red' || col === 'sea' || col === 'leaf';
    drawText(r, num, x + 28 - Math.round((textWidth(num) * 3) / 2), y + 4, dark ? 'white' : 'ink', 3);
    if (place) drawText(r, place, x + 64, y + 12, 'white', 2);
  };
  if (d.second) {
    const L = SX + SW / 4 + 8;
    const R = SX + (SW * 3) / 4 - 8;
    put(d.look, d.lane, 11, L);
    put(d.second.look, d.second.lane, 11, R);
    const ex = d.kind === 'exacta';
    plate(d.lane, L, ex ? (d.en ? '1st' : '1着') : '');
    plate(d.second.lane, R, ex ? (d.en ? '2nd' : '2着') : '');
  } else {
    put(d.look, d.lane, 18, SX + SW / 2);
    plate(d.lane, SX + SW / 2, '');
  }

  // 大穴の判（D170）: 10倍以上で当てたら赤い判。1羽のときは右下の芝、2羽のときは札と重ならないよう右上の空いたところ
  if (d.odds >= 10) {
    const label = d.en ? 'LONGSHOT' : '大穴';
    const sc = d.en ? 2 : 3;
    const w = textWidth(label) * sc + 24;
    const x = SX + SW - w - 12;
    const y = d.second ? SY + 84 : SY + SH - 96 + 20;
    r.rect(x, y, w, 16 * sc + 16, 'red');
    r.frame(x + 4, y + 4, w - 8, 16 * sc + 8, 2, 'white');
    drawText(r, label, x + 12, y + 8, 'white', sc);
  }

  // 右: 的中！・レース・カモ・何人中何人だけ・倍率
  const RX = 488;
  drawText(r, d.en ? 'HIT!' : '的中！', RX, 140, 'yellow', 5);
  const kindName = d.kind === 'exacta' ? (d.en ? 'Exacta' : '2連単') : d.kind === 'wide' ? (d.en ? 'Wide' : 'ワイド') : '';
  const raceLine = kindName ? `${d.raceName}・${kindName}` : d.raceName;
  drawText(r, raceLine, RX, 236, 'cream', fit(raceLine, W - 56 - RX, 2));
  if (d.second) {
    // 組み合わせを大きく、その下に2羽の名前
    drawText(r, `${d.lane} ${d.kind === 'exacta' ? '→' : '-'} ${d.second.lane}`, RX, 266, 'white', 3);
    const names = `${d.name}${d.kind === 'exacta' ? ' → ' : '・'}${d.second.name}`;
    drawText(r, names, RX + 168, 282, 'cream', fit(names, W - 56 - RX - 168, 2));
  } else {
    const one = `${d.lane}${d.en ? ' ' : '番 '}${d.name}`;
    drawText(r, one, RX, 280, 'white', fit(one, W - 56 - RX, 3, 2));
  }
  // 何人中何人だけ（枠に収まる大きさで）と、当てた人の割合
  const rare = hitRareText(d);
  const boxW = W - 56 - RX;
  r.rect(RX, 352, boxW, 88, 'ink');
  const rs = fit(rare.main, boxW - 32, 4, 2);
  drawText(r, rare.main, RX + 16, 352 + Math.floor((88 - 16 * rs) / 2), 'yellow', rs);
  if (rare.sub) drawRight(r, rare.sub, W - 56, 446, 'cream', 2);
  drawText(r, d.en ? `${d.odds.toFixed(1)}x payout` : `倍率 ${d.odds.toFixed(1)}倍`, RX, 470, 'orange', 3);
  if (d.title) drawText(r, d.en ? `Achievement: ${d.title}` : `実績「${d.title}」`, RX, 524, 'cream', 2);
  drawRight(r, d.en ? 'Duck racing, no money' : 'お金を賭けないカモレース', W - 56, 556, 'cream', 2);
  return r;
}
