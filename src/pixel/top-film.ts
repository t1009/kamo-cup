/**
 * 最初の画面の上で流れる映像の絵（D438）: 1羽が、卵からかえる → 陸・水・空をきたえる → G1 で差して1着。11秒で1回り。
 * 前は、知らないカモたちのレースを流していて（D335）、育てるゲームだと分からなかった。
 * 字は入れない（字の絵のデータは大きく、最初の画面が遅くなる）。字幕は画面の側（src/web/duck/top-demo.ts）で、この絵の下に出す。
 */
import { SPRITES } from '../generated/art.ts';
import type { Frame } from '../web/duck/look.ts';
import { drawBird, HERO_LOOK } from './bird.ts';
import type { Raster } from './raster.ts';
import { wrapAt } from './wrap.ts';

/** 絵の高さ（ドット）。横幅は、画面に合わせて変わる。 */
export const TOP_FILM_H = 90;
/** 相手の3羽の見た目と、出走のときの場所（絵の幅に対する割合）と高さ。 */
const RIVALS = [
  { look: 64, from: 0.74, y: 44 },
  { look: 310, from: 0.5, y: 52 },
  { look: 120, from: 0.3, y: 46 },
] as const;
/** 主役と相手の、絵の1ドットの大きさ。 */
const HERO_SCALE = 3;
const RIVAL_SCALE = 2;
/** 地面の高さと、紙ふぶき・観客の色。 */
const FLOOR = 74;
const FIELD = 54;
const CONFETTI = ['yellow', 'rose', 'sky', 'cream'] as const;

/** レースの長さ（秒）: 差すまで・差してからゴールまで・合わせて。 */
const CHASE_SEC = 2.1;
const LEAD_SEC = 0.9;
const RACE_SEC = CHASE_SEC + LEAD_SEC;

/** 場面の名前と長さ（秒）。 */
const SCENES = [
  { name: 'egg', sec: 1.5 },
  { name: 'born', sec: 1.1 },
  { name: 'run', sec: 1 },
  { name: 'swim', sec: 1 },
  { name: 'fly', sec: 1 },
  { name: 'race', sec: CHASE_SEC },
  { name: 'ahead', sec: LEAD_SEC },
  { name: 'win', sec: 2.4 },
] as const;
export type TopScene = (typeof SCENES)[number]['name'];
/** 1回りの長さ（秒）。 */
export const TOP_FILM_SEC = SCENES.reduce((sum, scene) => sum + scene.sec, 0);
/** 動きを減らす設定の人に見せる、止まった絵の時刻（秒。1着の場面）。 */
export const TOP_STILL_SEC = TOP_FILM_SEC - 1;
/** 流す回数。そのあとは、止まった絵にする（いつまでも動いていると、読むじゃまになる）。 */
export const TOP_FILM_ROUNDS = 3;

/** 流しはじめてからの秒に、見せる絵の時刻（秒）。 */
export const secondsShown = (seconds: number): number => (seconds < TOP_FILM_ROUNDS * TOP_FILM_SEC ? seconds : TOP_STILL_SEC);

/** その秒の場面と、場面が始まってからの秒と、進みぐあい（0〜1。レースは、出走からゴールまでを通して）。 */
export function sceneAt(seconds: number): { name: TopScene; since: number; part: number } {
  let since = seconds % TOP_FILM_SEC;
  for (const { name, sec } of SCENES) {
    if (since < sec) {
      const raced = name === 'ahead' ? CHASE_SEC + since : since;
      return { name, since, part: name === 'race' || name === 'ahead' ? raced / RACE_SEC : since / sec };
    }
    since -= sec;
  }
  return { name: 'egg', since: 0, part: 0 };
}

/** レースの進みぐあい（0〜1）での、くちばしの先とゴールの柱の横の場所（ドット）。width は絵の横幅。 */
export function raceAt(part: number, width: number): { mine: number; rivals: number[]; post: number } {
  return {
    mine: 54 + part * (width - 86),
    rivals: RIVALS.map(({ from }) => from * width + 16 * RIVAL_SCALE - part * 70),
    post: width + 40 - Math.max(0, part - 0.55) * 300,
  };
}

