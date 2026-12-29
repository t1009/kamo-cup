/** 「競走ガモに生まれたら」（D430）の映像の、レースの場面。位置は、本物のレースの計算の記録（TurnOutcome の track）から描く。 */
import { courseLength, kindAt, type EffectKind, type Section } from '../core/duckrace.ts';
import type { TurnOutcome } from '../core/duckturn.ts';
import type { Frame } from '../web/duck/look.ts';
import { drawBird } from './bird.ts';
import { drawTell, headline, placeInk, shiftOf, tellTop } from './life-scene.ts';
import type { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';

/** 1つのレースの見せ方。 */
export interface RaceScene {
  turn: TurnOutcome;
  /** レースのどこから映すか（全体を 1 として）。 */
  from: number;
  /** 上の小さい字（「1戦目」）と、レースの名前。 */
  head: string;
  name: string;
  /** 下の語り。 */
  tell: readonly string[];
}

/** 場面のうち、走っている割合と、着順の札が出るところ（場面全体を 1 として）。 */
export const RUN_PART = 0.72;
export const PLACE_PART = 0.76;
/** コースの 1m のドット数。 */
const DOTS_PER_M = 7;
/** ゴールのあとに走りつづける速さ（m／コマ）と、映しつづけるコマ数。 */
const COAST = 1.1;
const COAST_TICKS = 6;
/** 自分のカモを、画面の左から何ドットのところに置くか。 */
const CAMERA_X = 150;

/** 区間ごとの、地面と模様の色・模様の多さ・足の動き。 */
const GROUND: Record<Section, { ground: string; mark: string; density: number; frames: readonly [Frame, Frame] }> = {
  run: { ground: 'wood', mark: 'bark', density: 1, frames: ['run1', 'run2'] },
  swim: { ground: 'sea', mark: 'sky', density: 4, frames: ['swim1', 'swim2'] },
  fly: { ground: 'sky', mark: 'white', density: 4, frames: ['fly1', 'fly2'] },
};

/** 起きたことの吹き出し（自分のカモだけに出す）。 */
const BALLOON: Partial<Record<EffectKind, string>> = {
  zzz: 'ZZZ',
  pan: 'パン！',
  maigo: 'まいご',
  trip: 'ドテッ',
  slip: 'ツルッ',
  gust: 'ビュウ',
  awake: '覚醒！',
};
/** しょんぼりした顔になる出来事。 */
const STUCK: ReadonlySet<EffectKind> = new Set(['trip', 'zzz', 'pan']);

/** レースの、ある時刻のようす（位置の計算と、画面の寄せ方）。 */
interface Moment {
  turn: TurnOutcome;
  tick: number;
  length: number;
  /** カメラの左のはし（ドット）。 */
  camera: number;
  /** コースの上のはしと、下のはし。 */
  top: number;
  bottom: number;
}

/** i 番のカモの、その時刻の位置（m）。記録のコマのあいだは、まっすぐつなぐ。 */
function positionAt(turn: TurnOutcome, i: number, tick: number, length: number): number {
  const { track, finish } = turn.result;
  const goal = finish[i]!;
  if (tick > goal) return length + (tick - goal) * COAST;
  const before = Math.min(track.length - 1, Math.floor(tick));
  const after = Math.min(track.length - 1, before + 1);
  const [a, b] = [track[before]![i]!, track[after]![i]!];
  return a + (b - a) * (tick - before);
}

/** コースの中の位置にそろえる（スタートの手前とゴールの先も、いちばん近い区間の地面にする）。 */
const inside = (m: Moment, at: number): number => Math.max(0, Math.min(m.length - 0.01, at));

/** コースの地面（4ドットの柱ごとに、その位置の区間の色と点）。 */
function drawGround(r: Raster, m: Moment): void {
  for (let x = 0; x < r.w; x += 4) {
    const at = (x + m.camera) / DOTS_PER_M;
    const { ground, mark, density } = GROUND[kindAt(m.turn.prep.option.course, inside(m, at))];
    r.rect(x, m.top, 4, m.bottom - m.top, at < 0 ? 'bark' : ground);
    const column = Math.floor((x + m.camera) / 4);
    for (let row = 0; m.top + 14 + row * 24 < m.bottom; row++)
      if ((column * 7 + row * 13) % 29 < density && (row * 5 + Math.floor(column / 6)) % 4 === 0) r.rect(x, m.top + 10 + row * 24, 4, 4, mark);
  }
}

/** 観客席と、コースの地面・ゴールの線。 */
function drawCourse(r: Raster, m: Moment): void {
  r.rect(0, 0, r.w, m.top, m.turn.prep.option.weather === 'ame' ? 'dusk' : 'sea');
  const crowd = ['rose', 'cream', 'leaf', 'yellow', 'white'] as const;
  for (let k = 0; k < 24; k++) {
    const x = (((k * 16 - Math.round(m.camera * 0.3)) % 384) + 384) % 384;
    r.rect(x - 12, m.top - 44 + (k % 3) * 12, 8, 8, crowd[(k * 7) % crowd.length]!);
  }
  r.rect(0, m.top - 8, r.w, 8, 'cream');
  drawGround(r, m);
  const goal = Math.round(m.length * DOTS_PER_M - m.camera) + 40;
  for (let k = 0; m.top + k * 8 < m.bottom; k++) for (let j = 0; j < 2; j++) r.rect(goal + j * 8, m.top + k * 8, 8, 8, (k + j) % 2 ? 'ink' : 'white');
}

/** 自分のカモの上の、下向きの印。 */
function drawMarker(r: Raster, cx: number, y: number): void {
  for (let k = 0; k < 5; k++) r.rect(cx - 12 + k * 2, y + k * 3, 24 - k * 4, 3, 'ink');
  for (let k = 0; k < 4; k++) r.rect(cx - 9 + k * 2, y + 1 + k * 3, 18 - k * 4, 3, 'yellow');
}

/** 自分のカモの、起きたことの吹き出し。 */
function drawBalloon(r: Raster, text: string, x: number, y: number): void {
  const width = textWidth(text) * 2 + 16;
  const left = Math.min(r.w - width - 4, x);
  r.rect(left, y, width, 44, 'ink');
  r.rect(left + 4, y + 4, width - 8, 36, 'white');
  drawText(r, text, left + 8, y + 6, 'ink', 2);
}

/** 走るカモたち（奥の枠から順に）。 */
function drawField(r: Raster, m: Moment): void {
  const { field, option } = m.turn.prep;
  const lane = Math.min(62, Math.floor((m.bottom - m.top - 16) / field.length));
  const size = lane >= 56 ? 4 : 3;
  const order = field.map((_, i) => i).toSorted((a, b) => field[a]!.lane - field[b]!.lane);
  for (const i of order) {
    const at = positionAt(m.turn, i, m.tick, m.length);
    const x = Math.round(at * DOTS_PER_M - m.camera);
    if (x < -64 || x > r.w) continue;
    const kind = kindAt(option.course, inside(m, at));
    const y = m.top + 4 + (field[i]!.lane - 1) * lane - (kind === 'fly' ? 4 : 0);
    const happening = m.turn.result.effects.find((effect) => effect.i === i && m.tick >= effect.from && m.tick <= effect.to)?.kind;
    const step = (Math.floor(m.tick / 2) + i) % 2;
    const frame = happening && STUCK.has(happening) ? 'sad' : GROUND[kind].frames[step]!;
    drawBird(r, { look: field[i]!.look, frame, lane: field[i]!.lane }, x, y, size);
    if (i !== m.turn.me) continue;
    drawMarker(r, x + size * 8, y - 14 - (Math.floor(m.tick / 3) % 2) * 2);
    const balloon = happening && BALLOON[happening];
    if (balloon) drawBalloon(r, balloon, x + size * 16 + 4, y);
  }
}

/** 着順の札。 */
function drawPlace(r: Raster, m: Moment): void {
  const key = placeInk(m.turn.place);
  const middle = Math.round((m.top + m.bottom) / 2);
  r.rect(0, middle - 68, r.w, 136, 'ink');
  r.rect(0, middle - 68, r.w, 4, key);
  r.rect(0, middle + 64, r.w, 4, key);
  headline(r, `${String(m.turn.place)}着`, middle - 42, 'dusk', [6]);
  headline(r, `${String(m.turn.place)}着`, middle - 48, key, [6]);
}

/** レースの場面を描く。part は、場面のはじめから終わりまでのどこか（0〜1）。 */
export function drawRace(r: Raster, scene: RaceScene, part: number): void {
  const { turn } = scene;
  const { option } = turn.prep;
  const length = courseLength(option.course);
  const end = turn.result.finish[turn.me]! + COAST_TICKS;
  const tick = (scene.from + (1 - scene.from) * Math.min(1, part / RUN_PART)) * end;
  const camera = Math.min(positionAt(turn, turn.me, tick, length), length + 2) * DOTS_PER_M - CAMERA_X;
  const moment: Moment = { turn, tick, length, camera, top: 128 + Math.round(shiftOf(r) / 3), bottom: tellTop(r) };
  drawCourse(r, moment);
  drawField(r, moment);
  if (option.weather === 'ame')
    for (let k = 0; k < 40; k++) r.rect((k * 53 + Math.floor(tick * 3)) % r.w, (k * 97 + Math.floor(tick * 14)) % r.h, 2, 8, 'white');
  r.rect(0, 0, r.w, 64, 'ink');
  headline(r, scene.head, 8, 'yellow', [1]);
  headline(r, scene.name, 28, 'white', [2, 1]);
  drawTell(r, scene.tell);
  if (part > PLACE_PART) drawPlace(r, moment);
}
