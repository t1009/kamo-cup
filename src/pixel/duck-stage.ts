/**
 * 出走前・作戦・結果の画面の上に出す、自分のカモがいる場所の絵（D440）。
 * 牧場で待つ（焚き火の大きさがやる気）→ きたえる → 食べる → 相手の並びを見る → 結果（空は、負け方で変わる）。
 * 字は入れない（字の絵のデータは大きく、最初の画面が遅くなる）。字は、画面の側（src/web/duck/scene-view.ts）で重ねる。
 */
import type { Food } from '../core/duckfood.ts';
import { SPRITES } from '../generated/art.ts';
import type { Frame } from '../web/duck/look.ts';
import { drawBird } from './bird.ts';
import type { Raster } from './raster.ts';
import { CONFETTI, drawClouds, drawConfetti, drawDust, drawMark, drawWaves, wrap } from './scenery.ts';

/** 結果の空: 勝ち・惜しい負け・ふつうの負け・大きく離された負け。 */
export type EndSky = 'won' | 'dusk' | 'cloud' | 'rain';
/** 相手の1羽（side は、0 が後ろ・1 がまんなか・2 が前）。 */
export interface StageRival {
  look: number;
  lane: number;
  side: number;
}
/** エサへの気もち: 好物・ふつう・きらい。 */
type Mood = 'love' | 'normal' | 'sulk';
/** 自分のカモが、どの列（0 が後ろ・1 がまんなか・2 が前）から、何秒めに動きはじめたか。 */
interface Walk {
  from: number;
  start: number;
}
/** 場面。mate は、いっしょに練習する先輩の見た目。lanes の mine は、自分のいる列。 */
export type StageShot =
  | { kind: 'home'; heat: number }
  | { kind: 'train'; section: 'run' | 'swim' | 'fly'; mate?: number }
  | { kind: 'eat'; mood: Mood; food: Food }
  | { kind: 'lanes'; lane: number; rivals: readonly StageRival[]; mine: number; walk?: Walk }
  | { kind: 'end'; sky: EndSky };

/** カモの絵の1辺と、相手のカモの1ドットの大きさ。 */
const BIRD = 16;
const RIVAL_SCALE = 2;
/** 主役を大きく（4倍で）描ける、絵の高さ。 */
const TALL = 76;
/** 地面の厚みと、足もとから下の余白。 */
const GROUND = 28;
const FOOT = 8;
/** 作戦の絵の、コースの上のはし。 */
const TRACK = 20;
/** 食べおわるまでにかじる列の数（全部は食べず、少し残す）。 */
const BITES = 5;
/** 雲の高さ: 晴れの日と、曇りの日。 */
const FEW_CLOUDS = [3, 20, 14];
const MANY_CLOUDS = [3, 20, 14, 8, 2];
/** 負けたときの空の色。 */
const SKIES = { dusk: 'orange', cloud: 'stone', rain: 'dusk' } as const;

/** 1秒に speed 回、0 と 1 を行き来する。 */
const beatOf = (seconds: number, speed: number): number => Math.floor(seconds * speed) % 2;
/** 主役の、絵の1ドットの大きさ。 */
const heroScale = (r: Raster): number => (r.h >= TALL ? 4 : 3);
/** 主役の頭の高さ（足が地面につくところ）。 */
const heroTop = (r: Raster): number => r.h - FOOT - (BIRD - 1) * heroScale(r);

/** 遠くの丘と、草の地面。 */
function meadow(r: Raster, floor: number, ground: string): void {
  for (let x = 0; x < r.w; x++) {
    const high = 7 + Math.round(4 * Math.sin(x / 17) + 3 * Math.sin(x / 7.3));
    r.rect(x, floor - high, 1, high, ground === 'moss' ? 'ink' : 'moss');
  }
  r.rect(0, floor, r.w, r.h - floor, ground);
  const deep = Math.max(4, r.h - floor - 6);
  for (let k = 0; k < r.w / 7; k++) r.rect((k * 41) % r.w, floor + 4 + ((k * 13) % deep), 3, 1, ground === 'moss' ? 'leaf' : 'moss');
}