/** 横に流れるものの場所（反対のはしから出す。ドットにそろえる）。 */
const wrap = (x: number, width: number): number => Math.round(wrapAt(x, width));

/** 空と、地面。 */
function drawBack(r: Raster, sky: string, ground: string, edge: string): void {
  r.rect(0, 0, r.w, r.h, sky);
  r.rect(0, FLOOR, r.w, r.h - FLOOR, ground);
  r.rect(0, FLOOR, r.w, 2, edge);
}

/** 主役のカモ（foot は、足の裏の高さ）。 */
function drawHero(r: Raster, frame: Frame, x: number, foot: number): void {
  drawBird(r, { look: HERO_LOOK, frame }, x, foot - 15 * HERO_SCALE, HERO_SCALE);
}

/** 伸びの棒（きたえているあいだに、1本ずつふえる）。 */
function drawGrowth(r: Raster, part: number): void {
  r.rect(r.w - 34, 6, 28, 16, 'ink');
  r.sprite(SPRITES[`nobi-${Math.min(5, 1 + Math.floor(part * 5))}`]!, r.w - 30, 8);
}

/** ふってくる紙ふぶき。 */
function drawConfetti(r: Raster, seconds: number): void {
  for (let k = 0; k < r.w / 5; k++) r.rect((k * 47) % r.w, (k * 29 + Math.floor(seconds * 40)) % 84, 2, k % 3 ? 2 : 4, CONFETTI[k % 4]!);
}

/** 夜の巣の卵。ゆれて、ひびが入る。 */
function drawEgg(r: Raster, since: number): void {
  drawBack(r, 'dusk', 'bark', 'wood');
  for (let k = 0; k < r.w / 14; k++) r.rect((k * 53 + 9) % r.w, 3 + ((k * 23) % 56), 1, 1, k % 3 ? 'stone' : 'white');
  const egg = SPRITES.tamago!;
  const shake = since > 0.6 ? Math.floor(since * 14) % 2 : 0;
  const [left, top] = [Math.round(r.w / 2 - egg.rows[0]!.length * 1.5) + shake * 2, FLOOR + 6 - egg.rows.length * 3];
  r.sprite(egg, left, top, 3);
  if (since > 1) for (let k = 0; k < 8; k++) r.rect(left + 3 + k * 4, top + 22 + (k % 2) * 4, 4, 2, 'ink');
}

/** かえったところ（からが飛びちる。くり返し流すので、画面を白く光らせることはしない）。 */
function drawBorn(r: Raster, since: number, beat: number): void {
  drawBack(r, 'sky', 'moss', 'leaf');
  for (let k = 0; k < 12; k++) {
    const angle = (k * Math.PI) / 6;
    r.rect(Math.round(r.w / 2 + Math.cos(angle) * since * 80), Math.round(50 + Math.sin(angle) * since * 55), 3, 3, k % 2 ? 'cream' : 'white');
  }
  drawHero(r, beat ? 'joy' : 'smile', r.w / 2 - 24, FLOOR + 4 - beat * 2);
}

/** きたえているところの、主役の左のはし。 */
const trainLeft = (r: Raster): number => r.w / 2 - 30;

/** 陸をきたえるところ（走りこみ）。 */
function drawRun(r: Raster, since: number, beat: number): void {
  const left = trainLeft(r);
  drawBack(r, 'sky', 'wood', 'bark');
  for (let k = 0; k < r.w / 16; k++) r.rect(wrap(k * 37 - since * 130, r.w), FLOOR + 6 + (k % 3) * 4, 8, 1, 'bark');
  for (let k = 0; k < 6; k++) r.rect(Math.round(left - 6 - ((since * 70 + k * 9) % 34)), FLOOR - 2 - (k % 3) * 3, 2, 2, 'cream');
  drawHero(r, beat ? 'run1' : 'run2', left, FLOOR + 4);
}

/** 水をきたえるところ（泳ぎこみ）。 */
function drawSwim(r: Raster, since: number, beat: number): void {
  drawBack(r, 'sky', 'sea', 'white');
  for (let k = 0; k < r.w / 10; k++) r.rect(wrap(k * 31 - since * 90, r.w), FLOOR + 5 + ((k * 7) % 10), 6, 1, 'sky');
  drawHero(r, beat ? 'swim1' : 'swim2', trainLeft(r), FLOOR + 9 + beat);
}

