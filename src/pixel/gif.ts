/**
 * アニメーション GIF を作る（パレットの16色そのまま。ドット絵なので色を落とさない）。
 * レースの様子を短い動画にして、確認やシェアに使う。外部の道具（ffmpeg など）はいらない。
 */

/** 1コマ（色の番号の並び。幅×高さ）。 */
export interface GifFrame {
  indices: Uint8Array;
  /** このコマを出しておく時間（1/100秒）。 */
  delay: number;
}

/**
 * GIF を作る。
 * @param palette 色（#rrggbb）を16個まで
 * @param scale 整数倍に拡大する
 */
export function encodeGif(width: number, height: number, palette: readonly string[], frames: readonly GifFrame[], scale = 1): Uint8Array {
  const out: number[] = [];
  const W = width * scale;
  const H = height * scale;
  const u16 = (v: number) => out.push(v & 255, (v >> 8) & 255);
  const bits = 4; // 16色
  const size = 1 << bits;
  // ヘッダーと画面の情報（全体の色表あり）
  for (const ch of 'GIF89a') out.push(ch.charCodeAt(0));
  u16(W);
  u16(H);
  out.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let i = 0; i < size; i++) {
    const hex = palette[i] ?? '#000000';
    out.push(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
  }
  // くり返し再生（NETSCAPE2.0）
  out.push(0x21, 0xff, 0x0b);
  for (const ch of 'NETSCAPE2.0') out.push(ch.charCodeAt(0));
  out.push(0x03, 0x01, 0x00, 0x00, 0x00);
  for (const f of frames) {
    // コマの時間
    out.push(0x21, 0xf9, 0x04, 0x00);
    u16(f.delay);
    out.push(0x00, 0x00);
    // 画像の位置と大きさ
    out.push(0x2c);
    u16(0);
    u16(0);
    u16(W);
    u16(H);
    out.push(0x00);
    const pixels = scale === 1 ? f.indices : upscale(f.indices, width, height, scale);
    out.push(bits);
    const data = lzw(pixels, bits);
    for (let i = 0; i < data.length; i += 255) {
      const n = Math.min(255, data.length - i);
      out.push(n);
      for (let k = 0; k < n; k++) out.push(data[i + k]!);
    }
    out.push(0x00);
  }
  out.push(0x3b);
  return Uint8Array.from(out);
}

/** 画素を s 倍に拡大する（1画素を s×s の同じ色で埋める。整数倍なのでぼやけない）。 */
function upscale(src: Uint8Array, w: number, h: number, s: number): Uint8Array {
  const out = new Uint8Array(w * s * h * s);
  for (let y = 0; y < h * s; y++) {
    const sy = Math.floor(y / s) * w;
    for (let x = 0; x < w * s; x++) out[y * w * s + x] = src[sy + Math.floor(x / s)]!;
  }
  return out;
}

/** GIF の LZW 圧縮（可変長の符号。辞書がいっぱいになったら初めからやり直す）。 */
function lzw(pixels: Uint8Array, minBits: number): number[] {
  const clear = 1 << minBits;
  const end = clear + 1;
  const bytes: number[] = [];
  let cur = 0;
  let curBits = 0;
  let codeSize = minBits + 1;
  const write = (code: number) => {
    cur |= code << curBits;
    curBits += codeSize;
    while (curBits >= 8) {
      bytes.push(cur & 255);
      cur >>>= 8;
      curBits -= 8;
    }
  };
  let dict = new Map<number, number>();
  let next = end + 1;
  write(clear);
  let prefix = pixels[0]!;
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i]!;
    const key = prefix * 4096 + k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    write(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << codeSize && codeSize < 12) codeSize++;
    } else {
      write(clear);
      dict = new Map();
      next = end + 1;
      codeSize = minBits + 1;
    }
    prefix = k;
  }
  write(prefix);
  write(end);
  if (curBits > 0) bytes.push(cur & 255);
  return bytes;
}
