/**
 * 毎日の予告カード（1200×630。P2・D180）。公式アカウントの毎朝の投稿に貼る絵。
 * 朝の空の舞台に今日の卵（tamago を20倍）と、今週のイベント・今日のコースの状態・今夜21時の KAMO CUP・昨夜の「当てたのは〇人」。
 * ほかのカード（引退・的中・挑戦状・サイト）と同じ枠・ロゴ・文字・パレットでそろえる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { SPRITES } from '../generated/art.ts';
import { GOING_LABEL } from '../core/duckrace.ts';
import { mdLabel, type DailyPostData } from '../core/dailypost.ts';

export const DAILY_CARD_W = 1200;
export const DAILY_CARD_H = 630;

/** 幅に収まるいちばん大きい倍率。 */
function fit(s: string, maxW: number, maxScale: number, minScale = 1): number {
  for (let k = maxScale; k > minScale; k--) if (textWidth(s) * k <= maxW) return k;
  return minScale;
}

/** 文字を右寄せで書く。 */
function drawRight(r: Raster, s: string, right: number, y: number, key: string, scale: number): void {
  drawText(r, s, right - textWidth(s) * scale, y, key, scale);
}

/** 毎日の予告カードを描く（URL は描かない。投稿の文に入る）。 */
export function renderDailyCard(d: Omit<DailyPostData, 'url'>): Raster {
  const W = DAILY_CARD_W;
  const H = DAILY_CARD_H;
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
  drawRight(r, `${mdLabel(d.date)}の卵`, W - 56, 50, 'cream', 3);

  // 左: 朝の空の舞台と、わらの巣にのった今日の卵（12×13 を 20倍）
  const SX = 52;
  const SY = 132;
  const SW = 400;
  const SH = 432;
  r.rect(SX, SY, SW, SH, 'sky');
  // 朝日（四角を重ねた丸。左上）と雲
  r.rect(SX + 24, SY + 24, 48, 48, 'yellow');
  r.rect(SX + 16, SY + 36, 64, 24, 'yellow');
  r.rect(SX + 36, SY + 16, 24, 64, 'yellow');
  r.rect(SX + SW - 136, SY + 40, 96, 16, 'white');
  r.rect(SX + SW - 120, SY + 28, 56, 12, 'white');
  r.rect(SX, SY + SH - 96, SW, 96, 'moss');
  r.rect(SX, SY + SH - 96, SW, 8, 'leaf');
  const egg = SPRITES.tamago;
  const S = 20;
  const ex = SX + Math.round((SW - 12 * S) / 2);
  const ey = SY + SH - 96 - 13 * S + 24;
  // 巣（卵の下の、わらの段）
  r.rect(ex - 28, SY + SH - 96 - 8, 12 * S + 56, 40, 'wood');
  r.rect(ex - 28, SY + SH - 96 + 24, 12 * S + 56, 8, 'bark');
  for (let k = 0; k < 9; k++) r.rect(ex - 20 + k * 32, SY + SH - 96 - 16 + (k % 2) * 6, 16, 8, 'wood');
  if (egg) r.sprite(egg, ex, ey, S);
  // きらきら（卵のまわりに少し）
  const kira = SPRITES.kira;
  if (kira) {
    r.sprite(kira, ex - 56, ey + 24, 4);
    r.sprite(kira, ex + 12 * S + 8, ey + 80, 4);
  }

  // 右: 今日の卵・今週のイベント・コース・今夜・昨夜
  const RX = 488;
  const RW = W - 56 - RX;
  drawText(r, '今日の卵が届きました', RX, 136, 'yellow', fit('今日の卵が届きました', RW, 4, 3));
  // 今週のイベントの札
  const ev = `今週は「${d.event.name}」`;
  drawText(r, ev, RX, 216, 'white', fit(ev, RW, 3, 2));
  // 説明は最初の一文だけ（2倍の字で1行に収める）
  const note = d.event.note.split('。')[0]!;
  drawText(r, note, RX, 268, 'cream', fit(note, RW, 2));
  // コースの状態
  const going = `コース ${GOING_LABEL[d.going]}`;
  r.rect(RX, 316, textWidth(going) * 2 + 24, 44, d.going === 'ryo' ? 'leaf' : d.going === 'yayaomo' ? 'orange' : 'red');
  drawText(r, going, RX + 12, 322, d.going === 'ryo' ? 'ink' : 'white', 2);
  // 今夜
  r.rect(RX, 380, RW, 88, 'ink');
  const tonight = '今夜21時 KAMO CUP';
  const ts = fit(tonight, RW - 32, 4, 2);
  drawText(r, tonight, RX + 16, 380 + Math.floor((88 - 16 * ts) / 2), 'yellow', ts);
  // 昨夜の「当てたのは〇人」
  const race = d.yesterday?.race;
  if (race && race.bets > 0) {
    // カードでは短く（投稿の文のほうは「予想した〇人のうち…」と長く書く）
    const line =
      race.hits === 0
        ? `昨夜は ${race.bets}人が予想、的中なし`
        : race.hits >= race.bets
          ? `昨夜は ${race.bets}人みんな的中`
          : `昨夜は ${race.bets}人中 ${race.hits}人が的中`;
    drawText(r, line, RX, 488, 'cream', fit(line, RW, 3, 2));
  }
  drawRight(r, 'お金を賭けないカモレース', W - 56, 556, 'cream', 2);
  return r;
}
