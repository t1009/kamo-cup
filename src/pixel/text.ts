/**
 * DotGothic16 を写した16ドットの文字の格子で、画素の板に文字を書く。
 * 表にない文字は「□」の代わりに空白にする（シェア画像が崩れないように）。
 */
import { GLYPH_BITS, GLYPH_CHARS, GLYPH_WIDE } from '../generated/glyphs.ts';
import type { Raster } from './raster.ts';
import { keyIndex } from './raster.ts';

/** base64 の文字列をバイト列に戻す（字形のデータの読み出し用）。 */
function b64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let table: { index: Map<string, number>; bits: Uint8Array; wide: Uint8Array } | null = null;
/** 字形の表（文字から番号への索引・ドットのビット・全角かどうか）を返す。初めて使うときに1回だけ作る。 */
function glyphs() {
  if (!table) {
    const index = new Map<string, number>();
    Array.from(GLYPH_CHARS).forEach((c, i) => index.set(c, i));
    table = { index, bits: b64(GLYPH_BITS), wide: b64(GLYPH_WIDE) };
  }
  return table;
}

/** 見た目が同じで、符号だけ違う文字の読み替え（JIS の表は Shift_JIS の対応に従っているため）。 */
const ALIAS: Record<string, string> = { '〜': '～', '−': '－', '‐': '-', '‖': '∥', '¢': '￠', '£': '￡', '¬': '￢', '—': '―' };
/** 文字を、字形の表にある方の符号に読み替える。 */
const norm = (ch: string) => ALIAS[ch] ?? ch;

/** 文字の幅（ドット）。全角は16、半角は8。 */
export function charWidth(raw: string): number {
  const ch = norm(raw);
  const t = glyphs();
  const i = t.index.get(ch);
  // 表にない字は、ASCII（0〜0x7f）の字を含めば半角とみなす（0x80 以上でない字があるか、で調べる）
  if (i === undefined) return /[^\x80-￿]/.test(ch) ? 8 : 16;
  return (t.wide[i >> 3]! >> (7 - (i & 7))) & 1 ? 16 : 8;
}

/** 文字列の幅（ドット）。 */
export function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += charWidth(ch);
  return w;
}

/** 表にない文字を返す（テスト・確認用）。 */
export function missingChars(s: string): string[] {
  const t = glyphs();
  return [...new Set(Array.from(s).filter((c) => !t.index.has(norm(c))))];
}

/**
 * 文字を書く。
 * @param scale 拡大の倍率（整数）
 * @returns 書いた幅（画素）
 */
export function drawText(r: Raster, s: string, x: number, y: number, key: string, scale = 2): number {
  const t = glyphs();
  const c = keyIndex(key);
  let cx = x;
  for (const raw of s) {
    const ch = norm(raw);
    const i = t.index.get(ch);
    const w = charWidth(ch);
    if (i !== undefined) {
      for (let gy = 0; gy < 16; gy++) {
        const row = (t.bits[i * 32 + gy * 2]! << 8) | t.bits[i * 32 + gy * 2 + 1]!;
        if (!row) continue;
        for (let gx = 0; gx < w; gx++) {
          if (!(row & (1 << (15 - gx)))) continue;
          const px = cx + gx * scale;
          const py = y + gy * scale;
          for (let yy = 0; yy < scale; yy++) {
            const yyy = py + yy;
            if (yyy < 0 || yyy >= r.h) continue;
            for (let xx = 0; xx < scale; xx++) {
              const xxx = px + xx;
              if (xxx >= 0 && xxx < r.w) r.data[yyy * r.w + xxx] = c;
            }
          }
        }
      }
    }
    cx += w * scale;
  }
  return cx - x;
}
