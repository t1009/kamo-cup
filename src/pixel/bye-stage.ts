/**
 * お別れの、思い出の場面の絵（D460）。画面の上のほとんどを使い、カモを大きく出したまま、思い出のその日の景色に変わる。
 * 前は、低い絵の下に字の行が増えるだけで、「下3分の2が空っぽ」「いちばんの勝ちの行が出る時に、カモが画面にいない」と言われた。
 * 字は入れない（画面の側で重ねる）。
 */
import type { ByeView } from '../core/duckbye.ts';
import { SPRITES } from '../generated/art.ts';
import type { Frame } from '../web/duck/look.ts';
import { drawBird } from './bird.ts';
import { beatOf, crowd, drawRain, drawSun, fence, meadow, podium, sunset } from './pasture.ts';
import type { Raster } from './raster.ts';
import { drawConfetti, drawDust, wrap } from './scenery.ts';

/** お別れの1場面。joy は、カモを大きく跳ねさせるか。 */
export interface ByeShot {
  view: ByeView;
  isRainy: boolean;
  joy: boolean;
}

/** カモの絵の1辺（ドット）。 */
const BIRD = 16;
/** 惜しい負けで、すぐ前にいる勝ったカモの見た目。 */
const RIVAL_LOOK = 64;
/** 最後の場面で、歩いてくる秒・ふり返って別れを言う秒・夕日のほうへ遠ざかっていく秒。 */
const WALK_SEC = 1.6;
const LOOK_SEC = 2.6;
const GO_SEC = 3.6;
/** 最後の場面で、ふり返って立っている時刻（秒。止まった絵に使う）。 */
export const STAND_SEC = WALK_SEC + 1;

/** 絵の中の場所: 地面の上のはし・カモの足もと・カモの大きさ・カモの左のはし（まんなかに立つとき）。 */
interface Place {
  floor: number;
  foot: number;
  scale: number;
  left: number;
}
/** 場面の中で使うもの。 */
interface Canvas extends Place {
  r: Raster;
  look: number;
  seconds: number;
  joy: boolean;
  isRainy: boolean;
}

/** 絵の大きさから、場所を決める。 */
function placeOf(r: Raster): Place {
  const scale = Math.max(3, Math.min(6, Math.floor((r.h * 0.5) / BIRD)));
  return { floor: r.h - Math.round(r.h * 0.2), foot: r.h - Math.round(r.h * 0.07), scale, left: Math.round((r.w - BIRD * scale) / 2) };
}

/** 主役を描く（lift は、足もとから上げる高さ）。 */
function hero({ r, look, left, foot, scale }: Canvas, frame: Frame, { x = left, lift = 0, size = scale, flip = false } = {}): void {
  drawBird(r, { look, frame, flip }, x, foot - (BIRD - 1) * size - lift, size);
}

/** 大きな雲（heights は1つずつの高さ。大きさは2通り）。 */
function bigClouds(r: Raster, heights: readonly number[], shift: number): void {
  const cloud = SPRITES.kumo!;
  for (const [k, y] of heights.entries()) r.sprite(cloud, wrap(k * 83 - shift, r.w + 70) - 60, y, k % 2 ? 2 : 3);
}

/** デビュー: 朝の牧場。まだ小さいカモが走る。 */
function debut(at: Canvas): void {
  const { r, floor, foot, scale, seconds, isRainy } = at;
  r.rect(0, 0, r.w, r.h, isRainy ? 'stone' : 'sky');
  // 雨の日は、日を出さない（「雨なのに、太陽が出ている」）
  if (!isRainy) {
    r.rect(0, Math.round(floor * 0.7), r.w, r.h, 'cream');
    drawSun(r, r.w - 40, floor - 34, 30);
  }
  bigClouds(r, [Math.round(floor * 0.3), Math.round(floor * 0.46), Math.round(floor * 0.38)], seconds * 12);
  meadow(r, floor, 'leaf');
  const size = scale - 2;
  const x = Math.round((r.w - BIRD * size) / 2);
  hero(at, beatOf(seconds, 8) ? 'run1' : 'run2', { x, size });
  drawDust(r, x, foot, seconds);
}

/** まわる光の帯（at から四方へ。bottom は、いちばん下の行）。 */
function sunburst(r: Raster, at: { x: number; y: number }, bottom: number, seconds: number): void {
  const turn = Math.floor(seconds * 6) / 24;
  for (let y = 0; y < bottom; y++)
    for (let x = 0; x < r.w; x++) {
      const angle = Math.atan2(y - at.y, x - at.x) / Math.PI;
      if (Math.floor((angle + 1 + turn) * 8) % 2 === 0) r.rect(x, y, 1, 1, 'orange');
    }
}

