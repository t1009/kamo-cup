/**
 * シェアカード（1200×630）を画素の板に描く（デザイン案A「夜の寄席」）。
 * サーバーは OGP 用（お題×結果の種類ごと、個人の情報なし）、ブラウザは保存用（二つ名などを足す）に使う。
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
  /** 「パン屋のモチ子は、何を焦がした？」 */
  title: string;
  kind: CardKind;
  humanCount: number;
  hitCount: number;
  scene: SceneSpec;
  /** 日曜特番などの「出題 〇〇さん」。 */
  author?: string | null;
  /** 個人のカードだけに足す行（二つ名、上位%、連続的中）。 */
  extra?: string[];
  /** 答えを文字で出す（日曜特番で場面に答えの絵がないとき）。 */
  answerText?: string | null;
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
export function cardLines(d: Pick<CardData, 'kind' | 'humanCount' | 'hitCount'>): [string, string] {
  switch (d.kind) {
    case 'hitori':
      return [`${d.humanCount}人の中で`, 'ただひとり当てた'];
    case 'masaka':
      return ['いちばん人気のない答えを当てた', `${d.humanCount}人中 ${d.hitCount}人`];
    case 'atari':
      return ['当てたのは', `${d.humanCount}人中 ${d.hitCount}人`];
    case 'hazure':
      return ['当てたのは', `${d.humanCount}人中 ${d.hitCount}人`];
    case 'zenmetsu':
      return [`${d.humanCount}人が挑んで`, '全員そろってはずれ'];
    case 'invite':
      return ['毎晩21時に結果発表', '登録なしで1日1回'];
  }
}

/** シェアカードを描く。 */
export function renderCard(d: CardData, sprites: Record<string, Sprite>): Raster {
  const r = new Raster(CARD_W, CARD_H, 'night');
  // 星空
  const star = sprites.hoshi;
  if (star) for (let y = 0; y < CARD_H; y += 80) for (let x = 0; x < CARD_W; x += 80) r.sprite(star, x, y, 5);
  // 外枠
  r.frame(28, 28, CARD_W - 56, CARD_H - 56, 8, 'ink');
  r.rect(36, 36, CARD_W - 72, 8, 'dusk');
  r.rect(36, CARD_H - 44, CARD_W - 72, 8, 'dusk');
  r.rect(36, 44, 8, CARD_H - 88, 'dusk');
  r.rect(CARD_W - 44, 44, 8, CARD_H - 88, 'dusk');

  // 場面
  const sc = buildScene(d.scene, sprites);
  const sx = 76;
  const sy = 150;
  r.frame(sx - 6, sy - 6, sc.w * 10 + 12, sc.h * 10 + 12, 6, 'ink');
  r.scene(sc.layers, sx, sy, 10);

  // 右の文字
  const tx = 610;
  const maxW = CARD_W - tx - 70;
  drawText(r, `まさか村 あしたの一番勝負 #${d.odaiNo}`, tx, 96, 'yellow', 2);
  let y = 146;
  for (const line of wrapText(d.title, maxW, 2).slice(0, 2)) {
    drawText(r, line, tx, y, 'white', 2);
    y += 40;
  }
  if (d.author) {
    drawText(r, `出題 ${d.author}さん`, tx, y + 2, 'cream', 2);
    y += 40;
  }

  // 結果の札
  const badge = BADGE[d.kind];
  const bw = textWidth(badge) * 4 + 48;
  const by = Math.max(y + 16, 250);
  const badgeBg = d.kind === 'hazure' || d.kind === 'zenmetsu' ? 'stone' : 'yellow';
  r.frame(tx, by, bw, 92, 6, 'ink');
  r.rect(tx + 6, by + 6, bw - 12, 80, badgeBg);
  r.rect(tx + 6, by + 80, bw - 12, 6, badgeBg === 'yellow' ? 'orange' : 'dusk');
  drawText(r, badge, tx + 24, by + 12, d.kind === 'invite' ? 'ink' : 'red', 4);

  const [small, big] = cardLines(d);
  let ly = by + 112;
  if (d.answerText) {
    drawText(r, `答え：${d.answerText}`, tx, ly, 'cream', 2);
    ly += 40;
  }
  drawText(r, small, tx, ly, 'white', 2);
  ly += 40;
  drawText(r, big, tx, ly, 'yellow', 3);
  ly += 60;
  // 二つ名などの行は、右の端からはみ出さないよう折り返す（全部で2行まで）
  const extraLines = (d.extra ?? []).flatMap((e) => wrapText(e, maxW, 2)).slice(0, 2);
  for (const e of extraLines) {
    drawText(r, e, tx, ly, 'cream', 2);
    ly += 38;
  }

  // 足もと（場面の下）
  const frog = sprites.masakaeru;
  if (frog) r.sprite(frog, sx - 4, CARD_H - 128, 3);
  drawText(r, d.url, sx + 56, CARD_H - 108, 'stone', 2);
  return r;
}
