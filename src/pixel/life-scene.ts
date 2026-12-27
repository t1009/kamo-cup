/** 「競走ガモに生まれたら」（D430）の映像の、どの場面でも使う部品: カモ・池の景色・上の題の帯・下の語りの帯・着順のマス。 */
import type { RaceRecord } from '../core/duckrace.ts';
import { duckGrid, type Frame } from '../web/duck/look.ts';
import type { Raster } from './raster.ts';
import { drawCenter, fitScale } from './text-lay.ts';
import { drawText, textWidth } from './text.ts';

/** 映像の幅と、縦のいちばん長い・短い大きさ（ドット）。縦は、スマホの画面に語りの帯まで入るように変える。 */
export const FILM_W = 360;
export const FILM_H_MAX = 640;
export const FILM_H_MIN = 520;

/** 縦を短くした分（ドット。0 か、マイナスの数）。地面から下は、この分だけ上に寄せる。 */
export const shiftOf = (r: Raster): number => r.h - FILM_H_MAX;
/** 語りの帯の上のはし。 */
export const tellTop = (r: Raster): number => r.h - 124;

/** 左右の真ん中に、幅に入るいちばん大きい字で書く。 */
export function headline(r: Raster, text: string, y: number, key: string, scales: readonly number[], width = r.w - 16): void {
  drawCenter(r, text, r.w / 2, y, key, fitScale(text, width, scales));
}

/** カモを1羽描く（scale は、絵の1ドットの大きさ）。 */
export function drawBird(r: Raster, bird: { look: number; frame: Frame; lane?: number }, x: number, y: number, scale: number): void {
  const [left, top] = [Math.round(x), Math.round(y)];
  for (const [row, line] of duckGrid(bird.look, bird.lane ?? 0, bird.frame).entries())
    for (const [column, key] of line.entries()) if (key) r.rect(left + column * scale, top + row * scale, scale, scale, key);
}

/** 景色の色（空・丘・水・波・草・草の点）。 */
const MOODS = {
  day: { sky: 'sky', hill: 'moss', water: 'sea', wave: 'sky', grass: 'leaf', tuft: 'moss' },
  dusk: { sky: 'rose', hill: 'dusk', water: 'sea', wave: 'orange', grass: 'moss', tuft: 'leaf' },
  night: { sky: 'night', hill: 'ink', water: 'sea', wave: 'dusk', grass: 'moss', tuft: 'ink' },
  snow: { sky: 'stone', hill: 'dusk', water: 'sea', wave: 'white', grass: 'white', tuft: 'stone' },
} as const;
export type Mood = keyof typeof MOODS;

/** 0 以上 width 未満にそろえる（横に流れる物が、反対のはしから出てくるように）。 */
const wrapAt = (x: number, width: number): number => ((x % width) + width) % width;

/** 空にあるもの（昼は雲・夕方は日・夜は星）。 */
function drawSky(r: Raster, mood: Mood, scroll: number, drop: number): void {
  if (mood === 'dusk') r.rect(232, 200 + drop, 56, 56, 'yellow');
  if (mood === 'night') for (let k = 0; k < 26; k++) r.rect((k * 83) % r.w, (k * 47) % 220, 4, 4, k % 3 ? 'stone' : 'white');
  if (mood !== 'day') return;
  for (const [cloudX, y] of [
    [40, 70],
    [200, 120],
    [330, 50],
  ] as const) {
    const x = Math.round(wrapAt(cloudX - scroll * 0.2, 460)) - 60;
    r.rect(x, y, 60, 12, 'white');
    r.rect(x + 12, y - 12, 32, 12, 'white');
  }
}

