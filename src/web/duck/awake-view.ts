/**
 * 覚醒の絵（決まりの版26。D418。決まりは src/core/duckwonder.ts）: 時間が止まって目が光り、そのあとは金色の光をまとって走る。
 * race-view.ts が、裏の絵（1ドット単位）に描く。
 */
import { duckCanvas, type Frame } from './look.ts';

/** 時間を止める長さ（ミリ秒）。 */
export const AWAKE_STOP_MS = 1500;
/** 止まったあと、ゆっくり見せる長さ（tick）と、その速さの倍率。 */
export const AWAKE_SLOW = { ticks: 5, rate: 0.4 } as const;

type Context = CanvasRenderingContext2D;
/** 色の名前 → 色。 */
type Colors = Record<string, string>;
/** 描くカモと、その左上の場所。 */
interface Runner {
  look: number;
  lane: number;
  frame: Frame;
  x: number;
  y: number;
}

/** カモの絵の1辺（ドット）。 */
const DUCK = 16;
/** 止まっているあいだの出来事の時刻（0〜1）: 白く光り終わる・目が光りはじめる・全身が光る。 */
const AT = { flash: 0.06, eye: 0.12, lit: 0.42 } as const;
/** 光のふち（外側と内側の、ずらし方）。 */
const RIM_OUT = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 1],
  [-1, -1],
  [1, -1],
] as const;
const RIM_IN = [
  [-1, 0],
  [1, 0],
  [0, -1],
] as const;

const tints = new Map<string, HTMLCanvasElement>();
/** カモの形を、1色でぬりつぶした絵。 */
function tinted(d: Runner, colors: Colors, k: string): HTMLCanvasElement {
  const key = `${String(d.look)}:${String(d.lane)}:${d.frame}:${k}`;
  const hit = tints.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = DUCK;
  canvas.height = DUCK;
  const x = canvas.getContext('2d')!;
  x.drawImage(duckCanvas(d.look, d.lane, d.frame, colors), 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = colors[k]!;
  x.fillRect(0, 0, DUCK, DUCK);
  tints.set(key, canvas);
  return canvas;
}

/** 四角をぬる（場所は、いちばん近いドットに）。 */
function rect(ctx: Context, colors: Colors, k: string, [x, y, w, h]: readonly [number, number, number, number]): void {
  ctx.fillStyle = colors[k]!;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** 後ろへのびる残像と、風の線。 */
function drawTrail(ctx: Context, colors: Colors, d: Runner, t: number): void {
  const flick = Math.floor(t * 2) % 2;
  ctx.drawImage(tinted(d, colors, 'orange'), d.x - 14 - flick, d.y);
  ctx.drawImage(tinted(d, colors, 'yellow'), d.x - 7 - flick, d.y);
  for (let k = 1; k < 14; k += 2) rect(ctx, colors, 'white', [d.x - 18 - ((k * 5 + Math.floor(t * 9)) % 22), d.y + 5 + (k % 11), 5, 1]);
}

/** 金色のふち（外と内の2重）と、立ちのぼる光の粒。カモより先に描く。t はレースの時刻、trail は残像も描くか。 */
export function drawAura(ctx: Context, colors: Colors, d: Runner, t: number, trail: boolean): void {
  if (trail) drawTrail(ctx, colors, d, t);
  const [out, inner] = Math.floor(t * 2) % 2 ? (['orange', 'yellow'] as const) : (['yellow', 'white'] as const);
  for (const [x, y] of RIM_OUT) ctx.drawImage(tinted(d, colors, out), d.x + x, d.y + y);
  for (const [x, y] of RIM_IN) ctx.drawImage(tinted(d, colors, inner), d.x + x, d.y + y);
  for (let k = 0; k < 7; k++) {
    const up = (Math.floor(t * 6) + k * 5) % DUCK;
    rect(ctx, colors, k % 2 ? 'yellow' : 'white', [d.x + ((k * 5) % 17), d.y + 12 - up, 1, 2]);
  }
}

/** 光の筋（光る前は紺、光ったら金）。中心から外へ、点でのばす。 */
function drawRays(ctx: Context, colors: Colors, [cx, cy]: readonly [number, number], lit: boolean, step: number): void {
  for (let k = 0; k < 28; k++) {
    if ((k + step) % 3 === 0) continue;
    const angle = (k / 28) * Math.PI * 2 + (k % 3) * 0.07;
    const bright = k % 2 ? 'yellow' : 'orange';
    for (let r = (lit ? 17 : 24) + ((k * 7 + step * 5) % 12); r < 130; r += 2) {
      const wide = r > 60 ? 2 : 1;
      rect(ctx, colors, lit ? bright : 'night', [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, wide, wide]);
    }
  }
}

/** 目のきらり（十字）。n は大きさ。 */
function drawGlint(ctx: Context, colors: Colors, [cx, cy]: readonly [number, number], n: number): void {
  rect(ctx, colors, 'yellow', [cx - n * 2, cy, n * 4 + 1, 1]);
  rect(ctx, colors, 'yellow', [cx, cy - n, 1, n * 2 + 1]);
  rect(ctx, colors, 'white', [cx - n, cy, n * 2 + 1, 1]);
  const core = n > 3 ? 1 : 0;
  rect(ctx, colors, 'white', [cx - core, cy - core, core * 2 + 1, core * 2 + 1]);
}

/**
 * 時間が止まっているあいだの1枚（p は 0〜1）: 暗い空に光の筋、まんなかに自分のカモ、目がきらりと光る。
 * still は、動きを減らす設定の人（白く光らせず、光の筋も動かさない）。
 */
export function drawAwakening(ctx: Context, colors: Colors, size: readonly [number, number], d: Runner, p: number, still: boolean): void {
  const flash = p < AT.flash && !still;
  rect(ctx, colors, flash ? 'white' : 'ink', [0, 0, ...size]);
  if (flash) return;
  const eye = [d.x + 12, d.y + 6] as const;
  const lit = p > AT.lit;
  drawRays(ctx, colors, eye, lit, still ? 0 : Math.floor(p * 24));
  if (lit) drawAura(ctx, colors, d, still ? 0 : p * 12, false);
  ctx.drawImage(lit ? duckCanvas(d.look, d.lane, d.frame, colors) : tinted(d, colors, 'night'), d.x, d.y);
  // 目のきらりは、のびて、ちぢむ
  const reach = lit ? 6 - Math.floor((p - AT.lit) * 14) : Math.floor((p - AT.eye) * 24);
  if (reach > 0) drawGlint(ctx, colors, eye, Math.min(6, reach));
}
