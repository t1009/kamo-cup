/**
 * YouTube ショートの案4（D302）を作る。案2は流れてきた人の87%が最初の1〜2秒でスワイプした（ゲームの録画は、カモが小さく字が多い）。
 * 案4は、カモのドット絵のデータ（src/web/duck/look.ts の duckGrid）から、画面いっぱいの絵を描いて撮る（レースの絵は使わない）。
 * - A「1ドットずつ、カモができるまで」: 白いマス目に、輪郭 → 色の順にドットが置かれていき、完成したカモが走り出す → 終わりの札
 * - B「全部ちがうカモ」: ちがう見た目のカモが、だんだん速く画面いっぱいに切りかわる → 番号つきの20羽 → 終わりの札「推しのカモは何番？」
 * 絵はどれも整数倍（マス目1つを CSS の整数のドット）。撮影と mp4 にするところは scripts/shorts-kit.ts（案5と共通）。
 * 使い方: npx tsx scripts/duck-shorts4.ts [出力のフォルダ]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium } from 'playwright';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS } from '../src/web/ui.ts';
import { VIEW, encode, grid, looksFor, record, say, shootEnd, timed } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sample/video';
const RAW = join(OUT, 'raw-shorts4');
/** 案A の主役のカモの見た目の番号（帽子と色のはっきりしたもの）と、案B で見せる羽数・番号つきで並べる羽数。 */
const HERO_LOOK = 137;
const MONTAGE_COUNT = 48;
const GRID_COUNT = 20;

/** 案A（1ドットずつ）を、ページの中で再生する（秒の進みは requestAnimationFrame）。終わったら解決する。 */
function sceneA(g: { hero: string[][]; run: string[][][]; ink: string }): Promise<void> {
  const cap = document.getElementById('cap')!;
  const sub = document.getElementById('sub')!;
  const c = document.getElementById('c') as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  const n = g.hero.length;
  const cell = Math.floor(320 / n);
  const ox = Math.floor((360 - cell * n) / 2);
  const oy = 40;
  // 置く順: 黒い輪郭が先、そのあと色ごと（同じ色は上から）
  const cells: { x: number; y: number; col: string }[] = [];
  g.hero.forEach((row, y) => row.forEach((col, x) => col && cells.push({ x, y, col })));
  const ink = g.ink;
  cells.sort((a, b) => Number(b.col === ink) - Number(a.col === ink) || a.col.localeCompare(b.col) || a.y - b.y || a.x - b.x);
  const t0 = performance.now();
  const BUILD_FROM = 0.1;
  const BUILD_SEC = 6.5;
  const DONE_AT = BUILD_FROM + BUILD_SEC;
  const RUN_FROM = DONE_AT + 0.9;
  const END_AT = RUN_FROM + 2.8;
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (t < RUN_FROM) {
        cap.innerHTML = t < DONE_AT ? '1ドットずつ<br>カモを作る' : '完成！';
        // 白いマス目
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox, oy, cell * n, cell * n);
        if (t < DONE_AT) {
          ctx.fillStyle = '#d8e4ee';
          for (let k = 0; k <= n; k++) {
            ctx.fillRect(ox + k * cell, oy, 1, cell * n);
            ctx.fillRect(ox, oy + k * cell, cell * n, 1);
          }
        }
        const p = Math.max(0, Math.min(1, (t - BUILD_FROM) / BUILD_SEC));
        const shown = Math.floor(cells.length * p ** 1.6);
        for (let k = 0; k < shown; k++) {
          const q = cells[k]!;
          ctx.fillStyle = q.col;
          ctx.fillRect(ox + q.x * cell, oy + q.y * cell, cell, cell);
        }
        sub.textContent = t < DONE_AT ? `${shown} / ${cells.length} ドット` : '';
      } else {
        // 走り出す（地面が流れる）
        cap.innerHTML = 'このカモが<br>レースを走る';
        sub.textContent = '';
        const run = g.run[Math.floor(t / 0.14) % g.run.length]!;
        const gy = oy + cell * n - cell;
        ctx.fillStyle = '#7bb661';
        ctx.fillRect(0, gy, 360, 410 - gy);
        ctx.fillStyle = '#5c8d47';
        const shift = Math.floor(t * 180) % 40;
        for (let x = -40; x < 400; x += 40) ctx.fillRect(x - shift, gy + 20, 16, 8);
        run.forEach((row, y) =>
          row.forEach((col, x) => {
            if (!col) return;
            ctx.fillStyle = col;
            ctx.fillRect(ox + x * cell, oy + y * cell - cell, cell, cell);
          }),
        );
      }
      if (t < END_AT) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
}

