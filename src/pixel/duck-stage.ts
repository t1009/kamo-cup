/**
 * 出走前・作戦・結果の画面の上に出す、自分のカモがいる場所の絵（D440）。
 * 牧場で待つ（焚き火の大きさがやる気）→ きたえる → 食べる → 相手の並びを見る → 結果（空は、負け方で変わる）。
 * 字は入れない（字の絵のデータは大きく、最初の画面が遅くなる）。字は、画面の側（src/web/duck/scene-view.ts）で重ねる。
 */
import type { Food } from '../core/duckfood.ts';
import { SPRITES } from '../generated/art.ts';
import { duckGrid, type Frame } from '../web/duck/look.ts';
import { drawBird } from './bird.ts';
import { FINE, laneLayout, lanePlaces, MARK, VERGE } from './duck-lanes.ts';
import type { Raster } from './raster.ts';
import { isWorn } from '../core/ducktired.ts';
import { drawTired } from './tired.ts';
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
/** 場面。mate は、いっしょに練習する先輩の見た目。lanes の mine は、自分のいる列。tired は、疲れの数（0〜4。なければ元気。D447）。 */
export type StageShot =
  | { kind: 'home'; heat: number; tired?: number }
  | { kind: 'train'; section: 'run' | 'swim' | 'fly'; mate?: number }
  | { kind: 'eat'; mood: Mood; food: Food }
  | { kind: 'lanes'; lane: number; rivals: readonly StageRival[]; mine: number; walk?: Walk; tired?: number }
  | { kind: 'end'; sky: EndSky; tired?: number; joy?: boolean };

/** カモの絵の1辺（ドット）。 */
const BIRD = 16;
/** 主役を大きく（4倍で）描ける、絵の高さ。 */
const TALL = 76;
/** 地面の厚みと、足もとから下の余白。 */
const GROUND = 28;
const FOOT = 8;
/** 食べおわるまでにかじる列の数（全部は食べず、少し残す）。 */
const BITES = 5;
/** 雲の高さ: 晴れの日と、曇りの日。 */
const FEW_CLOUDS = [3, 20, 14];
const MANY_CLOUDS = [3, 0, 2, 1, 3];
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

/** 頭のうしろとくちばしの先の場所（カモの絵の左上から。カモの絵のドット）。 */
const BACK = [9, 4] as const;
const BEAK = [16, 7] as const;
/** 疲れた自分のカモ（左上が x・y、1ドットが scale）に、汗と息を足す。粒は、カモの絵のドットの半分の大きさ。 */
function tiredMarks(r: Raster, [x, y, scale]: readonly [number, number, number], tired: number, seconds: number): void {
  const unit = Math.max(1, Math.round(scale / 2));
  const at = ([a, b]: readonly [number, number]): [number, number] => [(a * scale) / unit, (b * scale) / unit];
  const put = (a: number, b: number, color: string): void => {
    r.rect(x + a * unit, y + b * unit, unit, unit, color);
  };
  drawTired(put, { back: at(BACK), beak: at(BEAK) }, tired, seconds);
}