/** 牧場の柵。 */
function fence(r: Raster, floor: number): void {
  r.rect(0, floor - 9, r.w, 2, 'cream');
  r.rect(0, floor - 4, r.w, 2, 'cream');
  for (let x = 6; x < r.w; x += 18) r.rect(x, floor - 11, 3, 13, 'white');
}

/** 晴れた牧場。 */
function field(r: Raster, floor: number, seconds: number): void {
  r.rect(0, 0, r.w, r.h, 'sky');
  drawClouds(r, FEW_CLOUDS, seconds * 3 - 24);
  meadow(r, floor, 'leaf');
}

/** 出走前: 牧場で待つカモと、焚き火（やる気があるほど大きい。heat は 1〜5）。 */
function drawHome(r: Raster, look: number, heat: number, seconds: number): void {
  const floor = r.h - GROUND;
  field(r, floor, seconds);
  fence(r, floor);
  const fire = SPRITES[`yaruki-${String(heat)}`]!;
  const [x, foot] = [8 + BIRD * heroScale(r) + 2, r.h - 6];
  r.sprite(fire, x, foot - fire.rows.length * 2, 2);
  if (heat > 1) r.rect(x + 6 + beatOf(seconds, 5) * 6, foot - fire.rows.length * 2 - 4 - beatOf(seconds, 3) * 2, 2, 2, 'orange');
  // やる気がないときは、しょんぼりして待つ
  const calm: Frame = heat <= 2 ? 'droopy' : 'run1';
  drawBird(r, { look, frame: beatOf(seconds, 1.5) && heat > 2 ? 'smile' : calm }, 8, heroTop(r), heroScale(r));
}

/** きたえるときの、2つのコマ。 */
const PACES: Readonly<Record<'run' | 'swim' | 'fly', readonly [Frame, Frame]>> = { run: ['run1', 'run2'], swim: ['swim1', 'swim2'], fly: ['fly1', 'fly2'] };

/** きたえているところ（先輩がいれば、並んで競り合う）。 */
function drawTrain(r: Raster, look: number, { section, mate }: { section: 'run' | 'swim' | 'fly'; mate?: number }, seconds: number): void {
  const floor = r.h - GROUND;
  field(r, floor, seconds * 20);
  if (section === 'swim') {
    r.rect(0, floor, r.w, GROUND, 'sea');
    drawWaves(r, floor + 3, 22, seconds);
  }
  const [scale, beat] = [heroScale(r), beatOf(seconds, 8)];
  const lift = { run: 0, swim: -4, fly: 8 + Math.round(Math.sin(seconds * 8) * 4) }[section];
  const middle = Math.round(r.w / 2 - (BIRD * scale) / 2);
  const push = mate === undefined ? 0 : Math.round(Math.sin(seconds * 5) * 6);
  const frames = PACES[section];
  if (mate !== undefined) drawBird(r, { look: mate, frame: frames[beat ? 0 : 1] }, middle + 34 - push, heroTop(r) - lift - 6, scale - 1);
  const left = mate === undefined ? middle : middle - 26 + push;
  drawBird(r, { look, frame: frames[beat ? 1 : 0] }, left, heroTop(r) - lift, scale);
  if (section === 'run') drawDust(r, left, r.h - FOOT, seconds);
}

/** 皿のエサ（くちばしのある左から、bites 列ぶん減っている）。 */
function drawFood(r: Raster, food: Food, x: number, foot: number, bites: number): void {
  const whole = SPRITES[food === 'sakana' ? food : `esa-${food}`]!;
  const rows = whole.rows.map((row) => '.'.repeat(bites) + row.slice(bites));
  r.sprite({ ...whole, rows }, x, foot - rows.length * 2, 2);
}

