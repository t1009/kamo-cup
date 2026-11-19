/**
 * DotGothic16（SIL OFL 1.1）を16ドットの格子に写し取り、シェア画像用の文字の格子を作る。
 * 160px（10倍）で描いて各マスの中心を読むので、アンチエイリアスに左右されない。
 *
 * 対象の文字: ASCII、JIS X 0208 の1〜8区（記号・英数・かな・ギリシャ・キリル・罫線）と16〜47区（第1水準漢字）。
 * 出力: src/generated/glyphs.ts（ライセンス: assets/font/DotGothic16-OFL.txt）
 *
 * 使い方: npm run glyphs（ネットワークで Google Fonts を読む）
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

/** ドット文字に入れる字の一覧を作る（ASCII と、JIS の非漢字・第1水準漢字の区）。 */
function charset(): string {
  const chars = new Set<string>();
  for (let c = 0x20; c < 0x7f; c++) chars.add(String.fromCharCode(c));
  const dec = new TextDecoder('shift_jis');
  const rows = [...Array.from({ length: 8 }, (_, i) => i + 1), ...Array.from({ length: 32 }, (_, i) => i + 16)];
  for (const ku of rows) {
    for (let ten = 1; ten <= 94; ten++) {
      // 区点 → Shift_JIS
      const j1 = ku + 0x20;
      const j2 = ten + 0x20;
      const s1 = ((j1 + 1) >> 1) + (j1 <= 0x5e ? 0x70 : 0xb0);
      const s2 = j2 + (j1 & 1 ? (j2 < 0x60 ? 0x1f : 0x20) : 0x7e);
      const ch = dec.decode(new Uint8Array([s1, s2]));
      if (ch.length === 1 && ch !== '�') chars.add(ch);
    }
  }
  return [...chars].join('');
}

const chars = charset();
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.setContent(
  '<html><head><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=block" rel="stylesheet"></head><body></body></html>',
);
const result = await page.evaluate(async (all: string) => {
  const S = 10,
    W = 200,
    H = 240,
    BASE = 180,
    PX = 2,
    PY = 0,
    TOP = 3;
  // 必要な文字の分だけフォントを読み込む（Google Fonts は文字の範囲ごとにファイルが分かれている）
  for (let i = 0; i < all.length; i += 400) await document.fonts.load('160px "DotGothic16"', all.slice(i, i + 400));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = '160px "DotGothic16"';
  g.textBaseline = 'alphabetic';
  const bits: number[] = [];
  const wide: number[] = [];
  let ambiguous = 0;
  for (const ch of all) {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#000';
    g.fillText(ch, 0, BASE);
    const d = g.getImageData(0, 0, W, H).data;
    const isWide = g.measureText(ch).width > 120;
    wide.push(isWide ? 1 : 0);
    for (let cy = 0; cy < 16; cy++) {
      let row = 0;
      for (let cx = 0; cx < 16; cx++) {
        const x = PX + cx * S + 5;
        const y = PY + (TOP + cy) * S + 5;
        const a = d[(y * W + x) * 4 + 3]!;
        if (a > 30 && a < 225) ambiguous++;
        if (a >= 128) row |= 1 << (15 - cx);
      }
      bits.push(row >> 8, row & 0xff);
    }
  }
  return { bits, wide, ambiguous };
}, chars);
await browser.close();

const b64 = Buffer.from(Uint8Array.from(result.bits)).toString('base64');
const wideBits = new Uint8Array(Math.ceil(result.wide.length / 8));
result.wide.forEach((w, i) => {
  if (w) wideBits[i >> 3]! |= 1 << (7 - (i & 7));
});
writeFileSync(
  new URL('../src/generated/glyphs.ts', import.meta.url),
  `// 自動生成（npm run glyphs）。DotGothic16（SIL Open Font License 1.1, assets/font/DotGothic16-OFL.txt）を16ドットの格子に写したもの。\n` +
    `export const GLYPH_CHARS = ${JSON.stringify(chars)};\n` +
    `export const GLYPH_WIDE = ${JSON.stringify(Buffer.from(wideBits).toString('base64'))};\n` +
    `export const GLYPH_BITS = ${JSON.stringify(b64)};\n`,
);
process.stdout.write(`文字 ${chars.length} 字を書き出しました（あいまいな画素 ${result.ambiguous}）\n`);
