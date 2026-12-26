/**
 * レースの乱数（同じ種から、何か月たっても同じレースを再現する。計算は変えない。docs/libraries.md の「自分で書いてよいもの」）。
 * duckrace.ts から読むので、ここからは読み込まない。
 */

/**
 * かき混ぜの定数（ハッシュと乱数。値に意味はなく、変えると結果がすべて変わる）。
 * - MULBERRY32: 乱数 mulberry32 の足す数・シフトの幅・or する数と、0〜1 にする割る数（2^32）
 * - FNV1A: 文字列のハッシュ FNV-1a（32ビット）の初めの値とかける素数
 */
const MULBERRY32 = { inc: 0x6d2b79f5, shift1: 15, shift2: 7, or2: 61, shift3: 14, range: 4_294_967_296 } as const;
const FNV1A = { offset: 0x811c9dc5, prime: 0x01000193 } as const;

/** 乱数（mulberry32）。同じ種なら同じ並び。 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + MULBERRY32.inc) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> MULBERRY32.shift1), t | 1);
    t ^= t + Math.imul(t ^ (t >>> MULBERRY32.shift2), t | MULBERRY32.or2);
    return ((t ^ (t >>> MULBERRY32.shift3)) >>> 0) / MULBERRY32.range;
  };
}

/** 文字列から種を作る（FNV-1a）。 */
export function hashSeed(s: string): number {
  let h: number = FNV1A.offset;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, FNV1A.prime);
  }
  return h >>> 0;
}
