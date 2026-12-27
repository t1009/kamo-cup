/**
 * 卵をタップして割る（32×32 ドット）。タップのたびにヒビが広がって揺れ、最後のひとつで殻が飛び散り、カモが飛び出す。
 */
import { SPRITES } from '../../generated/art.ts';
import { duckCanvas } from './look.ts';

export const HATCH_W = 32;
export const HATCH_H = 32;
const EGG_X = 10;
const EGG_Y = 14;
/** タップしたときに揺れる長さ（ミリ秒） */
const TAP_SHAKE_MS = 220;
/** タップの揺れの1コマ（ミリ秒） */
const TAP_SHAKE_FRAME_MS = 40;
/** まだ1回も押していない卵が、押せる物だと分かるように揺れる間隔（ミリ秒。D279） */
const IDLE_WOBBLE_EVERY_MS = 2400;
/** その揺れの長さ（ミリ秒） */
const IDLE_WOBBLE_MS = 480;
/** その揺れの1コマ（ミリ秒。タップより ゆっくり） */
const IDLE_WOBBLE_FRAME_MS = 120;

/** ヒビの画素（卵の絵の中の座標）。段階ごとに足していく。 */
const CRACKS: [number, number][][] = [
  [
    [5, 4],
    [6, 5],
    [5, 6],
  ],
  [
    [7, 6],
    [8, 7],
    [4, 7],
    [3, 8],
  ],
  [
    [9, 8],
    [2, 9],
    [6, 7],
    [10, 8],
  ],
  [
    [1, 8],
    [10, 7],
    [6, 8],
    [7, 9],
    [4, 9],
  ],
  [
    [3, 3],
    [8, 3],
    [2, 5],
    [9, 5],
  ],
];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  k: string;
}

/** 割れて飛び散る殻の色（多い順）と、びっくり卵のときの色。 */
const SHELL = ['cream', 'white', 'wood'] as const;
const GOLD_SHELL = ['yellow', 'white', 'orange'] as const;

/** 割れたときに飛び散る殻（colors は多い順の3色）。 */
const shellPieces = (colors: readonly [string, string, string]): Piece[] =>
  Array.from({ length: 24 }, (_, k) => {
    const rare = k % 2 ? colors[1] : colors[2];
    return {
      x: EGG_X + 2 + Math.random() * 8,
      y: EGG_Y + 2 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 2.4,
      vy: -1 - Math.random() * 1.4,
      life: 30 + k,
      k: k % 3 ? colors[0] : rare,
    };
  });

/** びっくり卵の、カモの後ろからのびる金色の光（t は割れてからの秒）。 */
function drawRays(put: (x: number, y: number, k: string) => void, t: number): void {
  for (let a = 0; a < 16; a++) {
    const angle = (a / 16) * Math.PI * 2 + t * 0.5;
    for (let r = 8 + ((a + Math.floor(t * 12)) % 3); r < Math.min(30, 6 + t * 60); r += 2)
      put(16 + Math.cos(angle) * r, 17 + Math.sin(angle) * r, a % 2 ? 'yellow' : 'orange');
  }
}

/**
 * 割る遊びを始める。卵の絵と、卵の下の「卵を割る」のボタン（D386）の、どちらをたたいても割れる。
 * @param taps 何回で割れるか
 * @param onTap タップのたびに（残り回数）
 * @param onHatched 割れて、カモが出たあと
 * @param sprite いま割る卵の絵の名前（巣の卵を選びなおすと変わる。D396）
 * @param wonder 割れたとき、びっくり卵か（金色の光と殻で見せ、少し長く待つ。D418）
 */