/** 池のある景色（空・丘・水・草）。scroll は、横に流れた量。 */
export function drawPond(r: Raster, scroll: number, mood: Mood): void {
  const { sky, hill, water, wave, grass, tuft } = MOODS[mood];
  const drop = shiftOf(r);
  const shore = 320 + drop;
  r.rect(0, 0, r.w, r.h, sky);
  drawSky(r, mood, scroll, drop);
  for (let x = 0; x < r.w; x += 4) {
    const at = x + scroll * 0.4;
    const top = shore - 52 - Math.round((Math.sin(at / 46) * 14 + Math.sin(at / 19) * 6) / 4) * 4;
    r.rect(x, top, 4, shore - top, hill);
  }
  r.rect(0, shore, r.w, 80, water);
  for (let k = 0; k < 14; k++) r.rect(Math.round(wrapAt(k * 61 - scroll * 0.7, 400)) - 20, shore + 10 + ((k * 23) % 64), 20, 4, wave);
  r.rect(0, shore + 80, r.w, 240, grass);
  for (let k = 0; k < 26; k++) r.rect(Math.round(wrapAt(k * 47 - scroll, 392)) - 16, shore + 92 + ((k * 37) % 120), 8, 4, tuft);
}

/** 語りの字の倍率と、1行に入る幅（ドット）。 */
const TELL_SCALE = 2;
const TELL_WIDTH = FILM_W - 8;

/** 1行に入らない文を、読点・空白のうしろ（なければ入るところ）で折る。 */
export function foldLine(text: string): string[] {
  if (textWidth(text) * TELL_SCALE <= TELL_WIDTH) return [text];
  const letters = Array.from(text, (letter) => letter);
  let [fits, soft] = [1, 0];
  while (fits < letters.length && textWidth(letters.slice(0, fits + 1).join('')) * TELL_SCALE <= TELL_WIDTH) {
    fits++;
    if ('、。 　'.includes(letters[fits - 1]!)) soft = fits;
  }
  const cut = soft || fits;
  return [letters.slice(0, cut).join('').trim(), ...foldLine(letters.slice(cut).join('').trim())];
}

/** 下の語りの帯（3行まで）。 */
export function drawTell(r: Raster, texts: readonly string[], key = 'cream'): void {
  const lines = texts.flatMap((x) => foldLine(x));
  const top = tellTop(r);
  r.rect(0, top, r.w, r.h - top, 'ink');
  r.rect(0, top, r.w, 4, 'yellow');
  for (const [k, line] of lines.entries()) drawCenter(r, line, r.w / 2, top + 46 + Math.round((k - (lines.length - 1) / 2) * 38), key, TELL_SCALE);
}

/** 上の題の帯。 */
export function drawBand(r: Raster, text: string): void {
  r.rect(0, 0, r.w, 36, 'ink');
  drawCenter(r, text, r.w / 2, 10, 'cream', 1);
}

/** 着順の色（字だけのとき）。 */
export function placeInk(place: number): string {
  if (place === 1) return 'yellow';
  return place <= 3 ? 'orange' : 'white';
}

/** 着順のマスの、地と字の色。 */
function cellTones(place: number): readonly [ground: string, ink: string] {
  if (place === 1) return ['yellow', 'ink'];
  return place <= 3 ? ['cream', 'ink'] : ['dusk', 'white'];
}

/** 着順のマスの並べ方。 */
export interface CellBox {
  x: number;
  y: number;
  width: number;
  height: number;
  /** 1行に並べる数。 */
  perRow: number;
  /** 着順を伏せるレース（0 から。見せ場は、先に見せない）。 */
  hidden?: number;
}

/** 着順のマスを並べる。 */
export function drawCells(r: Raster, races: readonly RaceRecord[], box: CellBox): void {
  for (const [k, race] of races.entries()) {
    const x = box.x + (k % box.perRow) * (box.width + 4);
    const y = box.y + Math.floor(k / box.perRow) * (box.height + 4);
    const secret = k === box.hidden;
    const [ground, ink] = secret ? (['rose', 'ink'] as const) : cellTones(race.place);
    r.rect(x, y, box.width, box.height, ground);
    const text = secret ? '?' : String(race.place);
    drawText(r, text, x + Math.round((box.width - textWidth(text) * 2) / 2), y + Math.round((box.height - 32) / 2), ink, 2);
  }
}