/** ごはん: 皿のエサを食べる。大喜びならハート、きらいなら、そっぽを向く。 */
function drawEat(r: Raster, look: number, { mood, food }: { mood: Mood; food: Food }, seconds: number): void {
  const floor = r.h - GROUND;
  field(r, floor, 0);
  fence(r, floor);
  const [scale, beat] = [heroScale(r), beatOf(seconds, 5)];
  const left = Math.round(r.w / 2 - (BIRD * scale) / 2);
  const [plate, foot] = [left + BIRD * scale - 2, r.h - FOOT];
  r.rect(plate, foot - 4, 24, 3, 'white');
  r.rect(plate + 3, foot - 1, 18, 2, 'stone');
  drawFood(r, food, plate + 3, foot - 4, mood === 'sulk' ? 0 : Math.min(BITES, Math.floor(seconds * 4)));
  const faces: Record<typeof mood, Frame> = { love: 'joy', normal: 'smile', sulk: 'sad' };
  drawBird(r, { look, frame: beat ? faces[mood] : 'run1' }, left, heroTop(r) + (mood === 'sulk' ? 0 : beat * 2), scale);
  if (mood !== 'love') return;
  for (const [k, at] of [-14, 8, 30].entries()) r.sprite(SPRITES.heart!, left + at, 6 + ((k * 5) % 9) + beat * 2);
}

/** カモの count 羽を、side の列（0 が後ろ・1 がまんなか・2 が前）に並べる場所。前後2列に分け、絵が高ければ下まで広げる。 */
export function lanePlaces(count: number, side: number, width: number, height: number): { x: number; y: number }[] {
  const size = BIRD * RIVAL_SCALE;
  const [third, room] = [width / 3, height - size - 2];
  const start = Math.min(TRACK - 8, room);
  const step = count > 1 ? Math.min(24, (room - start) / (count - 1)) : 0;
  return Array.from({ length: count }, (_, k) => {
    const wide = count === 1 ? (third - size) / 2 : (k % 2) * (third - size - 2);
    return { x: Math.floor(third * side + 1 + wide), y: Math.floor(start + k * step) };
  });
}

/** 自分のカモが、となりの列へ動くのにかかる秒と、そのあいだに跳ねる高さ（ドット）。 */
const WALK_SEC = 0.5;
const HOP = 4;
/** 列 side の、いちばん手前の場所（どの列も、自分の分を1つ空けてある）。 */
const ownSpot = (r: Raster, rivals: readonly StageRival[], side: number): { x: number; y: number } =>
  lanePlaces(rivals.filter((rival) => rival.side === side).length + 1, side, r.w, r.h).at(-1)!;
/** 自分のいる列を囲む、黄色い枠。 */
function ownFrame(r: Raster, top: number, side: number): void {
  const [left, width, height] = [Math.round((r.w / 3) * side), Math.round(r.w / 3), r.h - top];
  r.rect(left, top, width, 2, 'yellow');
  r.rect(left, r.h - 2, width, 2, 'yellow');
  r.rect(left, top, 2, height, 'yellow');
  r.rect(left + width - 2, top, 2, height, 'yellow');
}

/** 作戦: みんながどこを走るかを、コースの上に並べて見せる。自分は、選んだ列へ動く（D443）。 */
function drawLanes(r: Raster, look: number, { lane, rivals, mine, walk }: Extract<StageShot, { kind: 'lanes' }>, seconds: number): void {
  field(r, TRACK, seconds);
  fence(r, TRACK);
  const [top, third] = [TRACK + 4, r.w / 3];
  r.rect(0, top, r.w, r.h - top, 'wood');
  r.rect(0, top, r.w, 2, 'bark');
  for (let k = 0; k < r.w / 8; k++) r.rect(wrap(k * 37 - seconds * 60, r.w), top + 5 + ((k * 11) % (r.h - top - 6)), 5, 1, 'bark');
  for (const k of [1, 2]) for (let y = top + 2; y < r.h; y += 6) r.rect(Math.round(third * k), y, 2, 3, 'cream');
  ownFrame(r, top, mine);
  const beat = beatOf(seconds, 8);
  for (const side of [0, 1, 2]) {
    const here = rivals.filter((rival) => rival.side === side);
    const places = lanePlaces(here.length + 1, side, r.w, r.h);
    for (const [k, { look: other, lane: number }] of here.entries()) {
      const { x, y } = places[k]!;
      drawBird(r, { look: other, lane: number, frame: (beat + number) % 2 ? 'run1' : 'run2' }, x, y, RIVAL_SCALE);
    }
  }
  // 自分は、列のいちばん手前。頭の上に、赤い印
  const done = walk ? Math.min(1, (seconds - walk.start) / WALK_SEC) : 1;
  const [old, spot] = [ownSpot(r, rivals, walk?.from ?? mine), ownSpot(r, rivals, mine)];
  const x = Math.round(old.x + (spot.x - old.x) * done);
  const y = Math.round(old.y + (spot.y - old.y) * done) - (done < 1 ? beat * HOP : 0);
  drawBird(r, { look, lane, frame: beat ? 'run1' : 'run2' }, x, y, RIVAL_SCALE);
  drawMark(r, x + (BIRD * RIVAL_SCALE) / 2, y - 4 + beatOf(seconds, 3), 5);
}

