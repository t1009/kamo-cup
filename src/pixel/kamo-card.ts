/**
 * KAMO CUP の引退カード（1200×630）を画素の板に描く。シェア用の画像と、保存用の PNG に使う。
 * ネタばれ（隠れていた能力・性格）は載せない。載せるのは、名前・見た目・戦績・同じ卵の中の順位・読み当ての数だけ。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { duckGrid } from '../web/duck/look.ts';
import type { Stage } from '../core/duckrace.ts';

export const KAMO_CARD_W = 1200;
export const KAMO_CARD_H = 630;

export interface KamoCardData {
  name: string;
  look: number;
  /** 見た目の名前（「水玉・ちょびひげ」。ふつうなら空）。 */
  lookName: string;
  /** 「11月12日の卵」「11月12日のおかわり」。 */
  dayLabel: string;
  /** 見出し（「決勝 2着」「未勝利のまま引退」）。 */
  head: string;
  tone: 'win' | 'good' | 'bad';
  races: Array<{ stage: Stage; place: number }>;
  topPercent: number;
  trials: number;
  /** 順位の二つ名（「伝説のカモ」）。 */
  title: string;
  readHits: number;
  readOf: number;
  /** 決勝であなたのカモに賭けて外れた見物人の数（決勝に出ていなければ null）。 */
  losers: number | null;
  /** 英語で描く（カードの決まり文句。名前・見出し・日付・二つ名は、呼ぶ側が訳して渡す）。 */
  en?: boolean;
  /** 覚えていたわざの名前（呼ぶ側が訳して渡す）。 */
  waza?: string[];
  /** ヒントを出さずに育てた（「自力読み」の印）。 */
  nohint?: boolean;
}

const STAGE_SHORT: Record<Stage, string> = { maiden: '未', yosen: '予', junkessho: '準', kessho: '決', retired: '' };
const STAGE_SHORT_EN: Record<Stage, string> = { maiden: 'M', yosen: 'Q', junkessho: 'S', kessho: 'F', retired: '' };

/** 文字を右寄せで書く。 */
function drawRight(r: Raster, s: string, right: number, y: number, key: string, scale: number): void {
  drawText(r, s, right - textWidth(s) * scale, y, key, scale);
}