/** 案B（全部ちがうカモ）を、ページの中で再生する。終わったら解決する。 */
function sceneB(g: { looks: { no: number; grid: string[][] }[]; small: { grid: string[][] }[] }): Promise<void> {
  const cap = document.getElementById('cap')!;
  const sub = document.getElementById('sub')!;
  const c = document.getElementById('c') as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  const draw = (gr: string[][], x0: number, y0: number, cell: number) =>
    gr.forEach((row, y) =>
      row.forEach((col, x) => {
        if (!col) return;
        ctx.fillStyle = col;
        ctx.fillRect(x0 + x * cell, y0 + y * cell, cell, cell);
      }),
    );
  // だんだん速く切りかえる（はじめ 0.42 秒 → 0.07 秒）
  const times: number[] = [];
  let at = 0.2;
  g.looks.forEach((_, k) => {
    times.push(at);
    at += 0.42 * 0.94 ** k + 0.05;
  });
  const GRID_AT = at;
  const END_AT = GRID_AT + 3.2;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (t < GRID_AT) {
        cap.innerHTML = '全部ちがう<br>カモ';
        let k = 0;
        while (k < times.length - 1 && times[k + 1]! <= t) k++;
        const one = g.looks[k]!;
        draw(one.grid, 20, 30, 20);
        sub.textContent = `No.${one.no} / 1000`;
      } else {
        cap.innerHTML = '推しのカモは<br>何番？';
        sub.textContent = '';
        g.small.forEach((s, k) => {
          const col = k % 4;
          const row = Math.floor(k / 4);
          const x0 = 18 + col * 84;
          const y0 = 4 + row * 80;
          draw(s.grid, x0 + 10, y0, 4);
          ctx.fillStyle = '#14141f';
          ctx.font = '14px DotGothic16';
          ctx.fillText(String(k + 1), x0, y0 + 14);
        });
      }
      if (t < END_AT) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
}

try {
  rmSync(RAW, { recursive: true, force: true });
  mkdirSync(RAW, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3 });
  // tsx が関数に名前をつける助け（__name）を、ページにも置く（page.evaluate に渡す関数が使う）
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  // A: 1ドットずつ
  const heroData = { hero: grid(HERO_LOOK, 'run1'), run: [grid(HERO_LOOK, 'run1'), grid(HERO_LOOK, 'run2')], ink: COLORS.ink ?? '#14141f' };
  const a = await record(page, cdp, RAW, 'a', () => page.evaluate(sceneA, heroData));
  // B: 全部ちがうカモ
  const montage = looksFor(MONTAGE_COUNT).map((look) => ({ no: look + 1, grid: grid(look, 'run1') }));
  const small = looksFor(GRID_COUNT + MONTAGE_COUNT)
    .slice(MONTAGE_COUNT)
    .map((look) => ({ grid: grid(look, 'run1') }));
  const b = await record(page, cdp, RAW, 'b', () => page.evaluate(sceneB, { looks: montage, small }));
  // 終わりの札
  const endA = join(RAW, 'end-a.jpg');
  const endB = join(RAW, 'end-b.jpg');
  await shootEnd(page, 'どのカモが好き？\nコメントで教えて', endA);
  await shootEnd(page, '推しのカモは何番？\nコメントで教えて', endB);
  await browser.close();
  if (errors.length) throw new Error(`ページのエラー: ${errors.join('\n')}`);
  // つなぐ（A: 完成でかえる音・走り出しで出走の音。B: 20羽で札の音）
  encode(
    [...timed(a, 0.1), { file: endA, sec: 2.6 }],
    [
      ['tap', 0.1],
      ['hatch', 6.6],
      ['start', 7.5],
    ],
    join(OUT, 'kamo-cup-shorts-v4a.mp4'),
    RAW,
    'a',
  );
  const bLen = timed(b, 0.1).reduce((s, e) => s + e.sec, 0);
  encode(
    [...timed(b, 0.1), { file: endB, sec: 2.6 }],
    [
      ['select', 0.2],
      ['card', bLen - 3.2],
    ],
    join(OUT, 'kamo-cup-shorts-v4b.mp4'),
    RAW,
    'b',
  );
  say(`ショート案4: ${join(OUT, 'kamo-cup-shorts-v4a.mp4')}・${join(OUT, 'kamo-cup-shorts-v4b.mp4')}`);
  if (!process.env.KEEP_RAW) rmSync(RAW, { recursive: true, force: true });
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
}
