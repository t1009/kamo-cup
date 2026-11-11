/**
 * カモのレースを canvas で再生する（中継の絵）。192×112 ドットに描き、表示は整数倍に拡大する。
 * 陸・水・空の3つの景色、先頭を追うカメラ、水しぶき・羽・土ぼこり、くせの演出（zzz・パンくず・まいご）、
 * ゴール前のスロー、僅差の写真判定。
 */
import type { Entrant, RaceEvent, RaceResult } from '../../core/duckrace.ts';
import { RACE_LEN, SECTION_LEN, TICKS_PER_SEC } from '../../core/duckrace.ts';
import { SPRITES } from '../../generated/art.ts';
import { LANE_COLOR, duckCanvas, type Frame } from './look.ts';

export const VIEW_W = 192;
export const VIEW_H = 112;
const LANE_TOP = 16;
const LANE_H = 16;
/** 1区間の長さあたりのドット数。 */
const PX = 4;
const START_X = 40;
const FINISH_X = START_X + RACE_LEN * PX;

/** 粒（水しぶき・羽・土ぼこり）。x は世界の座標。 */
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

export interface PlayOptions {
  canvas: HTMLCanvasElement;
  field: readonly Entrant[];
  result: RaceResult;
  colors: Record<string, string>;
  /** 再生の速さ（1 = 実時間）。 */
  speed?: () => number;
  onOrder?: (order: number[], leaderPos: number) => void;
  onEvent?: (e: RaceEvent) => void;
  onPhoto?: (on: boolean) => void;
  onEnd?: () => void;
}

