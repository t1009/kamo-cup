/**
 * シェアカード（1200×630）を画素の板に描く（第2回デザイン案A「深夜の実況席」）。
 * サーバーは OGP 用（お題×結果の種類ごと、個人の情報なし）、ブラウザは保存用（二つ名などを足す）に使う。
 * 「予想カード」（invite）は締切前のお題への招待で、見た人がそのお題で遊べる（D046）。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth, wrapText } from './text.ts';
import { buildScene, type SceneSpec } from './scenes.ts';
import type { Sprite } from './svg.ts';

export const CARD_W = 1200;
export const CARD_H = 630;

export type CardKind = 'hitori' | 'masaka' | 'atari' | 'hazure' | 'zenmetsu' | 'invite';

export interface CardData {
  odaiNo: number;
  /** ひな形の分類（第一声・回数…）。 */
  category: string;
  title: string;
  kind: CardKind;
  humanCount: number;
  hitCount: number;
  scene: SceneSpec;
  /** 場面の枠に書く答え（伏せ札なら無視して「？」）。 */
  answerText?: string | null;
  /** 予想カードの締切の文（「締切 11/12 18:00」）。 */
  closeText?: string | null;
  author?: string | null;
  /** 個人のカードだけに足す行（二つ名、上位%、連続的中、「私は〇〇に賭けた」）。 */
  extra?: string[];
  url: string;
}

export const BADGE: Record<CardKind, string> = {
  hitori: 'ひとり当て',
  masaka: 'まさか当て',
  atari: '的中',
  hazure: 'はずれ',
  zenmetsu: '全員はずれ',
  invite: 'あなたなら？',
};

/** カードの見出しの2行（小さい説明と、大きい数字）。 */
export function cardLines(d: Pick<CardData, 'kind' | 'humanCount' | 'hitCount' | 'closeText'>): [string, string] {
  switch (d.kind) {
    case 'hitori':
      return [`${d.humanCount}人の中で`, 'ただひとり当てた'];
    case 'masaka':
      return ['いちばん人気のない答えを当てた', `${d.humanCount}人中 ${d.hitCount}人`];
    case 'atari':
    case 'hazure':
      return ['当てたのは', `${d.humanCount}人中 ${d.hitCount}人`];
    case 'zenmetsu':
      return [`${d.humanCount}人が挑んで`, '全員そろってはずれ'];
    case 'invite':
      return [d.closeText ?? '締切まで受付中', '登録なしで1題に1回'];
  }
}

/** 場面の枠に、答えか「？」を、枠に収まる最大の整数倍で書く。 */
function drawAnswer(r: Raster, text: string, box: { x: number; y: number; w: number; h: number; ink: string }, ox: number, oy: number, scale: number): void {
  const bw = box.w * scale;
  const bh = box.h * scale;
  const tw = Math.max(8, textWidth(text));
  const s = Math.max(1, Math.min(6, Math.floor((bw - 8) / tw), Math.floor((bh - 8) / 16)));
  const w = textWidth(text) * s;
  drawText(r, text, ox + box.x * scale + Math.floor((bw - w) / 2), oy + box.y * scale + Math.floor((bh - 16 * s) / 2), box.ink, s);
}

/** シェアカードを描く。 */
export function renderCard(d: CardData, sprites: Record<string, Sprite>): Raster {
  const r = new Raster(CARD_W, CARD_H, 'night');
  // 外枠（放送ブースの壁）
  r.rect(28, 28, CARD_W - 56, CARD_H - 56, 'dusk');
  r.frame(28, 28, CARD_W - 56, CARD_H - 56, 8, 'ink');
  const lamp = sprites.onair;
  if (lamp) r.sprite(lamp, CARD_W - 70 - 29 * 4, 48, 4);

  // 場面と答え
  const sc = buildScene(d.scene, sprites);
  const sx = 70;
  const sy = 140;
  r.frame(sx - 6, sy - 6, sc.w * 10 + 12, sc.h * 10 + 12, 6, 'ink');
  r.scene(sc.layers, sx, sy, 10);
  const fused = d.scene.fuse || d.kind === 'invite';
  drawAnswer(r, fused ? '？' : d.answerText ?? '', sc.textBox, sx, sy, 10);

  // 右の文字
  const tx = 600;
  const maxW = CARD_W - tx - 64;
  drawText(r, `まさか中継 #${d.odaiNo} ${d.category}`, tx, 120, 'yellow', 2);
  let y = 166;
  for (const line of wrapText(d.title, maxW, 2).slice(0, 3)) {
    drawText(r, line, tx, y, 'white', 2);
    y += 38;
  }
  if (d.author && d.author !== '運営') {
    drawText(r, `出題 ${d.author}さん`, tx, y + 2, 'cream', 2);
    y += 38;
  }

  // 結果の札
  const badge = BADGE[d.kind];
  const bw = textWidth(badge) * 4 + 48;
  const by = Math.max(y + 14, 270);
  const gray = d.kind === 'hazure' || d.kind === 'zenmetsu';
  r.frame(tx, by, bw, 92, 6, 'ink');
  r.rect(tx + 6, by + 6, bw - 12, 80, gray ? 'stone' : d.kind === 'invite' ? 'white' : 'yellow');
  r.rect(tx + 6, by + 80, bw - 12, 6, gray ? 'dusk' : d.kind === 'invite' ? 'stone' : 'orange');
  drawText(r, badge, tx + 24, by + 12, d.kind === 'invite' ? 'ink' : 'red', 4);

  const [small, big] = cardLines(d);
  let ly = by + 112;
  drawText(r, small, tx, ly, 'white', 2);
  ly += 40;
  drawText(r, big, tx, ly, 'yellow', 3);
  ly += 60;
  const extraLines = (d.extra ?? []).flatMap((e) => wrapText(e, maxW, 2)).slice(0, 2);
  for (const e of extraLines) {
    drawText(r, e, tx, ly, 'cream', 2);
    ly += 36;
  }

  // 足もと（場面の下）: 解説の2人と URL
  const kuma = sprites.kuma;
  const kitsune = sprites.kitsune;
  if (kuma) r.sprite(kuma, sx - 2, CARD_H - 132, 3);
  if (kitsune) r.sprite(kitsune, sx + 52, CARD_H - 132, 3);
  drawText(r, d.url, sx + 112, CARD_H - 108, 'stone', 2);
  return r;
}
