/**
 * 16色の索引色の画素の板（シェア画像の描画用）と、PNG への書き出し。
 * ドット絵・四角・文字を整数倍で置くだけ。ぼかし・アンチエイリアスはない。
 */
import type { Sprite } from './svg.ts';
import type { SceneLayer } from './svg.ts';

/** パレットのキーの並び（assets/palettes.json の keys と同じ順）。この順番が索引色の番号になる。 */
export const PALETTE_KEYS = [
  'ink',
  'night',
  'dusk',
  'stone',
  'cream',
  'white',
  'red',
  'rose',
  'orange',
  'yellow',
  'leaf',
  'moss',
  'sky',
  'sea',
  'bark',
  'wood',
] as const;
const INDEX: Record<string, number> = Object.fromEntries(PALETTE_KEYS.map((k, i) => [k, i]));

/** パレットのキー（'ink' など）を色の番号に直す。パレットにない色ならエラー（描き間違いに早く気づくため）。 */
export function keyIndex(key: string): number {
  const i = INDEX[key];
  if (i === undefined) throw new Error(`パレットにない色です: ${key}`);
  return i;
}

/** 画素を s 倍に拡大する（1画素を s×s の同じ色で埋める。整数倍なのでぼやけない）。 */
export function upscale(source: Uint8Array, w: number, h: number, s: number): Uint8Array {
  const out = new Uint8Array(w * s * h * s);
  for (let y = 0; y < h * s; y++) {
    const sy = Math.floor(y / s) * w;
    for (let x = 0; x < w * s; x++) out[y * w * s + x] = source[sy + Math.floor(x / s)]!;
  }
  return out;
}

/** 画素の板。1画素 = パレットの番号（0〜15）。 */
export class Raster {
  readonly data: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
    fill = 'night',
  ) {
    this.data = new Uint8Array(w * h).fill(keyIndex(fill));
  }

  /** 四角を塗る。 */
  rect(x: number, y: number, w: number, h: number, key: string): void {
    const c = keyIndex(key);
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(this.w, x + w);
    const y1 = Math.min(this.h, y + h);
    for (let yy = y0; yy < y1; yy++) this.data.fill(c, yy * this.w + x0, yy * this.w + x1);
  }

  /** 同じ絵を、1画素を縦横 times 画素に分けた、細かい板にして返す。 */
  finer(times: number): Raster {
    const out = new Raster(this.w * times, this.h * times);
    out.data.set(upscale(this.data, this.w, this.h, times));
    return out;
  }

  /** ドット絵を scale 倍で置く。 */
  sprite(s: Sprite, x: number, y: number, scale = 1, override: Record<string, string> = {}, flip = false): void {
    s.rows.forEach((rowStr, sy) => {
      const row = flip ? Array.from(rowStr).reverse() : Array.from(rowStr);
      row.forEach((ch, sx) => {
        let key = s.legend[ch] ?? null;
        if (!key) return;
        key = override[key] ?? key;
        this.rect(x + sx * scale, y + sy * scale, scale, scale, key);
      });
    });
  }

  /** 場面の層を重ねる（svg.ts の sceneToSvg と同じ層の形）。 */
  scene(layers: readonly SceneLayer[], x: number, y: number, scale: number): void {
    for (const l of layers) {
      if ('rect' in l) {
        const [rx, ry, rw, rh] = l.rect;
        this.rect(x + rx * scale, y + ry * scale, rw * scale, rh * scale, l.key);
      } else {
        this.sprite(l.sprite, x + l.x * scale, y + l.y * scale, scale, l.override ?? {}, l.flip ?? false);
      }
    }
  }

  /** 角を1マス欠いた太い枠（デザイン案Aの枠）。 */
  frame(x: number, y: number, w: number, h: number, t: number, key: string): void {
    this.rect(x + t, y, w - 2 * t, t, key);
    this.rect(x + t, y + h - t, w - 2 * t, t, key);
    this.rect(x, y + t, t, h - 2 * t, key);
    this.rect(x + w - t, y + t, t, h - 2 * t, key);
  }
}

// ---------------------------------------------------------------- PNG

/** CRC-32 の早見表（PNG のチャンクの確かめ用。最初に1回だけ作る）。 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** バイト列の CRC-32 を計算する。 */
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** PNG のチャンクを1つ作る（長さ・種類・中身・CRC の順に並べる）。 */
function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  dv.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

/** zlib 形式で圧縮する関数（Node は zlib、Workers・ブラウザは CompressionStream）。 */
export type Deflate = (raw: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>;

/** CompressionStream を使う圧縮（Workers とブラウザで使える）。 */
export const deflateWithStream: Deflate = async (raw) => {
  const cs = new CompressionStream('deflate');
  const stream = new Blob([raw]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

/**
 * 画素の板を、16色の索引色 PNG（4ビット）にする。
 * @param colors パレットのキー → #rrggbb
 */
export async function encodePng(r: Raster, colors: Record<string, string>, deflate: Deflate = deflateWithStream): Promise<Uint8Array<ArrayBuffer>> {
  const rowBytes = Math.ceil(r.w / 2);
  const raw = new Uint8Array((rowBytes + 1) * r.h);
  for (let y = 0; y < r.h; y++) {
    const o = y * (rowBytes + 1);
    raw[o] = 0; // フィルタなし
    for (let x = 0; x < r.w; x += 2) {
      const a = r.data[y * r.w + x]!;
      const b = x + 1 < r.w ? r.data[y * r.w + x + 1]! : 0;
      raw[o + 1 + (x >> 1)] = (a << 4) | b;
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, r.w);
  dv.setUint32(4, r.h);
  ihdr[8] = 4; // ビット深度
  ihdr[9] = 3; // 索引色
  const plte = new Uint8Array(16 * 3);
  PALETTE_KEYS.forEach((k, i) => {
    const hex = colors[k] ?? '#000000';
    plte[i * 3] = parseInt(hex.slice(1, 3), 16);
    plte[i * 3 + 1] = parseInt(hex.slice(3, 5), 16);
    plte[i * 3 + 2] = parseInt(hex.slice(5, 7), 16);
  });
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('PLTE', plte),
    chunk('IDAT', await deflate(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
