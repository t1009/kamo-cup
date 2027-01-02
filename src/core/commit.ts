/**
 * 文字列のハッシュ（SHA-256）。推測されたくない種や合言葉の確かめに使う。
 */

/** 16進の基数。 */
const HEX_RADIX = 16;

/** 文字列の SHA-256 を16進で返す（ブラウザ・Node・Workers で同じ）。 */
export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(HEX_RADIX).padStart(2, '0')).join('');
}