export function startHatch(
  canvas: HTMLCanvasElement,
  button: HTMLButtonElement,
  colors: Record<string, string>,
  look: number,
  taps: number,
  onTap: (left: number) => void,
  onHatched: () => void,
  sprite: () => string,
  wonder: () => boolean,
): () => void {
  const ctx = canvas.getContext('2d')!;
  canvas.width = HATCH_W;
  canvas.height = HATCH_H;
  ctx.imageSmoothingEnabled = false;
  let count = 0;
  let shakeUntil = 0;
  let broken = false;
  let gold = false;
  let brokenAt = 0;
  let raf = 0;
  let hatchTimer = 0;
  const pieces: Piece[] = [];
  // 動きを減らす設定の人には、待っているあいだの揺れを出さない
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const put = (x: number, y: number, k: string) => {
    ctx.fillStyle = colors[k]!;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  };

  const draw = (now: number) => {
    const egg = SPRITES[sprite()] ?? SPRITES.tamago!;
    // 背景は透明（画面の上の説明に重ねて置くため。D279）
    ctx.clearRect(0, 0, HATCH_W, HATCH_H);
    // 巣（わら）
    for (let x = 6; x < 26; x++) put(x, 27 + ((x * 7) % 3 === 0 ? 1 : 0), x % 3 ? 'wood' : 'bark');
    for (let x = 8; x < 24; x++) put(x, 28, 'bark');
    if (!broken) {
      const idle = count === 0 && !still && now % IDLE_WOBBLE_EVERY_MS < IDLE_WOBBLE_MS;
      const shake = now < shakeUntil ? (Math.floor(now / TAP_SHAKE_FRAME_MS) % 2 ? 1 : -1) : idle ? (Math.floor(now / IDLE_WOBBLE_FRAME_MS) % 2 ? 1 : -1) : 0;
      const ox = EGG_X + shake;
      egg.rows.forEach((row, y) =>
        Array.from(row).forEach((ch, x) => {
          const k = egg.legend[ch];
          if (k) put(ox + x, EGG_Y + y, k);
        }),
      );
      for (let s = 0; s < Math.min(count, CRACKS.length); s++) for (const [x, y] of CRACKS[s]!) put(ox + x, EGG_Y + y, 'ink');
    } else {
      // 下半分の殻と、飛び出したカモ
      const t = (now - brokenAt) / 1000;
      if (gold) drawRays(put, still ? 1 : t);
      const hop = Math.max(0, Math.sin(Math.min(1, t * 2.2) * Math.PI) * 6);
      ctx.drawImage(duckCanvas(look, 0, 'run1', colors), 8, Math.round(10 - hop));
      egg.rows.forEach((row, y) => {
        if (y < 8) return;
        Array.from(row).forEach((ch, x) => {
          const k = egg.legend[ch];
          if (k) put(EGG_X + x, EGG_Y + y, k);
        });
        if (y === 8) for (let x = 1; x < 11; x += 2) put(EGG_X + x, EGG_Y + y, 'night');
      });
    }
    for (let k = pieces.length - 1; k >= 0; k--) {
      const p = pieces[k]!;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.life--;
      if (p.life <= 0) pieces.splice(k, 1);
      else put(p.x, p.y, p.k);
    }
    raf = requestAnimationFrame(draw);
  };

  const tap = () => {
    if (broken) return;
    count++;
    button.classList.add('tapped');
    const now = performance.now();
    shakeUntil = now + TAP_SHAKE_MS;
    // 小さな殻のかけら
    for (let k = 0; k < 3; k++)
      pieces.push({ x: EGG_X + 6, y: EGG_Y + 4, vx: (Math.random() - 0.5) * 1.2, vy: -0.6 - Math.random() * 0.5, life: 14, k: 'cream' });
    if (count >= taps) {
      broken = true;
      gold = wonder();
      brokenAt = now;
      button.classList.remove('now');
      pieces.push(...shellPieces(gold ? GOLD_SHELL : SHELL));
      canvas.removeEventListener('click', tap);
      button.removeEventListener('click', tap);
      onTap(0);
      hatchTimer = window.setTimeout(onHatched, gold ? 2600 : 1300);
      return;
    }
    onTap(taps - count);
  };
  canvas.addEventListener('click', tap);
  button.addEventListener('click', tap);
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(hatchTimer);
    canvas.removeEventListener('click', tap);
    button.removeEventListener('click', tap);
  };
}