/** 空をきたえるところ（飛びこみ）。 */
function drawFly(r: Raster, since: number, beat: number): void {
  drawBack(r, 'sky', 'moss', 'leaf');
  for (let k = 0; k < 3; k++) r.sprite(SPRITES.kumo!, wrap(k * 80 - since * 70, r.w + 30) - 20, 6 + k * 16);
  drawHero(r, beat ? 'fly1' : 'fly2', trainLeft(r), 59 + Math.round(Math.sin(since * 8) * 4));
}

/** G1（後ろから来て、差す）。 */
function drawRace(r: Raster, part: number, beat: number): void {
  const seconds = part * RACE_SEC;
  drawBack(r, 'sky', 'leaf', 'leaf');
  r.rect(0, 14, r.w, 24, 'dusk');
  r.rect(0, FIELD, r.w, FLOOR - FIELD, 'leaf');
  r.rect(0, FIELD, r.w, 2, 'moss');
  for (let k = 0; k < r.w / 3; k++) r.rect(wrap(k * 97 + k * k * 31 - Math.round(seconds * 60), r.w), 16 + ((k * k * 5 + k * 3) % 20), 2, 2, CONFETTI[k % 4]!);
  const { mine, rivals, post } = raceAt(part, r.w);
  for (let k = 0; k < 13; k++) r.rect(Math.round(post), 38 + k * 4, 4, 4, k % 2 ? 'ink' : 'white');
  for (const [k, rival] of RIVALS.entries()) {
    const frame = (Math.floor(seconds * 9) + k) % 2 ? 'run1' : 'run2';
    drawBird(r, { look: rival.look, lane: k + 2, frame }, rivals[k]! - 16 * RIVAL_SCALE, rival.y - 12, RIVAL_SCALE);
  }
  const left = Math.round(mine) - 16 * HERO_SCALE;
  drawHero(r, beat ? 'run1' : 'run2', left, FLOOR + 14);
  // 主役の目印（下向きの三角）
  for (let k = 0; k < 6; k++) r.rect(left + 18 + k, 32 + k, 12 - k * 2, 1, 'red');
}

/** 1着。トロフィーと紙ふぶき。 */
function drawWin(r: Raster, since: number, beat: number): void {
  drawBack(r, 'night', 'moss', 'leaf');
  drawConfetti(r, since);
  drawHero(r, beat ? 'joy' : 'smile', r.w / 2 - 50, FLOOR + 4 - beat * 2);
  const trophy = SPRITES.trophy!;
  r.sprite(trophy, Math.round(r.w / 2) + 8, FLOOR + 4 - trophy.rows.length * 2, 2);
}

/** いまの場面の、描くのに使う数（始まってからの秒・進みぐあい・足ぶみの 0 か 1）。 */
interface Moment {
  since: number;
  part: number;
  beat: number;
}

/** 場面ごとの描き方。 */
const DRAW: Readonly<Record<TopScene, (r: Raster, at: Moment) => void>> = {
  egg: (r, { since }) => drawEgg(r, since),
  born: (r, { since, beat }) => drawBorn(r, since, beat),
  run: (r, { since, beat }) => drawRun(r, since, beat),
  swim: (r, { since, beat }) => drawSwim(r, since, beat),
  fly: (r, { since, beat }) => drawFly(r, since, beat),
  race: (r, { part, beat }) => drawRace(r, part, beat),
  ahead: (r, { part, beat }) => drawRace(r, part, beat),
  win: (r, { since, beat }) => drawWin(r, since, beat),
};

/** 伸びの棒を出す場面。 */
const TRAINING: ReadonlySet<TopScene> = new Set(['run', 'swim', 'fly']);

/** その秒の絵を描く（終わりまで来たら、はじめに戻る）。 */
export function drawTopFilm(r: Raster, seconds: number): void {
  const { name, since, part } = sceneAt(seconds);
  DRAW[name](r, { since, part, beat: Math.floor(since * 8) % 2 });
  if (TRAINING.has(name)) drawGrowth(r, part);
}