/** 上の両はしから台へ集まる、2本の光。 */
function spotlights(r: Raster, floor: number): void {
  const middle = Math.round(r.w / 2);
  for (let y = 0; y < floor; y++) {
    const reach = Math.round((middle * y) / floor);
    for (const side of [-1, 1]) r.rect(middle + side * (middle - reach) - 9, y, 18, 1, 'dusk');
  }
}

/** 勝ち: 夜のスタンドと表彰台。頂点（isCrown）なら、光の帯とトロフィーと、たくさんの紙ふぶき。 */
function won(at: Canvas, isCrown: boolean): void {
  const { r, floor, foot, scale, left, seconds, joy } = at;
  const middle = Math.round(r.w / 2);
  r.rect(0, 0, r.w, r.h, 'night');
  const stand = Math.round(floor * 0.5);
  if (isCrown) spotlights(r, floor);
  // いちばんの勝ちの日は、うしろから光の帯がまわる（ほかの勝ちの日と、同じ絵だった）
  // 光は地面まで通す（スタンドの上のはしで、真横に切れていた）
  if (joy) sunburst(r, { x: middle, y: Math.round(floor * 0.6) }, floor, seconds);
  else crowd(r, stand, floor, seconds, isCrown ? 6 : 4);
  r.rect(0, floor, r.w, r.h - floor, 'leaf');
  r.rect(0, floor, r.w, 2, 'moss');
  const top = foot - 8;
  podium(r, middle, top, Math.round(BIRD * scale * 0.62));
  drawConfetti(r, r.h, seconds);
  if (isCrown) drawConfetti(r, r.h, seconds * 1.6 + 3);
  const hop = beatOf(seconds, joy ? 6 : 4);
  hero({ ...at, foot: top + 2 }, hop ? 'joy' : 'smile', { x: left, lift: hop * (joy ? 8 : 4) });
  const cup = SPRITES.trophy!;
  if (isCrown) for (const x of [6, r.w - 6 - cup.rows[0]!.length * 2]) r.sprite(cup, x, floor - cup.rows.length * 2 + 4, 2);
}

/** 惜しい負け: 夕焼けの直線（雨の日は、灰色の空）。勝ったカモが、すぐ前にいる。 */
function close(at: Canvas): void {
  const { r, floor, foot, scale, seconds, isRainy } = at;
  if (isRainy) r.rect(0, 0, r.w, r.h, 'stone');
  else sunset(r, floor, seconds, [Math.round(r.w / 2), floor - 56, 40]);
  meadow(r, floor, 'moss');
  fence(r, floor);
  const beat = beatOf(seconds, 8);
  // 勝ったカモは、少し奥に小さく、体の全部を見せる（頭だけ切れて映っていた）
  const size = scale - 2;
  drawBird(r, { look: RIVAL_LOOK, frame: beat ? 'run2' : 'run1' }, r.w - BIRD * size - 2, foot - 14 - (BIRD - 1) * size, size);
  const x = 2 + beatOf(seconds, 2) * 2;
  hero(at, beat ? 'run1' : 'run2', { x });
  drawDust(r, x, foot, seconds);
}

/** ほかの負け: 曇りの牧場で、下を向く。 */
function lost(at: Canvas): void {
  const { r, floor, seconds } = at;
  r.rect(0, 0, r.w, r.h, 'stone');
  bigClouds(
    r,
    [0.34, 0.5, 0.42].map((share) => Math.round(floor * share)),
    seconds * 3,
  );
  meadow(r, floor, 'moss');
  fence(r, floor);
  hero(at, beatOf(seconds, 1.5) ? 'droopy' : 'run1');
}

/** 最後の大舞台: 夜のスタンドの前を走りぬける。 */
function cup(at: Canvas): void {
  const { r, floor, foot, left, seconds } = at;
  r.rect(0, 0, r.w, r.h, 'night');
  crowd(r, Math.round(floor * 0.42), floor - 12, seconds, 6);
  r.rect(0, floor - 12, r.w, r.h, 'leaf');
  fence(r, floor);
  r.rect(0, floor + 2, r.w, r.h, 'wood');
  for (let k = 0; k < r.w / 6; k++)
    r.rect((((k * 37 - Math.floor(seconds * 120)) % r.w) + r.w) % r.w, floor + 6 + ((k * 11) % (r.h - floor - 8)), 7, 1, 'bark');
  drawConfetti(r, floor - 10, seconds * 0.5);
  const beat = beatOf(seconds, 8);
  hero(at, beat ? 'run1' : 'run2', { lift: beat * 2 });
  drawDust(r, left, foot, seconds);
}

