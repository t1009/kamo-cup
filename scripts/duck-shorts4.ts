/**
 * YouTube ショートの案4（D302）を作る。案2は流れてきた人の87%が最初の1〜2秒でスワイプした（ゲームの録画は、カモが小さく字が多い）。
 * 案4は、カモのドット絵のデータ（src/web/duck/look.ts の duckGrid）から、画面いっぱいの絵を描いて撮る（レースの絵は使わない）。
 * - A「1ドットずつ、カモができるまで」: 白いマス目に、輪郭 → 色の順にドットが置かれていき、完成したカモが走り出す → 終わりの札
 * - B「全部ちがうカモ」: ちがう見た目のカモが、だんだん速く画面いっぱいに切りかわる → 番号つきの20羽 → 終わりの札「推しのカモは何番？」
 * 絵はどれも整数倍（マス目1つを CSS の整数のドット）。撮影は Chrome の画面の配信で受け取り、ffmpeg でつなぐ（scripts/duck-video.ts と同じ）。
 * 使い方: npx tsx scripts/duck-shorts4.ts [出力のフォルダ]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium, type CDPSession, type Page } from 'playwright';
import { spawnSync } from 'node:child_process';
import { copyFileSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { duckGrid, type Frame } from '../src/web/duck/look.ts';
import { COLORS } from '../src/web/ui.ts';
import { LOOK_TOTAL } from '../src/core/duckalbum.ts';

const OUT = process.argv[2] ?? 'docs/sample/video';
const RAW = join(OUT, 'raw-shorts4');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/** 画面の大きさ（CSS。録画は3倍にして 1080×1920）。 */
const VIEW = { width: 360, height: 640 };
/** 案A の主役のカモの見た目の番号（帽子と色のはっきりしたもの）と、案B で見せる羽数・番号つきで並べる羽数。 */
const HERO_LOOK = 137;
const MONTAGE_COUNT = 48;
const GRID_COUNT = 20;
/** 音のクレジット（ゲームと同じ）。 */
const CREDIT = '音楽：魔王魂　効果音：こんとどぅふぇ・イワシロ音楽素材';
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);

/** カモ1羽のドット（色の16進の格子。透明は空文字）。 */
function grid(look: number, frame: Frame): string[][] {
  return duckGrid(look, 0, frame).map((row) => row.map((k) => (k ? (COLORS[k] ?? '') : '')));
}

/** でたらめでない、見た目の番号の並び（ちがうものを count 羽）。 */
function looksFor(count: number): number[] {
  const out: number[] = [];
  for (let k = 0; out.length < count; k++) {
    const look = (k * 389 + 71) % LOOK_TOTAL;
    if (!out.includes(look)) out.push(look);
  }
  return out;
}

/** 撮影のページ（描くのはマス目に四角だけ。時刻 t 秒の絵を、シーンの決まりで描く）。 */
const STAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>
body{margin:0;width:360px;height:640px;background:#6fb2e6;overflow:hidden;font-family:'DotGothic16',monospace}
#cap{position:absolute;left:0;right:0;top:0;height:100px;display:flex;align-items:center;justify-content:center;text-align:center;background:#f3ead2;color:#14141f;font-size:30px;line-height:1.25;box-shadow:inset 0 -5px 0 #14141f}
#sub{position:absolute;left:0;right:0;top:530px;text-align:center;color:#14141f;font-size:22px}
canvas{position:absolute;left:0;top:110px;image-rendering:pixelated}
</style></head><body><div id="cap"></div><canvas id="c" width="360" height="410"></canvas><div id="sub"></div></body></html>`;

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

/** 画面の1コマ（ファイルと、手元の時計の秒）。 */
interface Shot {
  file: string;
  w: number;
}

/** 画面の配信を受け始める。返す関数を呼ぶと止まり、書いたコマの一覧が返る。 */
async function startCapture(cdp: CDPSession, tag: string): Promise<() => Promise<Shot[]>> {
  const frames: Shot[] = [];
  /** 届いたコマを書く（撮り終えたら外す。外さないと、次のシーンのコマまで入っていた）。 */
  const onFrame = (f: { data: string; sessionId: number }) => {
    const file = join(RAW, `${tag}-${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, w: Date.now() / 1000 });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  return async () => {
    await cdp.send('Page.stopScreencast').catch(() => undefined);
    cdp.off('Page.screencastFrame', onFrame);
    return frames;
  };
}

/** コマを、届いた時刻どおりの長さで並べる（最後のコマは tail 秒）。 */
function timed(frames: Shot[], tail: number): { file: string; sec: number }[] {
  return frames.map((f, i) => ({ file: f.file, sec: (frames[i + 1]?.w ?? f.w + tail) - f.w }));
}

