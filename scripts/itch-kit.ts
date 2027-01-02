/**
 * itch.io のページの素材を作る（批評の施策1・D323）。
 * - cover.png（630×500。itch のおすすめの大きさ）: いつものロゴと、走るカモ5羽（ドット絵のデータから整数倍で描く）
 * - shot-*.png: 英語の画面（ブラウザの言葉が英語の人には英語で出る）を、ローカルのサーバーで遊んで撮る
 * - launcher/index.html: itch の「遊ぶ」で開く小さなページ。押すと kamocup.app（?via=itch）を新しいタブで開く
 *   （itch の iframe の中でそのまま遊ぶと、Safari などでクッキーが第三者のものになって記録が残らないため。docs/game-sites.md）
 * 使い方: npm run build してから npx tsx scripts/itch-kit.ts [出力のフォルダ（既定 docs/sns/itch）]
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LOOK_COUNT } from '../src/core/ducklooks.ts';
import { duckGrid, type Frame } from '../src/web/duck/look.ts';
import { COLORS } from '../src/web/ui.ts';
import { waitDotFont } from './dot-font.ts';

const OUT = process.argv[2] ?? 'docs/sns/itch';
const PORT = 8797;
const BASE = `http://localhost:${PORT}`;
/** 遊ぶページへのリンク（どこから来たかを数える。D320）。 */
const PLAY_URL = 'https://kamocup.app/?via=itch';
/** いつものロゴ（312×142）。 */
const LOGO = `data:image/png;base64,${readFileSync(resolve('src/web/public/kamo-cup-title.png')).toString('base64')}`;

/** 進み具合を1行ずつ書き出す。 */
const say = (line: string): boolean => process.stdout.write(`- ${line}\n`);

/** カモ1羽のドット（色の16進の格子。透明は空文字）。 */
const grid = (look: number, frame: Frame): string[][] => duckGrid(look, 0, frame).map((row) => row.map((key) => (key ? (COLORS[key] ?? '') : '')));

/** 見た目の番号の並び（ちがうものを count 羽。step と from で並びを変える）。 */
function looksFor(count: number, step: number, from: number): number[] {
  return Array.from({ length: count }, (_, k) => (k * step + from) % LOOK_COUNT);
}

/** カモ1羽を、ドット1つを scale px の SVG にする（ぼかしなし）。 */
function duckSvg(look: number, frame: 'run1' | 'run2' | 'joy', scale: number): string {
  const g = grid(look, frame);
  const rects = g.flatMap((row, y) => row.map((col, x) => (col ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${col}"/>` : ''))).join('');
  const n = g.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n * scale}" height="${n * scale}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">${rects}</svg>`;
}

/** 走るカモの列（カバーと遊ぶページで共通）。 */
function duckRow(scale: number): string {
  return looksFor(5, 211, 77)
    .map((look, i) => duckSvg(look, i % 2 ? 'run2' : 'run1', scale))
    .join('');
}

/** カバーの HTML（630×500）。 */
function coverHtml(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>
body{margin:0;width:630px;height:500px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;overflow:hidden;position:relative}
.logo{position:absolute;left:159px;top:34px;width:312px;image-rendering:pixelated}
.row{position:absolute;left:0;right:0;top:212px;display:flex;justify-content:center;gap:12px}
.grass{position:absolute;left:0;right:0;top:296px;height:24px;background:#7bb661;box-shadow:inset 0 -8px 0 #5c8d47}
.t{position:absolute;left:0;right:0;top:346px;text-align:center;font-size:30px}
.s{position:absolute;left:0;right:0;top:400px;text-align:center;font-size:20px;color:#ffc94a}
.j{position:absolute;left:0;right:0;top:440px;text-align:center;font-size:18px}
</style></head><body><img class="logo" src="${LOGO}" alt="KAMO CUP"><div class="grass"></div><div class="row">${duckRow(6)}</div>
<div class="t">Raise a pixel duck. Race it today.</div><div class="s">Free · in your browser · no sign-up</div><div class="j">カモを育てて走らせる・毎日0時に新しい卵</div></body></html>`;
}

/** itch の中で開く「遊ぶ」ページ（押すと新しいタブで kamocup.app）。 */
function launcherHtml(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KAMO CUP</title><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>
html,body{margin:0;height:100%}
body{background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:16px;box-sizing:border-box}
img{width:312px;max-width:100%;image-rendering:pixelated}
.row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
a.play{display:inline-block;background:#ffc94a;color:#14141f;font-size:28px;padding:14px 28px;text-decoration:none;box-shadow:inset 0 0 0 4px #14141f,0 6px 0 #b8794a}
a.play:active{transform:translateY(4px);box-shadow:inset 0 0 0 4px #14141f,0 2px 0 #b8794a}
a.play:focus-visible{outline:4px solid #f3ead2;outline-offset:4px}
p{margin:0;font-size:16px;line-height:1.5}
</style></head><body><img src="${LOGO}" alt="KAMO CUP"><div class="row">${duckRow(4)}</div>
<a class="play" href="${PLAY_URL}" target="_blank" rel="noopener">PLAY / 遊ぶ</a>
<p>Opens kamocup.app in a new tab (your ducks are saved there).<br>新しいタブで kamocup.app が開きます（カモの記録はそちらに残ります）。</p></body></html>`;
}

/** サーバーの時計を進める（ローカルのサーバーだけ。進めたあとの時刻）。 */
async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}

mkdirSync(join(OUT, 'launcher'), { recursive: true });
writeFileSync(join(OUT, 'launcher', 'index.html'), launcherHtml());
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x', ALLOW_CLOCK: '1' },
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
  // カバーと遊ぶページ
  const pc = await browser.newPage({ viewport: { width: 630, height: 500 } });
  await pc.setContent(coverHtml(), { waitUntil: 'networkidle' });
  await pc.evaluate(() => document.fonts.ready);
  await pc.screenshot({ path: join(OUT, 'cover.png') });
  await pc.setViewportSize({ width: 640, height: 480 });
  await pc.setContent(launcherHtml(), { waitUntil: 'networkidle' });
  await pc.evaluate(() => document.fonts.ready);
  await pc.screenshot({ path: join(OUT, 'launcher-preview.png') });
  // 英語の画面（版7の作戦の位置どりが見える日にする）
  const now = await addClock(0);
  await addClock(Date.parse('2026-11-26T10:00:00+09:00') - now);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-US' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await waitDotFont(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT, 'shot-1-egg.png') });
  for (let i = 0; i < 10 && !(await page.$('[data-name]')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('[data-name]');
  await page.waitForTimeout(800);
  await page.fill('[data-name]', 'Mochi');
  await page.screenshot({ path: join(OUT, 'shot-2-hatched.png') });
  await page.press('[data-name]', 'Enter');
  // デビュー戦は「おまかせで出走」の1回で走る（D364）
  await page.click('[data-auto]', { timeout: 15_000 });
  await page.waitForSelector('[data-skip]', { timeout: 15_000 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: join(OUT, 'shot-3-race.png') });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: join(OUT, 'shot-4-race-late.png') });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT, 'shot-5-result.png') });
  await browser.close();
  say(`itch.io の素材: ${OUT}（cover.png・shot-*.png・launcher/index.html）`);
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
}
