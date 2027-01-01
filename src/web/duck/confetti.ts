/**
 * レースの絵の粒と、ゴールの紙ふぶき（D460 で race-view.ts から分けた）。毎回同じ散り方にする（でたらめな数を使わない）。
 */

/** 粒（水しぶき・羽・土ぼこり・紙吹雪）。x は世界の座標。 */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

/**
 * 2つの数をまぜる掛け算とずらしの数（よく散る決まった値）と、32ビットの数を 0〜1 にする割り算。
 * 1つの入れ物（{ x, y, … }）にまとめない: 1コマに何千回も呼ぶので、まとめるとレースの絵がおよそ3倍重くなった（D460）。
 */
const MIX_X = 374_761_393;
const MIX_Y = 668_265_263;
const MIX_AGAIN = 1_274_126_177;
const SHIFT = 13;
const SHIFT_LAST = 16;
const UINT32 = 4_294_967_296;
/** 決まった並びで散らす（0〜1。毎回同じ景色にする）。 */
export function hash2(x: number, y: number): number {
  let h = (x * MIX_X + y * MIX_Y) >>> 0;
  h = Math.imul(h ^ (h >>> SHIFT), MIX_AGAIN);
  return ((h ^ (h >>> SHIFT_LAST)) >>> 0) / UINT32;
}

/** 散らすところ: 勝ったカモのまわり（x・y）か、画面いっぱい（left・width・height）。 */
type Spot = { x: number; y: number } | { left: number; width: number; height: number };
/** 紙ふぶきの色。 */
const COLORS = ['red', 'yellow', 'white', 'rose', 'sky'];
/** 勝ったカモのまわりに散らす数と、幅・高さ（ドット）。 */
const NEAR = { count: 40, wide: 30, high: 10 } as const;
/** 画面いっぱいに散らす数と、絵の高さのどこまで（割合）。 */
const WIDE = { count: 140, share: 0.6 } as const;
/** 横と上へ飛ぶ速さ（1コマのドット）と、消えるまでのコマ数。 */
const FLY = { side: 1.4, up: 0.4, life: 40 } as const;
/** 1つずつの散り方を決める番号（横の場所・たての場所・横の速さ・上の速さ）。 */
const SALT = { x: 30, y: 31, side: 32, up: 33 } as const;
/** 幅のまんなかにする。 */
const HALF = 0.5;

/** ゴールの紙ふぶきの粒。自分のカモが勝ったときは、画面いっぱいに（「勝ったのに、画面が祝ってくれない」）。 */
export function goalConfetti(spot: Spot): Particle[] {
  const isWide = 'left' in spot;
  return Array.from({ length: isWide ? WIDE.count : NEAR.count }, (_, k): Particle => {
    const [across, down] = [hash2(k, SALT.x), hash2(k, SALT.y)];
    return {
      x: isWide ? spot.left + across * spot.width : spot.x + (across - HALF) * NEAR.wide,
      y: isWide ? down * spot.height * WIDE.share : spot.y + down * NEAR.high,
      vx: (hash2(k, SALT.side) - HALF) * FLY.side,
      vy: -FLY.up - hash2(k, SALT.up),
      life: FLY.life + k,
      color: COLORS[k % COLORS.length]!,
    };
  });
}