/** 決まった並びで散らす（毎回同じ景色にする）。 */
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 再生を始める。止めるには返り値の stop()。 */
export function playRace(o: PlayOptions): { stop: () => void } {
  const ctx = o.canvas.getContext('2d')!;
  o.canvas.width = VIEW_W;
  o.canvas.height = VIEW_H;
  ctx.imageSmoothingEnabled = false;
  const C = o.colors;
  const { track, finish, events, effects } = o.result;
  const n = o.field.length;
  const lastTick = track.length - 1;
  const firstFinish = Math.min(...finish);
  const sorted = [...finish].sort((a, b) => a - b);
  const photo = sorted[1]! - sorted[0]! < 0.6;
  const particles: Particle[] = [];
  const crossed = o.field.map(() => [false, false]);
  let tick = 0;
  let cam = 0;
  let evIdx = 0;
  let last = performance.now();
  let raf = 0;
  let pausedUntil = 0;
  let photoShown = false;
  let ended = false;
  let dustClock = 0;
  let confetti = false;

  /** その時点の位置（ゴールしたあとも少し進ませる）。 */
  const posAt = (i: number, t: number): number => {
    const f = finish[i]!;
    if (t > f) return RACE_LEN + (t - f) * 1.1;
    const t0 = Math.min(lastTick, Math.floor(t));
    const t1 = Math.min(lastTick, t0 + 1);
    const a = track[t0]![i]!;
    const b = track[t1]![i]!;
    return Math.min(RACE_LEN, a + (b - a) * (t - t0));
  };

  const put = (x: number, y: number, k: string) => {
    ctx.fillStyle = C[k]!;
    ctx.fillRect(x, y, 1, 1);
  };
  const rect = (x: number, y: number, w: number, h: number, k: string) => {
    ctx.fillStyle = C[k]!;
    ctx.fillRect(x, y, w, h);
  };

  /** 景色（1列ずつ）。 */
  const drawWorld = (t: number) => {
    for (let sx = 0; sx < VIEW_W; sx++) {
      const wx = Math.round(cam) + sx;
      const p = (wx - START_X) / PX;
      if (p < SECTION_LEN) {
        // 陸: 空・遠くの丘・柵・土の走路
        rect(sx, 0, 1, 16, 'sky');
        const hill = 5 + Math.round(3 * Math.sin((cam * 0.3 + sx) / 11) + 2 * Math.sin((cam * 0.3 + sx) / 4.3));
        rect(sx, 16 - hill, 1, hill, 'moss');
        if (hash2(Math.floor((cam * 0.3 + sx) / 3), 1) > 0.86) put(sx, 16 - hill - 1, 'leaf');
        rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, 'wood');
        // 柵の向こうの観客（頭が並ぶ。ときどき跳ねる）
        const cx = Math.floor(wx / 3);
        if (hash2(cx, 5) > 0.35) {
          const hop = hash2(cx, 6) > 0.8 && Math.floor(t / 4 + cx) % 2 === 0 ? 1 : 0;
          const head = ['rose', 'cream', 'yellow', 'white', 'orange', 'stone'][Math.floor(hash2(cx, 7) * 6)]!;
          if (wx % 3 !== 2) {
            put(sx, LANE_TOP - 7 - hop, head);
            put(sx, LANE_TOP - 6 - hop, ['red', 'sea', 'moss', 'night', 'orange'][Math.floor(hash2(cx, 8) * 5)]!);
          }
        }
        if (wx % 8 === 0) rect(sx, LANE_TOP - 4, 1, 4, 'bark');
        put(sx, LANE_TOP - 3, 'bark');
        for (let k = 1; k < 6; k++) put(sx, LANE_TOP + k * LANE_H, 'bark');
        for (let y = LANE_TOP + 1; y < VIEW_H; y += 3) if (hash2(wx, y) > 0.93) put(sx, y, 'bark');
        if (Math.abs(wx - START_X) < 1) rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, 'white');
      } else if (p < SECTION_LEN * 2) {
        // 水: 空・葦・池・コースロープの浮き
        rect(sx, 0, 1, 16, 'sky');
        const rx = Math.floor(cam * 0.6 + sx);
        const reed = hash2(rx, 2);
        if (reed > 0.55) rect(sx, 16 - Math.floor(3 + reed * 8), 1, Math.floor(3 + reed * 8), reed > 0.8 ? 'leaf' : 'moss');
        rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, 'sea');
        for (let y = LANE_TOP + 2; y < VIEW_H; y += 2) if ((wx + y * 5 + Math.floor(t * 3)) % 23 === 0) put(sx, y, 'sky');
        for (let k = 1; k < 6; k++) put(sx, LANE_TOP + k * LANE_H, (wx >> 2) % 2 ? 'red' : 'white');
        // 蓮の葉（枠の端のほうにだけ浮かべる）
        for (let k = 0; k < 6; k++) {
          const lx = Math.floor(wx / 9);
          if (hash2(lx, 20 + k) > 0.9) {
            const off = wx % 9;
            if (off < 5) put(sx, LANE_TOP + k * LANE_H + 13 + (off === 0 || off === 4 ? 1 : 0), off === 2 ? 'moss' : 'leaf');
            if (off > 0 && off < 4) put(sx, LANE_TOP + k * LANE_H + 14, 'leaf');
          }
        }
        if (p < SECTION_LEN + 0.75) rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, 'cream');
      } else {
        // 空: 上は濃い空、雲、白い点線
        rect(sx, 0, 1, VIEW_H, 'sky');
        rect(sx, 0, 1, 6, 'sea');
        for (let k = 1; k < 6; k++) if (wx % 6 < 2) put(sx, LANE_TOP + k * LANE_H, 'white');
        if (p < SECTION_LEN * 2 + 0.75) for (let y = LANE_TOP; y < VIEW_H; y += 2) put(sx, y, 'white');
      }
      // ゴール（市松模様）
      if (wx >= FINISH_X && wx < FINISH_X + 3) {
        for (let y = LANE_TOP; y < VIEW_H; y += 2) put(sx, y + (((wx - FINISH_X) % 2) ? 1 : 0), 'ink');
        for (let y = LANE_TOP; y < VIEW_H; y += 2) put(sx, y + (((wx - FINISH_X) % 2) ? 0 : 1), 'white');
      }
      if (wx === FINISH_X + 1) rect(sx, 0, 1, LANE_TOP, 'ink');
    }
    // 空の区間の雲（ゆっくり流れる）
    const kumo = SPRITES.kumo;
    if (kumo) {
      for (let c = 0; c < 14; c++) {
        const wx = START_X + SECTION_LEN * 2 * PX + c * 41 + Math.floor(hash2(c, 9) * 20);
        // 地面より遅く流す（奥にあるように見せる）
        const skyCam = START_X + SECTION_LEN * 2 * PX - 128;
        const sx = Math.round(wx - cam + (cam - skyCam) * 0.35);
        const y = LANE_TOP + Math.floor(hash2(c, 3) * (VIEW_H - LANE_TOP - 8));
        const under = (Math.round(cam) + sx - START_X) / PX;
        if (sx > -20 && sx < VIEW_W && under > SECTION_LEN * 2 + 2) drawSprite(kumo, sx, y);
      }
    }
    // 空の区間の太陽（画面に止まって見える＝とても遠い）
    const taiyou = SPRITES.taiyou;
    const skyStart = START_X + SECTION_LEN * 2 * PX;
    if (taiyou && cam + VIEW_W > skyStart + 40) drawSprite(taiyou, Math.max(VIEW_W - 20, Math.round(skyStart + 140 - cam)), 2);
    // ゴールの旗
    const fx = FINISH_X + 1 - Math.round(cam);
    if (fx > -6 && fx < VIEW_W) {
      rect(fx + 1, 1, 5, 4, 'red');
      rect(fx + 1, 3, 5, 1, 'white');
    }
  };

  const drawSprite = (s: { legend: Record<string, string | null>; rows: string[] }, x: number, y: number) => {
    s.rows.forEach((row, yy) => [...row].forEach((ch, xx) => {
      const k = s.legend[ch];
      if (k) put(x + xx, y + yy, k);
    }));
  };

  /** 小さな「？」（3×5）。 */
  const question = (x: number, y: number) => {
    const g = ['111', '001', '010', '000', '010'];
    g.forEach((row, yy) => [...row].forEach((b, xx) => b === '1' && put(x + xx, y + yy, 'white')));
  };

  const drawDucks = (t: number) => {
    const ps = o.field.map((_, i) => posAt(i, t));
    // 手前（下の枠）ほどあとに描く
    for (let i = 0; i < n; i++) {
      const e = o.field[i]!;
      const p = ps[i]!;
      const x = Math.round(START_X + p * PX - cam) - 14;
      let y = LANE_TOP + (e.lane - 1) * LANE_H - 1;
      const sec = p < SECTION_LEN ? 'run' : p < SECTION_LEN * 2 ? 'swim' : 'fly';
      const beat = Math.floor(t * (sec === 'fly' ? 4 : sec === 'run' ? 3 : 1.5) + i) % 2;
      const frame = `${sec}${beat + 1}` as Frame;
      if (sec === 'swim') y += 2;
      if (sec === 'fly') y += beat ? -1 : 0;
      ctx.drawImage(duckCanvas(e.look, e.lane, frame, C), x, y);
      // 区間の境目の水しぶき・羽
      for (let s = 0; s < 2; s++) {
        if (!crossed[i]![s] && p >= SECTION_LEN * (s + 1)) {
          crossed[i]![s] = true;
          for (let k = 0; k < (s === 0 ? 10 : 6); k++) {
            particles.push({
              x: x + 10 + cam, y: y + 12, vx: (hash2(i * 7 + k, s) - 0.6) * 1.6, vy: -0.6 - hash2(k, i) * 1.4, life: 18 + k,
              color: s === 0 ? (k % 3 ? 'white' : 'sky') : (k % 2 ? 'white' : 'cream'),
            });
          }
        }
      }
      if (sec === 'run' && p > 1 && p < SECTION_LEN - 2 && dustClock % 4 === i % 4) {
        particles.push({ x: x + 2 + cam, y: y + 14, vx: -0.4, vy: -0.15, life: 10, color: 'stone' });
      }
      // くせの演出
      for (const ef of effects) {
        if (ef.i !== i || t < ef.from || t > ef.to) continue;
        if (ef.kind === 'zzz' && SPRITES.zzz) drawSprite(SPRITES.zzz, x + 12, y - 4 - (Math.floor(t * 2) % 2));
        if (ef.kind === 'pan') {
          rect(x + 17, y + 11, 2, 2, 'cream');
          put(x + 19, y + 12, 'wood');
          put(x + 16, y + 13, 'wood');
        }
        if (ef.kind === 'maigo') question(x + 6 + (Math.floor(t * 3) % 3) - 1, y + 1);
      }
    }
    // 画面の左に外れたカモは、枠の色の矢印で知らせる
    for (let i = 0; i < n; i++) {
      const x = Math.round(START_X + ps[i]! * PX - cam) - 14;
      if (x > -12) continue;
      const e = o.field[i]!;
      const y = LANE_TOP + (e.lane - 1) * LANE_H + 4;
      const col = LANE_COLOR[e.lane - 1]!;
      for (let k = 0; k < 4; k++) rect(1 + k, y + 3 - k, 1, k * 2 + 1, col);
      rect(0, y - 1, 6, 1, 'ink');
      rect(0, y + 7, 6, 1, 'ink');
      if (e.isPlayer && Math.floor(t * 2) % 2 === 0) rect(6, y + 1, 1, 5, 'white');
    }
    return ps;
  };

  const drawParticles = () => {
    for (let k = particles.length - 1; k >= 0; k--) {
      const q = particles[k]!;
      q.x += q.vx;
      q.y += q.vy;
      q.vy += 0.12;
      q.life--;
      if (q.life <= 0) {
        particles.splice(k, 1);
        continue;
      }
      put(Math.round(q.x - cam), Math.round(q.y), q.color);
    }
  };

  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (now >= pausedUntil) {
      const leaderP = Math.max(...o.field.map((_, i) => posAt(i, tick)));
      // ゴール前はスロー
      const slow = leaderP > RACE_LEN - 22 && tick < firstFinish + 0.5 ? 0.45 : 1;
      tick += dt * TICKS_PER_SEC * (o.speed?.() ?? 1) * slow;
      if (photo && !photoShown && tick >= firstFinish) {
        photoShown = true;
        tick = firstFinish;
        pausedUntil = now + 1600;
        o.onPhoto?.(true);
        setTimeout(() => o.onPhoto?.(false), 1600);
      }
    }
    const ps = o.field.map((_, i) => posAt(i, tick));
    const leaderP = Math.max(...ps);
    const target = Math.max(0, Math.min(FINISH_X + 60 - VIEW_W, START_X + leaderP * PX - 128));
    cam += (target - cam) * 0.2;
    dustClock++;
    drawWorld(tick);
    drawDucks(tick);
    if (!confetti && tick >= firstFinish) {
      confetti = true;
      for (let k = 0; k < 40; k++) {
        particles.push({ x: FINISH_X + (hash2(k, 30) - 0.5) * 30, y: 2 + hash2(k, 31) * 10, vx: (hash2(k, 32) - 0.5) * 1.4, vy: -0.4 - hash2(k, 33), life: 40 + k,
          color: ['red', 'yellow', 'white', 'rose', 'sky'][k % 5]! });
      }
    }
    drawParticles();
    const order = [...ps.keys()].sort((a, b) => {
      const fa = finish[a]! <= tick ? finish[a]! : Infinity;
      const fb = finish[b]! <= tick ? finish[b]! : Infinity;
      if (fa !== fb) return fa - fb;
      return ps[b]! - ps[a]!;
    });
    o.onOrder?.(order, leaderP);
    while (evIdx < events.length && events[evIdx]!.tick <= tick) o.onEvent?.(events[evIdx++]!);
    if (!ended && tick >= Math.max(...finish) + 6) {
      ended = true;
      o.onEnd?.();
    }
    if (!ended || tick < Math.max(...finish) + 30) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(raf) };
}
