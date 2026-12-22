/**
 * 調教とエサやりの短いアニメ（96×64 ドット、約1.5秒。タップで飛ばせる）。
 * 走りこみ・泳ぎこみ・飛びこみ・ひと休み、パン・小魚・青菜を食べる様子と、好物ならハート。
 */
import type { Food, FoodMood, Training } from '../../core/duckrace.ts';
import { SPRITES } from '../../generated/art.ts';
import { duckCanvas, type Frame } from './look.ts';

export const MINI_W = 96;
export const MINI_H = 64;
const DURATION = 1500;

/** mate は、併せ鴨の先輩のカモの見た目（D388）。 */
export type MiniKind = { type: 'train'; t: Training; mate?: number } | { type: 'food'; f: Food; mood: FoodMood };

/** アニメを流す。終わるか、タップされたら onDone。 */
export function playMini(canvas: HTMLCanvasElement, kind: MiniKind, look: number, colors: Record<string, string>, onDone: () => void): () => void {
  const ctx = canvas.getContext('2d')!;
  canvas.width = MINI_W;
  canvas.height = MINI_H;
  ctx.imageSmoothingEnabled = false;
  const start = performance.now();
  let raf = 0;
  let done = false;
  const put = (x: number, y: number, k: string) => {
    ctx.fillStyle = colors[k]!;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const rect = (x: number, y: number, w: number, h: number, k: string) => {
    ctx.fillStyle = colors[k]!;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const sprite = (id: string, x: number, y: number) => {
    const s = SPRITES[id];
    if (!s) return;
    s.rows.forEach((row, yy) =>
      Array.from(row).forEach((ch, xx) => {
        const k = s.legend[ch];
        if (k) put(x + xx, y + yy, k);
      }),
    );
  };
  const duck = (frame: Frame, x: number, y: number, scale = 2, flip = false, who = look) => {
    if (!flip) {
      ctx.drawImage(duckCanvas(who, 0, frame, colors), Math.round(x), Math.round(y), 16 * scale, 16 * scale);
      return;
    }
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(duckCanvas(look, 0, frame, colors), -Math.round(x) - 16 * scale, Math.round(y), 16 * scale, 16 * scale);
    ctx.restore();
  };
  const heart = (x: number, y: number) => {
    ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'].forEach((row, yy) => Array.from(row).forEach((c, xx) => c === 'r' && put(x + xx, y + yy, 'red')));
  };

  const draw = (now: number) => {
    const ms = Math.max(0, now - start); // 最初のコマの時刻が start より前になることがある
    const t = ms / 1000;
    const beat = Math.floor(t * 6) % 2;
    if (kind.type === 'train') {
      // 併せ鴨（D388）: 先輩と並んで、抜きつ抜かれつ（自分は左に寄り、2羽の前後が入れかわる）
      const { mate } = kind;
      const mine = mate === undefined ? 30 : 12 + Math.round(Math.sin(t * 5) * 6);
      const rival = 54 - Math.round(Math.sin(t * 5) * 6);
      if (kind.t === 'run') {
        rect(0, 0, MINI_W, MINI_H, 'sky');
        rect(0, 40, MINI_W, 24, 'wood');
        for (let x = 0; x < MINI_W; x += 12) rect(((x - t * 60) % MINI_W) + (x - t * 60 < 0 ? MINI_W : 0), 50, 6, 1, 'bark');
        if (mate !== undefined) duck(beat ? 'run2' : 'run1', rival, 6, 2, false, mate);
        duck(beat ? 'run1' : 'run2', mine, 12);
        for (let k = 0; k < 4; k++) put(mine - 2 - ((t * 40 + k * 7) % 20), 42 + (k % 2), 'stone');
      } else if (kind.t === 'swim') {
        rect(0, 0, MINI_W, MINI_H, 'sky');
        rect(0, 34, MINI_W, 30, 'sea');
        for (let k = 0; k < 18; k++) put((k * 13 - t * 30 + MINI_W * 4) % MINI_W, 38 + ((k * 5) % 24), 'sky');
        if (mate !== undefined) duck(beat ? 'swim2' : 'swim1', rival, 3 - beat, 2, false, mate);
        duck(beat ? 'swim1' : 'swim2', mine, 8 + beat);
      } else if (kind.t === 'fly') {
        rect(0, 0, MINI_W, MINI_H, 'sky');
        rect(0, 54, MINI_W, 10, 'moss');
        sprite('kumo', (70 - t * 20) % MINI_W, 8);
        const h = Math.abs(Math.sin(t * 3)) * 16;
        if (mate !== undefined) duck(beat ? 'fly2' : 'fly1', rival, 6 + h, 2, false, mate);
        duck(beat ? 'fly1' : 'fly2', mine, 22 - h);
      } else if (kind.t === 'fureai') {
        // ふれあう（D196）: 夕方の水べ。カモがよちよち近づいて、ハートがふわっと上がる
        rect(0, 0, MINI_W, MINI_H, 'rose');
        rect(0, 40, MINI_W, 24, 'leaf');
        rect(0, 52, MINI_W, 12, 'sea');
        for (let k = 0; k < 6; k++) put((k * 17 - t * 8 + MINI_W * 4) % MINI_W, 56 + (k % 3) * 2, 'sky');
        duck(t > 1.2 ? 'joy' : beat ? 'run1' : 'run2', Math.min(30, 8 + t * 20), 12);
        if (t > 0.8) heart(64, 24 - ((t * 10) % 14));
        if (t > 1.4) heart(74, 30 - ((t * 8) % 14));
      } else {
        rect(0, 0, MINI_W, MINI_H, 'night');
        rect(0, 44, MINI_W, 20, 'dusk');
        sprite('tsuki', 76, 6);
        duck('swim1', 30, 18);
        sprite('zzz', 62, 12 - (Math.floor(t * 2) % 2) * 2);
      }
    } else {
      rect(0, 0, MINI_W, MINI_H, 'cream');
      rect(0, 46, MINI_W, 18, 'wood');
      const sulk = kind.mood === 'sulk' && t > 0.7;
      // 好物なら最後に喜び、すねたら、しょんぼりしてそっぽを向く
      const f: Frame = kind.mood === 'love' && t > 0.9 ? 'joy' : sulk ? 'sad' : beat && t > 0.6 ? 'run2' : 'run1';
      duck(f, 16, 14, 2, sulk);
      // エサが落ちてきて、くちばしの前へ
      const fy = Math.min(42, 4 + t * 70);
      const fx = 52;
      if (t < 0.9) {
        if (kind.f === 'pan') {
          rect(fx, fy, 5, 4, 'wood');
          rect(fx + 1, fy + 1, 3, 2, 'cream');
        } else if (kind.f === 'sakana') {
          rect(fx, fy + 1, 5, 2, 'sky');
          put(fx + 5, fy, 'sky');
          put(fx + 5, fy + 3, 'sky');
          put(fx + 1, fy + 1, 'ink');
        } else if (kind.f === 'aona') {
          rect(fx, fy, 4, 3, 'leaf');
          put(fx + 4, fy + 1, 'moss');
        } else if (kind.f === 'cider') {
          // びん（泡つき）
          rect(fx + 1, fy, 2, 1, 'stone');
          rect(fx, fy + 1, 4, 5, 'sky');
          put(fx + 1, fy + 2, 'white');
          put(fx + 2, fy + 4, 'white');
        } else if (kind.f === 'okayu') {
          // おわん
          rect(fx, fy + 1, 6, 1, 'white');
          rect(fx, fy + 2, 6, 2, 'red');
          rect(fx + 1, fy + 4, 4, 1, 'red');
        } else if (kind.f === 'cake') {
          // いちごのケーキ
          put(fx + 2, fy, 'red');
          rect(fx, fy + 1, 5, 1, 'white');
          rect(fx, fy + 2, 5, 2, 'cream');
          rect(fx, fy + 3, 5, 1, 'rose');
        } else if (kind.f === 'donguri') {
          // どんぐり（ぼうしつき。D242）
          rect(fx + 1, fy, 3, 1, 'bark');
          rect(fx, fy + 1, 5, 1, 'bark');
          rect(fx + 1, fy + 2, 3, 2, 'wood');
          put(fx + 2, fy + 4, 'wood');
        } else if (kind.f === 'hachimitsu') {
          // はちみつ湯のカップ（湯気つき）
          put(fx + 1, fy, 'stone');
          rect(fx, fy + 1, 4, 4, 'white');
          rect(fx + 1, fy + 2, 2, 2, 'yellow');
          put(fx + 4, fy + 2, 'white');
        } else if (kind.f === 'koori') {
          // 氷のかけら（光る角）
          rect(fx, fy, 4, 4, 'sky');
          put(fx + 1, fy + 1, 'white');
          put(fx + 3, fy, 'white');
        } else if (kind.f === 'kinomi') {
          // 赤い木の実（葉つき）
          put(fx + 2, fy, 'leaf');
          rect(fx, fy + 1, 2, 2, 'red');
          rect(fx + 3, fy + 2, 2, 2, 'red');
        } else if (kind.f === 'gochiso') {
          // 金のお皿に、ごちそう
          rect(fx + 1, fy, 3, 2, 'orange');
          put(fx + 2, fy, 'red');
          rect(fx, fy + 2, 6, 1, 'yellow');
        } else {
          // プロテインのカップ
          rect(fx, fy, 4, 1, 'white');
          rect(fx, fy + 1, 4, 4, 'stone');
          put(fx + 1, fy + 2, 'white');
        }
      } else {
        if (kind.mood === 'sulk') {
          // そっぽを向いて、エサは残ったまま。「ぷい」の線
          rect(
            fx,
            42,
            5,
            3,
            kind.f === 'aona'
              ? 'leaf'
              : kind.f === 'sakana' || kind.f === 'cider' || kind.f === 'koori'
                ? 'sky'
                : kind.f === 'pan' || kind.f === 'donguri'
                  ? 'wood'
                  : kind.f === 'kinomi'
                    ? 'red'
                    : 'stone',
          );
          for (let k = 0; k < 3; k++) rect(8 - k * 3, 10 + k * 4, 2, 1, 'ink');
        } else {
          // もぐもぐ
          for (let k = 0; k < 3; k++) if (Math.floor(t * 8 + k) % 2) put(50 + k * 3, 30, 'stone');
          if (kind.mood === 'love') for (let k = 0; k < 3; k++) heart(52 + k * 10, 20 - (((t - 0.9) * 30 + k * 6) % 20));
        }
      }
    }
    if (ms < DURATION && !done) raf = requestAnimationFrame(draw);
    else finish();
  };
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    canvas.removeEventListener('click', finish);
    onDone();
  };
  canvas.addEventListener('click', finish);
  raf = requestAnimationFrame(draw);
  return finish;
}