/** 育っていくころ: 昼の牧場を走る。 */
function grow(at: Canvas): void {
  const { r, floor, foot, left, seconds, isRainy } = at;
  r.rect(0, 0, r.w, r.h, isRainy ? 'stone' : 'sky');
  bigClouds(
    r,
    [0.3, 0.52, 0.4, 0.6].map((share) => Math.round(floor * share)),
    seconds * 30,
  );
  meadow(r, floor, 'leaf');
  fence(r, floor);
  const beat = beatOf(seconds, 8);
  hero(at, beat ? 'run1' : 'run2', { lift: beat * 2 });
  drawDust(r, left, foot, seconds);
}

/** 夕日の道を、遠ざかっていく（絵の倍率を整数で1つずつ下げ、足もとを地平線へ近づける。D460 の5周目。「夕日の道まで来て、振り向いて終わり。去っていかない」）。gone は、どこまで行ったか（0〜1）。 */
function walkAway(at: Canvas, gone: number): void {
  const { r, floor, foot, scale, seconds } = at;
  const size = Math.max(1, Math.ceil(scale * (1 - gone)));
  const stand = Math.round(foot + (floor + 2 - foot) * gone);
  const sway = beatOf(seconds, 3) * (size > 1 ? 1 : 0);
  hero({ ...at, foot: stand }, beatOf(seconds, 6) ? 'run1' : 'run2', { x: Math.round((r.w - BIRD * size) / 2) + sway, size });
}

/** 結び: 夕日の道を歩いてきて、ふり返って笑い、夕日のほうへ歩いていく。 */
function leave(at: Canvas): void {
  const { r, floor, foot, left, scale, seconds } = at;
  const size = Math.round(r.w * 0.5);
  sunset(r, floor, seconds, [Math.round(r.w / 2), floor - Math.round(size * 0.72), size]);
  // 名前と「おつかれさま」を重ねるところは、雲のない夜空にする
  r.rect(0, 0, r.w, Math.round(floor * 0.34), 'dusk');
  meadow(r, floor, 'moss');
  // 手前から夕日へ細くなる道
  for (let y = floor; y < r.h; y++) {
    const half = 10 + Math.round(((y - floor) / (r.h - floor)) * r.w * 0.42);
    r.rect(Math.round(r.w / 2) - half, y, half * 2, 1, 'wood');
  }
  const gone = Math.min(1, seconds / WALK_SEC);
  const x = Math.round(-BIRD * scale + (left + BIRD * scale) * gone);
  if (gone < 1) {
    hero(at, beatOf(seconds, 6) ? 'run1' : 'run2', { x });
    return;
  }
  // ふり返って、ときどき羽を上げる
  const rest = seconds - WALK_SEC;
  if (rest > LOOK_SEC) {
    walkAway(at, Math.min(1, (rest - LOOK_SEC) / GO_SEC));
    return;
  }
  const wave = rest % 3 < 0.9 && beatOf(rest, 5) === 1;
  hero(at, wave ? 'joy' : 'smile', { x, flip: true, lift: wave ? 3 : 0 });
  for (const [k, side] of [-1, 1].entries()) {
    const rise = (rest * 10 + k * 12) % 26;
    if (rest % 3 < 1.4) r.sprite(SPRITES.heart!, left + (side === -1 ? -8 : BIRD * scale - 4), foot - BIRD * scale - Math.round(rise) + 12);
  }
}

/** お別れの場面を r に描く（look はカモの見た目、seconds は場面が始まってからの秒）。 */
export function drawBye(r: Raster, { view, isRainy, joy }: ByeShot, look: number, seconds: number): void {
  const at: Canvas = { r, look, seconds, joy, isRainy, ...placeOf(r) };
  const scenes: Record<ByeView, (place: Canvas) => void> = {
    debut,
    won: (place) => {
      won(place, false);
    },
    crown: (place) => {
      won(place, true);
    },
    close,
    lost,
    cup,
    grow,
    leave,
  };
  scenes[view](at);
  if (isRainy) drawRain(r, seconds);
}
