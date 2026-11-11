/**
 * KAMO CUP のレースを GIF にする（ffmpeg を使わない）。試作の「レースだけ見る」を再生しながら、
 * canvas を1コマずつ取り出し、パレットの色の番号のまま GIF にまとめる。
 * 使い方: npm run build してから tsx scripts/duck-gif.ts [出力先] [本数]
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PALETTES } from '../src/generated/art.ts';
import { PALETTE_KEYS } from '../src/pixel/raster.ts';
import { encodeGif } from '../src/pixel/gif.ts';

const OUT = process.argv[2] ?? 'docs/sample/duck';
const COUNT = Number(process.argv[3] ?? 2);
const PORT = 8795;
const BASE = `http://localhost:${PORT}`;
const FRAME_MS = 80;
mkdirSync(OUT, { recursive: true });

/**
 * ブラウザの中で動かす部分（文字列で渡す。tsx が関数に付ける補助がブラウザにないため）。
 * 一定の間隔で canvas の画素を色の番号に直して集め、レースの画面が消えたら返す。
 */
const CAPTURE = `async (palette, frameMs) => {
  const pal = palette.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const map = new Map(pal.map((c, i) => [(c[0] << 16) | (c[1] << 8) | c[2], i]));
  const frames = [];
  const start = performance.now();
  while (performance.now() - start < 40000) {
    const cv = document.querySelector('[data-canvas]');
    if (!cv) break;
    const img = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let s = '';
    for (let p = 0; p < cv.width * cv.height; p++) s += String.fromCharCode(map.get((img[p * 4] << 16) | (img[p * 4 + 1] << 8) | img[p * 4 + 2]) ?? 0);
    frames.push(btoa(s));
    await new Promise((r) => setTimeout(r, frameMs));
  }
  return frames;
}`;
const palette = PALETTE_KEYS.map((k) => PALETTES.jikkyo!.colors[k]!);
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({ channel: 'msedge' });
  // 画面幅 384 で、レースの絵の横幅がちょうど 192 ドットになる
  const page = await browser.newPage({ viewport: { width: 384, height: 800 } });
  for (let n = 0; n < COUNT; n++) {
    await page.goto(`${BASE}/duck.html?date=2026-11-${12 + n}`);
    await page.click('[data-demo]');
    await page.waitForSelector('[data-canvas]');
    const title = await page.textContent('.hud-title');
    // ブラウザの中で、一定の間隔で canvas の画素を色の番号に直して集める
    const b64 = (await page.evaluate(`(${CAPTURE})(${JSON.stringify(palette)}, ${FRAME_MS})`)) as string[];
    const frames = b64.map((s) => ({ indices: Uint8Array.from(Buffer.from(s, 'base64')), delay: FRAME_MS / 10 }));
    // 最後のコマは少し長く見せる
    if (frames.length) frames[frames.length - 1]!.delay = 200;
    const gif = encodeGif(192, 112, palette, frames, 2);
    const name = `race-${n + 1}.gif`;
    writeFileSync(`${OUT}/${name}`, gif);
    process.stdout.write(`${name}: ${frames.length}コマ ${(gif.length / 1024).toFixed(0)}KB ${title?.trim()}\n`);
  }
  await browser.close();
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
  process.exit();
}