/** 勝ち: 夜の表彰台と、観客と紙ふぶき。 */
function drawWon(r: Raster, look: number, seconds: number): void {
  const [floor, foot, middle] = [r.h - GROUND, r.h - FOOT, Math.max(39, Math.round(r.w * 0.21))];
  r.rect(0, 0, r.w, r.h, 'night');
  r.rect(0, 12, r.w, floor - 12, 'dusk');
  for (let k = 0; k < r.w / 2.4; k++) {
    const y = 14 + ((k * k * 5 + k * 3 + beatOf(seconds + k / 9, 4)) % Math.max(1, floor - 20));
    r.rect((k * 97 + k * k * 31) % r.w, y, 2, 2, k % 5 ? 'ink' : CONFETTI[k % 4]!);
  }
  r.rect(0, floor, r.w, GROUND, 'leaf');
  r.rect(0, floor, r.w, 2, 'moss');
  r.rect(middle - 38, foot - 6, 76, 14, 'ink');
  r.rect(middle - 36, foot - 4, 72, 12, 'yellow');
  r.rect(middle - 36, foot + 4, 72, 4, 'orange');
  drawConfetti(r, r.h, seconds);
  const [scale, hop] = [heroScale(r), beatOf(seconds, 5)];
  drawBird(r, { look, frame: hop ? 'joy' : 'smile' }, middle - (BIRD * scale) / 2, heroTop(r) - 5 - hop * 3, scale);
}

/** 負け: 夕焼け（惜しい）・曇り（ふつう）・雨（大きく離された）の牧場。 */
function drawLost(r: Raster, look: number, sky: Exclude<EndSky, 'won'>, seconds: number): void {
  const floor = r.h - GROUND;
  r.rect(0, 0, r.w, r.h, SKIES[sky]);
  if (sky === 'dusk') {
    // 沈む夕日と、横にのびる雲
    r.rect(0, 0, r.w, Math.round(floor * 0.35), 'rose');
    const [x, y] = [r.w - 34, floor - 22];
    for (let k = 0; k < 18; k++) {
      const half = Math.round(Math.sqrt(81 - (k - 8.5) ** 2));
      r.rect(x - half, y + k, half * 2, 1, 'yellow');
    }
    for (let k = 0; k < 4; k++) r.rect(wrap(k * 67 - seconds * 2, r.w), 8 + k * 7, 26 - k * 4, 2, 'cream');
  }
  if (sky === 'cloud') drawClouds(r, MANY_CLOUDS, seconds * 3 - 24);
  meadow(r, floor, 'moss');
  fence(r, floor);
  if (sky === 'rain') for (let k = 0; k < r.w / 4; k++) r.rect((k * 47) % r.w, (k * 29 + Math.floor(seconds * 90)) % r.h, 1, 4, 'sky');
  const faces: Record<typeof sky, readonly [Frame, Frame]> = { dusk: ['run1', 'smile'], cloud: ['run1', 'droopy'], rain: ['sad', 'droopy'] };
  drawBird(r, { look, frame: faces[sky][beatOf(seconds, 1.5) ? 1 : 0] }, 8, heroTop(r), heroScale(r));
}

/** その場面の、seconds 秒めの絵を描く（look は、自分のカモの見た目）。 */
export function drawStage(r: Raster, shot: StageShot, look: number, seconds: number): void {
  if (shot.kind === 'home') drawHome(r, look, shot.heat, seconds);
  if (shot.kind === 'train') drawTrain(r, look, shot, seconds);
  if (shot.kind === 'eat') drawEat(r, look, shot, seconds);
  if (shot.kind === 'lanes') drawLanes(r, look, shot, seconds);
  if (shot.kind !== 'end') return;
  if (shot.sky === 'won') drawWon(r, look, seconds);
  else drawLost(r, look, shot.sky, seconds);
}