/** 出走前: 牧場で待つカモと、焚き火（やる気があるほど大きい。heat は 1〜5）。 */
function drawHome(r: Raster, look: number, { heat, tired = 0 }: { heat: number; tired?: number }, seconds: number): void {
  const floor = r.h - GROUND;
  field(r, floor, seconds);
  fence(r, floor);
  const fire = SPRITES[`yaruki-${String(heat)}`]!;
  const [x, foot] = [8 + BIRD * heroScale(r) + 2, r.h - 6];
  r.sprite(fire, x, foot - fire.rows.length * 2, 2);
  if (heat > 1) r.rect(x + 6 + beatOf(seconds, 5) * 6, foot - fire.rows.length * 2 - 4 - beatOf(seconds, 3) * 2, 2, 2, 'orange');
  // やる気がないときと、くたくたのときは、しょんぼりして待つ
  const down = heat <= 2 || isWorn(tired);
  const calm: Frame = down ? 'droopy' : 'run1';
  drawBird(r, { look, frame: beatOf(seconds, 1.5) && !down ? 'smile' : calm }, 8, heroTop(r), heroScale(r));
  tiredMarks(r, [8, heroTop(r), heroScale(r)], tired, seconds);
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

/** 自分のカモが、となりの列へ動くのにかかる秒と、そのあいだに跳ねる高さ（px）。 */
const WALK_SEC = 0.5;
const HOP = 8;
/** 自分のいる列を囲む、黄色い枠。 */
function ownFrame(r: Raster, top: number, side: number): void {
  const [left, width, height] = [Math.round((r.w / 3) * side), Math.round(r.w / 3), r.h - top];
  r.rect(left, top, width, 2, 'yellow');
  r.rect(left, r.h - 2, width, 2, 'yellow');
  r.rect(left, top, 2, height, 'yellow');
  r.rect(left + width - 2, top, 2, height, 'yellow');
}

/** 作戦の絵のコース（track は、上のはしの高さ）と、自分のいる列の枠。 */
function drawTrack(r: Raster, track: number, mine: number, seconds: number): void {
  field(r, track, seconds);
  fence(r, track);
  const top = track + VERGE;
  r.rect(0, top, r.w, r.h - top, 'wood');
  r.rect(0, top, r.w, 2, 'bark');
  for (let k = 0; k < r.w / 8; k++) r.rect(wrap(k * 37 - seconds * 60, r.w), top + 5 + ((k * 11) % (r.h - top - 6)), 5, 1, 'bark');
  for (const k of [1, 2]) for (let y = top + 2; y < r.h; y += 6) r.rect(Math.round((r.w / 3) * k), y, 2, 3, 'cream');
  ownFrame(r, top, mine);
}

/** 作戦: みんながどこを走るかを、コースの上に、重ならないように並べて見せる（D445）。自分は、選んだ列へ動く（D443）。返すのは、`FINE` 倍の細かさの絵。 */
function drawLanes(coarse: Raster, look: number, { lane, rivals, mine, walk, tired = 0 }: Extract<StageShot, { kind: 'lanes' }>, seconds: number): Raster {
  const columns = [0, 1, 2].map((side) => rivals.filter((rival) => rival.side === side));
  const area = { width: coarse.w * FINE, height: coarse.h * FINE };
  // どの列も、自分が来る分を1つ空けておく（列を選び直しても、大きさも相手の場所も変わらない）
  const layout = laneLayout(Math.max(...columns.map((here) => here.length)) + 1, area);
  const places = columns.map((here, side) => lanePlaces(here.length + 1, side, area, layout));
  drawTrack(coarse, layout.track, mine, seconds);
  const r = coarse.finer(FINE);
  const beat = beatOf(seconds, 8);
  for (const [side, here] of columns.entries())
    for (const [k, rival] of here.entries()) {
      const { x, y } = places[side]![k]!;
      drawBird(r, { look: rival.look, lane: rival.lane, frame: (beat + rival.lane) % 2 ? 'run1' : 'run2' }, x, y, layout.scale);
    }
  // 自分は、列のいちばん手前。頭の上に、赤い印
  const done = walk ? Math.min(1, (seconds - walk.start) / WALK_SEC) : 1;
  const [old, spot] = [places[walk?.from ?? mine]!.at(-1)!, places[mine]!.at(-1)!];
  const x = Math.round(old.x + (spot.x - old.x) * done);
  const y = Math.round(old.y + (spot.y - old.y) * done) - (done < 1 ? beat * HOP : 0);
  // くたくたのときは、足どりが重い
  const step = isWorn(tired) ? beatOf(seconds, 4) : beat;
  drawBird(r, { look, lane, frame: step ? 'run1' : 'run2' }, x, y, layout.scale);
  tiredMarks(r, [x, y, layout.scale], tired, seconds);
  const head = duckGrid(look, lane, 'run1').findIndex((line) => line.some(Boolean));
  drawMark(r, x + (BIRD * layout.scale) / 2, y + head * layout.scale - MARK + beatOf(seconds, 3) * 2, MARK);
  return r;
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
function drawLost(r: Raster, look: number, { sky, tired, joy }: { sky: Exclude<EndSky, 'won'>; tired: number; joy: boolean }, seconds: number): void {
  const floor = r.h - GROUND;
  r.rect(0, 0, r.w, r.h, SKIES[sky]);
  if (sky === 'dusk') {
    // 上から、暮れはじめ・だいだい・もも色。くちばし（だいだい）のうしろは、もも色（同じ色の空に溶けて、くちばしが消えていた。D459）。沈む夕日と、横にのびる雲
    r.rect(0, 0, r.w, Math.round(floor * 0.2), 'dusk');
    r.rect(0, Math.round(floor * 0.45), r.w, r.h, 'rose');
    const [x, y] = [r.w - 34, floor - 22];
    for (let k = 0; k < 18; k++) {
      const half = Math.round(Math.sqrt(81 - (k - 8.5) ** 2));
      r.rect(x - half, y + k, half * 2, 1, 'yellow');
    }
    for (let k = 0; k < 4; k++) r.rect(wrap(k * 67 - seconds * 2, r.w), 8 + k * 7, 26 - k * 4, 2, 'rose');
  }
  if (sky === 'cloud') drawClouds(r, MANY_CLOUDS, seconds * 3 - 24);
  meadow(r, floor, 'moss');
  fence(r, floor);
  if (sky === 'rain') for (let k = 0; k < r.w / 4; k++) r.rect((k * 47) % r.w, (k * 29 + Math.floor(seconds * 90)) % r.h, 1, 4, 'sky');
  const faces: Record<typeof sky, readonly [Frame, Frame]> = { dusk: ['run1', 'smile'], cloud: ['run1', 'droopy'], rain: ['sad', 'droopy'] };
  // お別れで、いちばんの勝ちを思い出すあいだは、跳ねる（D459）
  const beat = beatOf(seconds, joy ? 5 : 1.5) as 0 | 1;
  const poses = joy ? (['smile', 'joy'] as const) : faces[sky];
  drawBird(r, { look, frame: poses[beat] }, 8, heroTop(r) - (joy ? beat * 3 : 0), heroScale(r));
  tiredMarks(r, [8, heroTop(r), heroScale(r)], tired, seconds);
}

/** その場面の、seconds 秒めの絵を r に描き、見せる絵を返す（look は、自分のカモの見た目。作戦の絵だけは、細かく描きなおした別の板）。 */
export function drawStage(r: Raster, shot: StageShot, look: number, seconds: number): Raster {
  if (shot.kind === 'home') drawHome(r, look, shot, seconds);
  if (shot.kind === 'train') drawTrain(r, look, shot, seconds);
  if (shot.kind === 'eat') drawEat(r, look, shot, seconds);
  if (shot.kind === 'lanes') return drawLanes(r, look, shot, seconds);
  if (shot.kind !== 'end') return r;
  if (shot.sky === 'won') drawWon(r, look, seconds);
  else drawLost(r, look, { sky: shot.sky, tired: shot.tired ?? 0, joy: shot.joy ?? false }, seconds);
  return r;
}
