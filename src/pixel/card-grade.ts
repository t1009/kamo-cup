/**
 * 引退カードの、勝ちの大きさの見せ方（D459 の6周目。辛口レビューの「7枚並べると同じカードの色ちがい」）。
 * 縮んだ絵でも分かるように、舞台の空・台・成績の札の色を、G1 の優勝（金と光の筋）・重賞の勝ち（銀と青空）・1勝（銅）・勝ちなし（木のまま）で変える。
 * カードの枠の色は変えない（pt で買う枠の意味がなくなる。D170）。買った舞台の背景があれば、空はそちら。
 */
import type { Stage } from '../core/duckrace.ts';
import type { Raster } from './raster.ts';
import { drawCenter, drawShadowed, fitScale } from './text-lay.ts';
import { textWidth } from './text.ts';

/** 勝ちの大きさ: G1 か最後の大舞台の優勝・重賞の勝ち・1勝はした・勝ちなし。 */
export type CardGrade = 'top' | 'graded' | 'won' | 'none';

/** 成績から、勝ちの大きさを決める（最後の大舞台の記録の格は G1）。 */
export function gradeOf(races: readonly { stage: Stage; place: number }[]): CardGrade {
  const won = new Set(races.filter((race) => race.place === 1).map((race) => race.stage));
  if (won.has('kessho')) return 'top';
  if (won.has('g2') || won.has('junkessho')) return 'graded';
  return won.size > 0 ? 'won' : 'none';
}

/** 四角（左上と大きさ）。 */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** 大きさごとの色: 空（上・下）と、観客席の点・台（正面・上の縁・下の縁）・成績の札。 */
interface GradeLook {
  sky: string;
  low: string;
  dots: readonly string[];
  stand: string;
  edge: string;
  foot: string;
  plaque: string;
}
/** ふつうの観客席の点の色。 */
const PARTY = ['rose', 'sky', 'cream', 'leaf'] as const;
/** 勝ちの大きさごとの色。 */
export const GRADE_LOOK: Record<CardGrade, GradeLook> = {
  top: { sky: 'red', low: 'orange', dots: ['yellow', 'white', 'orange', 'yellow'], stand: 'yellow', edge: 'cream', foot: 'bark', plaque: 'yellow' },
  graded: { sky: 'sea', low: 'sky', dots: ['white', 'cream', 'yellow', 'white'], stand: 'stone', edge: 'white', foot: 'dusk', plaque: 'cream' },
  won: { sky: 'dusk', low: 'dusk', dots: PARTY, stand: 'wood', edge: 'orange', foot: 'bark', plaque: 'orange' },
  none: { sky: 'night', low: 'dusk', dots: ['stone', 'dusk', 'stone', 'dusk'], stand: 'wood', edge: 'bark', foot: 'bark', plaque: 'stone' },
};

/** 光の筋の数（空を、中心から同じ角度に分ける）と、1つの点の大きさ。 */
const RAYS = 24;
const RAY_DOT = 8;

/** 空を塗る: G1 の優勝は、カモのうしろから広がる光の筋。ほかは、上と下の2色。 */
export function drawGradeSky(r: Raster, grade: CardGrade, box: Box): void {
  const { sky, low } = GRADE_LOOK[grade];
  r.rect(box.x, box.y, box.width, box.height, sky);
  if (grade !== 'top') {
    const half = Math.round(box.height / 2 / RAY_DOT) * RAY_DOT;
    r.rect(box.x, box.y + half, box.width, box.height - half, low);
    return;
  }
  const cx = box.width / 2;
  const cy = box.height * 0.6;
  for (let y = 0; y < box.height; y += RAY_DOT)
    for (let x = 0; x < box.width; x += RAY_DOT) {
      const turn = (Math.atan2(y + RAY_DOT / 2 - cy, x + RAY_DOT / 2 - cx) / (2 * Math.PI) + 1) * RAYS;
      if (Math.floor(turn) % 2 === 0) r.rect(box.x + x, box.y + y, Math.min(RAY_DOT, box.width - x), Math.min(RAY_DOT, box.height - y), low);
    }
}

/** 表彰台（lip は上と下の縁の太さ）。 */
export function drawStand(r: Raster, grade: CardGrade, box: Box, lip: number): void {
  const { stand, edge, foot } = GRADE_LOOK[grade];
  r.rect(box.x, box.y, box.width, box.height, stand);
  r.rect(box.x, box.y, box.width, lip, edge);
  r.rect(box.x, box.y + box.height - lip, box.width, lip, foot);
}

/** 肩書きのかけら（字と倍率）。 */
interface TitlePart {
  text: string;
  scale: number;
}
/** かけらのあいだ（画素）。 */
const TITLE_GAP = 16;

/**
 * 肩書きの大きさ（D459）。前は字の数だけで決めていて、G1 を勝ったカモがいちばん小さく、0勝のカモがいちばん大きかった。
 * 重賞を勝っていれば4倍まで、ほかは3倍まで。入らなければ、前の言葉（見た目や性格）だけを2倍にして、うしろの言葉を3倍で残す。
 */
export function titleLay(title: string, width: number, grade: CardGrade): TitlePart[] {
  const scales = grade === 'top' || grade === 'graded' ? [4, 3] : [3];
  const whole = scales.find((scale) => textWidth(title) * scale <= width);
  if (whole !== undefined) return [{ text: title, scale: whole }];
  const at = title.indexOf(' ');
  const parts = [
    { text: title.slice(0, Math.max(at, 0)), scale: 2 },
    { text: title.slice(at + 1), scale: 3 },
  ];
  const fits = at > 0 && parts.reduce((sum, part) => sum + textWidth(part.text) * part.scale, TITLE_GAP) <= width;
  return fits ? parts : [{ text: title, scale: 2 }];
}

/** 肩書きを、下をそろえて書く（y は4倍の字の上のはし）。 */
export function drawTitle(r: Raster, title: string, { x, y, width }: Omit<Box, 'height'>, grade: CardGrade): void {
  let at = x;
  for (const { text, scale } of titleLay(title, width, grade)) {
    drawShadowed(r, text, at, y + (4 - scale) * (scale === 2 ? 12 : 8), ['yellow', 'bark'], scale);
    at += textWidth(text) * scale + TITLE_GAP;
  }
}

/** 縦のカードの肩書きの、上の行（前の言葉）と下の行（うしろの言葉）の倍率と、下の行までの高さ。 */
const TALL_TITLE = { front: [4, 3], back: [6, 5, 4, 3], step: 76 } as const;

/** 縦のカードの肩書き（x は真ん中、y は上のはし）。2行に分け、どのカモも、うしろの言葉を大きく書く。分けられない肩書き（英語など）は「肩書き」と1行。 */
export function drawTallTitle(r: Raster, { title, en = false }: { title: string; en?: boolean }, { x, y, width }: Omit<Box, 'height'>): void {
  const at = en ? -1 : title.indexOf(' ');
  const [front, back] = at > 0 ? [title.slice(0, at), title.slice(at + 1)] : [en ? 'Title' : '肩書き', title];
  drawCenter(r, front, x, y + 12, 'cream', fitScale(front, width, TALL_TITLE.front));
  const scale = fitScale(back, width, TALL_TITLE.back);
  drawShadowed(r, back, x - Math.round((textWidth(back) * scale) / 2), y + 12 + TALL_TITLE.step, ['yellow', 'bark'], scale);
}
