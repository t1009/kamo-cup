/**
 * GIF の書き出し（src/pixel/gif.ts）のテスト。書いた GIF を読み戻して、同じ絵になることを確かめる。
 */
import { describe, expect, it } from 'vitest';
import { encodeGif } from '../src/pixel/gif.ts';

/** GIF を読み戻す（確かめる用の小さな復号器）。最初のコマの色の番号を返す。 */
function decodeFirstFrame(gif: Uint8Array): { w: number; h: number; frames: number; pixels: number[] } {
  const w = gif[6]! | (gif[7]! << 8);
  const h = gif[8]! | (gif[9]! << 8);
  let p = 13 + 3 * (1 << ((gif[10]! & 7) + 1));
  let frames = 0;
  let first: number[] | null = null;
  while (gif[p] !== 0x3b) {
    if (gif[p] === 0x21) {
      p += 2;
      while (gif[p] !== 0) p += gif[p]! + 1;
      p++;
      continue;
    }
    // 画像
    p += 10;
    const minBits = gif[p++]!;
    const data: number[] = [];
    while (gif[p] !== 0) {
      const n = gif[p]!;
      for (let k = 1; k <= n; k++) data.push(gif[p + k]!);
      p += n + 1;
    }
    p++;
    frames++;
    if (!first) first = lzwDecode(data, minBits, w * h);
  }
  return { w, h, frames, pixels: first ?? [] };
}

/** GIF の LZW で縮めたデータを、色の番号の並びに戻す（count 個まで）。 */
function lzwDecode(data: number[], minBits: number, count: number): number[] {
  const clear = 1 << minBits;
  const end = clear + 1;
  let codeSize = minBits + 1;
  let dict: number[][] = [];
  const reset = () => {
    dict = Array.from({ length: clear }, (_, i) => [i]);
    dict.push([], []);
    codeSize = minBits + 1;
  };
  reset();
  const out: number[] = [];
  let bit = 0;
  let prev: number[] | null = null;
  const read = () => {
    let v = 0;
    for (let i = 0; i < codeSize; i++, bit++) v |= ((data[bit >> 3]! >> (bit & 7)) & 1) << i;
    return v;
  };
  while (out.length < count) {
    const code = read();
    if (code === clear) {
      reset();
      prev = null;
      continue;
    }
    if (code === end) break;
    let entry: number[];
    if (code < dict.length) entry = dict[code]!;
    else entry = [...prev!, prev![0]!];
    out.push(...entry);
    if (prev) dict.push([...prev, entry[0]!]);
    if (dict.length === 1 << codeSize && codeSize < 12) codeSize++;
    prev = entry;
  }
  return out;
}

describe('GIF', () => {
  it('色の番号のまま書き、読み戻すと同じ絵になる（拡大つき）', () => {
    const w = 37;
    const h = 23;
    const a = new Uint8Array(w * h).map((_, i) => (i * 7 + (i >> 5)) % 16);
    const b = new Uint8Array(w * h).fill(3);
    const pal = Array.from({ length: 16 }, (_, i) => `#${(i * 15).toString(16).padStart(2, '0')}0000`);
    const gif = encodeGif(
      w,
      h,
      pal,
      [
        { indices: a, delay: 8 },
        { indices: b, delay: 8 },
      ],
      2,
    );
    expect(String.fromCharCode(...gif.slice(0, 6))).toBe('GIF89a');
    const d = decodeFirstFrame(gif);
    expect(d.w).toBe(w * 2);
    expect(d.h).toBe(h * 2);
    expect(d.frames).toBe(2);
    // 拡大した絵の左上の 2×2 は元の1画素
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) expect(d.pixels[y * 2 * w * 2 + x * 2]).toBe(a[y * w + x]);
  });

  it('大きな絵（辞書がいっぱいになる長さ）でも壊れない', () => {
    const w = 300;
    const h = 200;
    let seed = 1;
    const a = new Uint8Array(w * h).map(() => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) % 16);
    const gif = encodeGif(w, h, Array(16).fill('#123456'), [{ indices: a, delay: 5 }]);
    expect(decodeFirstFrame(gif).pixels.slice(0, w * h)).toEqual([...a]);
  });
});