/** 「このコマを何秒出す」の並びを、30コマ／秒の連番の画像にする。 */
function toSequence(entries: { file: string; sec: number }[], dir: string, fps = 30): string {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const total = entries.reduce((a, e) => a + e.sec, 0);
  let k = 0;
  let end = entries[0]?.sec ?? 0;
  const n = Math.max(1, Math.round(total * fps));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / fps;
    while (t >= end && k < entries.length - 1) end += entries[++k]!.sec;
    const to = join(dir, `s${String(i).padStart(5, '0')}.jpg`);
    try {
      linkSync(entries[k]!.file, to);
    } catch {
      copyFileSync(entries[k]!.file, to);
    }
  }
  return join(dir, 's%05d.jpg');
}

/** コマの並びと効果音（[名前, 秒]）から、mp4 を作る。 */
function encode(entries: { file: string; sec: number }[], se: [string, number][], out: string, tag: string): void {
  const seq = toSequence(entries, join(RAW, `seq-${tag}`));
  const total = entries.reduce((a, e) => a + e.sec, 0);
  const snd = (f: string) => resolve('src/web/public/sound', f);
  const mix = se.map(([, t], i) => `[${i + 2}:a]adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)},volume=0.9[s${i}]`).join(';');
  const filter = `[0:v]scale=1080:1920:flags=neighbor,format=yuv420p[v];[1:a]volume=0.5,afade=t=out:st=${(total - 1).toFixed(2)}:d=1[bgm];${mix};[bgm]${se.map((_, i) => `[s${i}]`).join('')}amix=inputs=${se.length + 1}:duration=first:dropout_transition=0,volume=${se.length + 1}[a]`;
  const r = spawnSync(
    FFMPEG,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-framerate',
      '30',
      '-i',
      seq,
      '-i',
      snd('bgm/race.mp3'),
      ...se.flatMap(([f]) => ['-i', snd(`se/${f}.mp3`)]),
      '-filter_complex',
      filter,
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-t',
      total.toFixed(3),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '20',
      '-tune',
      'animation',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      out,
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Error(`ffmpeg で ${out} を作れませんでした`);
}

/** いつものロゴ（画面の上のタイトルと同じ絵。312×142 をそのままの大きさで。持ち主の「最後はいつものロゴでやるべき」）。 */
const LOGO = `data:image/png;base64,${readFileSync(resolve('src/web/public/kamo-cup-title.png')).toString('base64')}`;

/** 終わりの札の HTML（ゲームと同じ紺の地に、いつものロゴ。問いかけ・kamocup.app を上半分に）。 */
function endHtml(question: string): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>body{margin:0;width:360px;height:640px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:70px;box-sizing:border-box;text-align:center}img{image-rendering:pixelated}.q{font-size:28px;line-height:1.3;background:#f3ead2;color:#14141f;padding:12px 16px;box-shadow:inset 0 0 0 4px #ffc94a}.url{font-size:30px;color:#ffc94a}.small{font-size:15px}.credit{font-size:10px}</style></head><body><div class="q">${question.split('\n').join('<br>')}</div><img src="${LOGO}" style="width:312px" alt="KAMO CUP"><div class="url">kamocup.app</div><div class="small">ブラウザで無料・登録なし<br>毎日0時に新しい卵</div><div class="credit">${CREDIT}</div></body></html>`;
}

/** 1つのシーンを撮る（ページでシーンを最後まで再生して、コマを返す）。 */
async function record(page: Page, cdp: CDPSession, tag: string, run: () => Promise<void>): Promise<Shot[]> {
  await page.setContent(STAGE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const stop = await startCapture(cdp, tag);
  await run();
  await page.waitForTimeout(200);
  return stop();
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
  const a = await record(page, cdp, 'a', () => page.evaluate(sceneA, heroData));
  // B: 全部ちがうカモ
  const montage = looksFor(MONTAGE_COUNT).map((look) => ({ no: look + 1, grid: grid(look, 'run1') }));
  const small = looksFor(GRID_COUNT + MONTAGE_COUNT)
    .slice(MONTAGE_COUNT)
    .map((look) => ({ grid: grid(look, 'run1') }));
  const b = await record(page, cdp, 'b', () => page.evaluate(sceneB, { looks: montage, small }));
  // 終わりの札
  const endA = join(RAW, 'end-a.jpg');
  const endB = join(RAW, 'end-b.jpg');
  await page.setContent(endHtml('どのカモが好き？\nコメントで教えて'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: endA, type: 'jpeg', quality: 95 });
  await page.setContent(endHtml('推しのカモは何番？\nコメントで教えて'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: endB, type: 'jpeg', quality: 95 });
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
    'b',
  );
  say(`ショート案4: ${join(OUT, 'kamo-cup-shorts-v4a.mp4')}・${join(OUT, 'kamo-cup-shorts-v4b.mp4')}`);
  if (!process.env.KEEP_RAW) rmSync(RAW, { recursive: true, force: true });
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
}