/** 引退カードを描く。 */
export function renderKamoCard(d: KamoCardData): Raster {
  const W = KAMO_CARD_W;
  const H = KAMO_CARD_H;
  const r = new Raster(W, H, 'night');
  // 外の枠（角を欠いた太い枠を2重に）
  r.frame(12, 12, W - 24, H - 24, 8, 'cream');
  r.frame(28, 28, W - 56, H - 56, 4, 'dusk');

  // 上の帯: ロゴと日付
  drawWordmark(r, 'KAMO CUP', 52, 46, { scale: 3, top: 'yellow', bottom: 'orange', outline: 'ink', outlineWidth: 3, shadow: 'red', shadowOffset: 3, highlight: 'white', bold: true });
  drawRight(r, d.dayLabel, W - 56, 56, 'cream', 2);
  drawRight(r, '#KAMOCUP', W - 56, 94, 'stone', 1);

  // 左: 舞台とカモ（16×16 を 18倍）
  const SX = 52;
  const SY = 132;
  const SW = 400;
  const SH = 432;
  r.rect(SX, SY, SW, SH, 'dusk');
  // 遠くの観客席（2段の点）
  for (let k = 0; k < (SW - 16) / 16; k++) {
    const x = SX + 8 + k * 16;
    r.rect(x, SY + 24 + (k % 2) * 6, 8, 8, ['rose', 'sky', 'cream', 'leaf'][k % 4]!);
    r.rect(x + 8, SY + 52 + (k % 2) * 6, 8, 8, ['yellow', 'rose', 'sky', 'cream'][k % 4]!);
  }
  // 地面
  r.rect(SX, SY + SH - 96, SW, 96, 'moss');
  r.rect(SX, SY + SH - 96, SW, 8, 'leaf');
  for (let k = 0; k < SW / 40; k++) r.rect(SX + 12 + k * 40, SY + SH - 64 + (k % 2) * 20, 8, 8, 'leaf');
  // 表彰台（木の台。上の縁の色で、優勝は金・勝ち上がりは赤・未勝利は木のまま）
  const PX = SX + 40;
  const PW = SW - 80;
  const PY = SY + SH - 136;
  r.rect(PX, PY, PW, 48, 'wood');
  r.rect(PX, PY, PW, 8, d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'red' : 'bark');
  r.rect(PX, PY + 40, PW, 8, 'bark');
  // カモ（足が台の上にのるように、絵のいちばん下の行を台の上の縁にそろえる）
  const S = 18;
  const grid = duckGrid(d.look, 0, d.tone === 'bad' ? 'sad' : 'joy');
  const feet = grid.reduce((last, row, yy) => (row.some((k) => k) ? yy : last), 15);
  const dx = SX + Math.round((SW - 16 * S) / 2);
  const dy = PY - (feet + 1) * S;
  grid.forEach((row, yy) => row.forEach((k, xx) => k && r.rect(dx + xx * S, dy + yy * S, S, S, k)));
  // 覚えていたわざ（舞台の下の草の上に）
  if (d.waza?.length) {
    // 2倍の大きさで、入るだけ1行に詰め、はみ出す分は次の行へ（読みやすさを優先）
    const sep = d.en ? ', ' : '・';
    const head = d.en ? 'Skills: ' : 'わざ ';
    const lines: string[] = [];
    let cur = head;
    for (const w of d.waza) {
      const next = cur === head ? cur + w : cur + sep + w;
      if (textWidth(next) * 2 > SW - 24 && cur !== head) {
        lines.push(cur);
        cur = '　' + w;
      } else cur = next;
    }
    lines.push(cur);
    const h = lines.length * 34 + 6;
    r.rect(SX, SY + SH - 8 - h, SW, h, 'ink');
    lines.forEach((l, k) => drawText(r, l, SX + 12, SY + SH - 8 - h + 4 + k * 34, 'yellow', 2));
  }
  // 勝ったときは紙ふぶき
  if (d.tone !== 'bad') {
    const cols = ['yellow', 'rose', 'sky', 'leaf', 'white'];
    for (let k = 0; k < 22; k++) {
      const x = SX + 12 + ((k * 97) % (SW - 24));
      const y = SY + 96 + ((k * 53) % 120);
      r.rect(x, y, 8, k % 3 ? 8 : 16, cols[k % cols.length]!);
    }
  }

  // 右: 名前・見出し・戦績・順位
  const RX = 488;
  const RW = W - 56 - RX;
  drawText(r, d.name, RX, 132, 'white', 4);
  drawText(r, d.en ? d.lookName || 'Plain duck' : d.lookName ? `${d.lookName}のカモ` : 'ふつうのカモ', RX, 206, 'stone', 2);
  // 見出しの札
  const badge = d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'orange' : 'stone';
  const hw = textWidth(d.head) * 3 + 40;
  r.rect(RX, 250, hw, 72, 'ink');
  r.rect(RX + 4, 246, hw - 8, 72, badge);
  drawText(r, d.head, RX + 20, 258, 'ink', 3);

  // 戦績（1レース1マス。1着は金、2着は銀色、ほかは灰）
  const BX = RX;
  const BY = 346;
  const recLabel = d.en ? 'Record' : '戦績';
  drawText(r, recLabel, BX, BY + 16, 'cream', 2);
  const boxX = BX + textWidth(recLabel) * 2 + 16;
  d.races.slice(0, 9).forEach((rc, k) => {
    const x = boxX + k * 64;
    const col = rc.place === 1 ? 'yellow' : rc.place === 2 ? 'cream' : 'stone';
    r.rect(x, BY, 56, 56, 'ink');
    r.rect(x + 4, BY + 4, 48, 48, col);
    drawText(r, String(rc.place), x + 16, BY + 12, 'ink', 2);
    drawText(r, (d.en ? STAGE_SHORT_EN : STAGE_SHORT)[rc.stage], x + 12, BY + 58, 'stone', 2);
  });

  // 同じ卵の中の順位（いちばん大きく）
  const top = d.en ? `Top ${d.topPercent}%` : `上位 ${d.topPercent}%`;
  drawText(r, d.en ? `Among ${d.trials.toLocaleString('en-US')} ducks of this egg` : `同じ卵の${d.trials.toLocaleString('en-US')}羽の中で`, RX, 438, 'cream', 2);
  drawText(r, top, RX, 472, 'yellow', 5);
  const tx = RX + textWidth(top) * 5 + 24;
  if (tx + textWidth(d.title) * 2 + 24 <= RX + RW) {
    r.rect(tx, 492, textWidth(d.title) * 2 + 24, 44, 'red');
    drawText(r, d.title, tx + 12, 498, 'white', 2);
  }

  // 下の行: 読み当て（2つ以上当てたときだけ。外したのを見せたくない人が多い）・応援して外れた見物人
  const foot = d.en
    ? [...(d.readHits >= 2 ? [`Guesses ${d.readHits}/${d.readOf}`] : []), ...(d.losers !== null && d.losers > 0 ? [`${d.losers} fans cried`] : [])].join('  ')
    : [...(d.readHits >= 2 ? [`読み当て ${d.readHits}/${d.readOf}`] : []), ...(d.losers !== null && d.losers > 0 ? [`応援した見物人${d.losers}人が泣いた`] : [])].join('　');
  drawText(r, foot, RX, 562, 'white', 2);
  // 自力読み（ヒントなし）の印: 見た目の名前の行の右はしに小さな札
  if (d.nohint) {
    const lab = d.en ? 'NO HINTS' : '自力読み';
    const bw = textWidth(lab) * 2 + 20;
    r.rect(W - 56 - bw, 200, bw, 36, 'yellow');
    drawText(r, lab, W - 56 - bw + 10, 204, 'ink', 2);
  }
  return r;
}

export const KAMO_TALL_W = 1080;
export const KAMO_TALL_H = 1920;

/** 文字を左右の真ん中に書く。 */
function drawCenter(r: Raster, s: string, cx: number, y: number, key: string, scale: number): void {
  drawText(r, s, cx - Math.round((textWidth(s) * scale) / 2), y, key, scale);
}

/**
 * 縦長の引退カード（1080×1920。インスタのストーリーや TikTok 用）。載せるものは横のカードと同じ（答えは載せない）。
 * 上から: ロゴと日付 → 舞台とカモ → わざ → 名前・見出し → 戦績 → 上位%と二つ名 → 読み当て・見物人 → 「今日の卵は全員おなじ」。
 */
export function renderKamoCardTall(d: KamoCardData): Raster {
  const W = KAMO_TALL_W;
  const H = KAMO_TALL_H;
  const CX = W / 2;
  const r = new Raster(W, H, 'night');
  r.frame(12, 12, W - 24, H - 24, 8, 'cream');
  r.frame(28, 28, W - 56, H - 56, 4, 'dusk');

  // ロゴと日付
  drawWordmark(r, 'KAMO CUP', 84, 72, { scale: 5, top: 'yellow', bottom: 'orange', outline: 'ink', outlineWidth: 4, shadow: 'red', shadowOffset: 4, highlight: 'white', bold: true });
  drawRight(r, d.dayLabel, W - 84, 96, 'cream', 3);

  // 舞台とカモ（16×16 を 24倍）
  const SX = 84;
  const SY = 220;
  const SW = W - 168;
  const SH = 600;
  r.rect(SX, SY, SW, SH, 'dusk');
  for (let k = 0; k < (SW - 36) / 24; k++) {
    const x = SX + 12 + k * 24;
    r.rect(x, SY + 32 + (k % 2) * 8, 12, 12, ['rose', 'sky', 'cream', 'leaf'][k % 4]!);
    r.rect(x + 12, SY + 72 + (k % 2) * 8, 12, 12, ['yellow', 'rose', 'sky', 'cream'][k % 4]!);
  }
  r.rect(SX, SY + SH - 150, SW, 150, 'moss');
  r.rect(SX, SY + SH - 150, SW, 12, 'leaf');
  for (let k = 0; k < (SW - 36) / 60; k++) r.rect(SX + 18 + k * 60, SY + SH - 110 + (k % 2) * 24, 12, 12, 'leaf');
  const PX = SX + 120;
  const PW = SW - 240;
  const PY = SY + SH - 200;
  r.rect(PX, PY, PW, 72, 'wood');
  r.rect(PX, PY, PW, 12, d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'red' : 'bark');
  r.rect(PX, PY + 60, PW, 12, 'bark');
  const S = 24;
  const grid = duckGrid(d.look, 0, d.tone === 'bad' ? 'sad' : 'joy');
  const feet = grid.reduce((last, row, yy) => (row.some((k) => k) ? yy : last), 15);
  const dx = SX + Math.round((SW - 16 * S) / 2);
  const dy = PY - (feet + 1) * S;
  grid.forEach((row, yy) => row.forEach((k, xx) => k && r.rect(dx + xx * S, dy + yy * S, S, S, k)));
  if (d.tone !== 'bad') {
    const cols = ['yellow', 'rose', 'sky', 'leaf', 'white'];
    for (let k = 0; k < 20; k++) {
      const x = SX + 18 + ((k * 97) % (SW - 36));
      const y = SY + 120 + ((k * 71) % 260);
      r.rect(x, y, 12, k % 3 ? 12 : 24, cols[k % cols.length]!);
    }
  }
  // わざ（舞台の下の草の上に。3倍で、はみ出す分は次の行へ）
  if (d.waza?.length) {
    const sep = d.en ? ', ' : '・';
    const head = d.en ? 'Skills: ' : 'わざ ';
    const lines: string[] = [];
    let cur = head;
    for (const w of d.waza) {
      const next = cur === head ? cur + w : cur + sep + w;
      if (textWidth(next) * 3 > SW - 36 && cur !== head) {
        lines.push(cur);
        cur = '　' + w;
      } else cur = next;
    }
    lines.push(cur);
    const h = lines.length * 52 + 10;
    r.rect(SX, SY + SH - 12 - h, SW, h, 'ink');
    lines.forEach((l, k) => drawText(r, l, SX + 18, SY + SH - 12 - h + 6 + k * 52, 'yellow', 3));
  }

  // 名前・見た目・見出し
  let y = SY + SH + 40;
  drawCenter(r, d.name, CX, y, 'white', 6);
  y += 110;
  drawCenter(r, d.en ? d.lookName || 'Plain duck' : d.lookName ? `${d.lookName}のカモ` : 'ふつうのカモ', CX, y, 'stone', 3);
  if (d.nohint) {
    y += 64;
    const lab = d.en ? 'NO HINTS' : '自力読み';
    const bw = textWidth(lab) * 3 + 32;
    r.rect(CX - bw / 2, y, bw, 56, 'yellow');
    drawCenter(r, lab, CX, y + 4, 'ink', 3);
  }
  y += 72;
  const badge = d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'orange' : 'stone';
  const hw = textWidth(d.head) * 4 + 56;
  r.rect(CX - hw / 2, y + 6, hw, 96, 'ink');
  r.rect(CX - hw / 2 + 6, y, hw - 12, 96, badge);
  drawCenter(r, d.head, CX, y + 16, 'ink', 4);

  // 戦績（1レース1マス）
  y += 136;
  const n = Math.min(d.races.length, 9);
  const box = 84;
  const gap = 12;
  const bx = CX - Math.round((n * box + (n - 1) * gap) / 2);
  d.races.slice(0, 9).forEach((rc, k) => {
    const x = bx + k * (box + gap);
    const col = rc.place === 1 ? 'yellow' : rc.place === 2 ? 'cream' : 'stone';
    r.rect(x, y, box, box, 'ink');
    r.rect(x + 6, y + 6, box - 12, box - 12, col);
    drawCenter(r, String(rc.place), x + box / 2, y + 18, 'ink', 3);
    drawCenter(r, (d.en ? STAGE_SHORT_EN : STAGE_SHORT)[rc.stage], x + box / 2, y + box + 6, 'stone', 2);
  });

  // 上位%と二つ名（いちばん大きく）
  y += box + 56;
  drawCenter(r, d.en ? `Among ${d.trials.toLocaleString('en-US')} ducks of this egg` : `同じ卵の${d.trials.toLocaleString('en-US')}羽の中で`, CX, y, 'cream', 3);
  y += 60;
  drawCenter(r, d.en ? `Top ${d.topPercent}%` : `上位 ${d.topPercent}%`, CX, y, 'yellow', 9);
  y += 160;
  const tw = textWidth(d.title) * 3 + 40;
  r.rect(CX - tw / 2, y, tw, 64, 'red');
  drawCenter(r, d.title, CX, y + 8, 'white', 3);

  // 読み当て・見物人（横のカードと同じ決まり）
  const foot = d.en
    ? [...(d.readHits >= 2 ? [`Guesses ${d.readHits}/${d.readOf}`] : []), ...(d.losers !== null && d.losers > 0 ? [`${d.losers} fans cried`] : [])].join('  ')
    : [...(d.readHits >= 2 ? [`読み当て ${d.readHits}/${d.readOf}`] : []), ...(d.losers !== null && d.losers > 0 ? [`応援した見物人${d.losers}人が泣いた`] : [])].join('　');
  if (foot) drawCenter(r, foot, CX, y + 84, 'white', 3);

  // いちばん下: 誘いのひとこと
  r.rect(28 + 4, H - 28 - 4 - 104, W - 64, 104, 'ink');
  drawCenter(r, d.en ? 'Same egg for everyone today  #KAMOCUP' : '今日の卵は、全員おなじ　#KAMOCUP', CX, H - 28 - 4 - 104 + 32, 'cream', 3);
  return r;
}
