/**
 * YouTube ショートの案6（D322）を作る。案4A「1ドットずつ、カモを作る」が、視聴を継続 20.9%（ほかの回の3倍）・残った人は平均 87% まで見た。
 * そこで、どちらも「作っている人の気配」から始め、最初のコマから文字やドットが動いているようにした。
 * - A「文字でカモを描く」: カモのデータ（assets/kamo/frames.json の文字の格子）が打ちこまれ → 文字が色になって完成 → 1文字（c）を変えると色ちがい → 3羽が走る → 札
 * - B「1ドットずつ描いたこのカモ、勝てる？」: すばやく描く → 5羽のレースで、後ろから追いこんで1着 → 札「この子に名前をつけて」
 * 撮影と mp4 にするところは scripts/shorts-kit.ts。絵はどれも整数倍（マス目1つを CSS の整数のドット）。
 * 使い方: npx tsx scripts/duck-shorts6.ts [出力のフォルダ]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS } from '../src/web/ui.ts';
import { VIEW, encode, grid, looksFor, record, say, shootEnd, timed, type Shot } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sample/video';
const RAW = join(OUT, 'raw-shorts6');

/** 案A: 打ちこむ秒・色にする秒・完成で止める秒・色ちがいの1色の秒・走る秒。 */
const TYPE_SEC = 2.6;
const PAINT_SEC = 1.4;
const DONE_SEC = 0.6;
const SWAP_SEC = 0.45;
const RUN_SEC = 2.6;
/** 案A: 色ちがいで見せる体の色（パレットの名前と、画面に出す名前）。白は、もとの体の色（クリーム）と見分けにくいので入れない。 */
const SWAPS: [string, string][] = [
  ['yellow', '黄'],
  ['rose', 'もも'],
  ['leaf', 'みどり'],
  ['sky', '空'],
  ['stone', 'はい'],
  ['wood', '木'],
];
/** 空の画面のコマとみなす大きさ（はじめのコマの何倍まで）。 */
const BLANK_RATIO = 1.05;
/** 案B: 描く秒・レースの秒・1着を見せる秒。 */
const BUILD_SEC = 2.8;
const RACE_SEC = 6.6;
const WIN_SEC = 1.8;

/** 撮りはじめの、シーンが描く前の空の画面のコマ（ファイルがいちばん小さい）を捨てる。最初のコマから字と絵が出ているように。 */
function blankless(shots: Shot[]): Shot[] {
  const size = (s: Shot) => statSync(s.file).size;
  const blank = size(shots[0]!);
  let k = 0;
  while (k < shots.length - 1 && size(shots[k]!) <= blank * BLANK_RATIO) k++;
  return shots.slice(k);
}

/** カモの基本のコマ（文字の格子）と、文字の意味（パレットの名前）。 */
interface FrameData {
  legend: Record<string, string | null>;
  frames: Record<string, string[]>;
}

/** 案A をページの中で再生する。終わったら解決する。 */
function sceneText(g: {
  rows: string[];
  run2: string[];
  colorOf: Record<string, string>;
  swaps: { name: string; color: string }[];
  others: string[][][][];
  type: number;
  paint: number;
  done: number;
  swap: number;
  run: number;
}): Promise<void> {
  const cap = document.getElementById('cap')!;
  const sub = document.getElementById('sub')!;
  const c = document.getElementById('c') as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  const n = g.rows.length;
  const cell = 20;
  const ox = Math.floor((360 - cell * n) / 2);
  const oy = 30;
  const PAINT_AT = g.type;
  const DONE_AT = PAINT_AT + g.paint;
  const SWAP_AT = DONE_AT + g.done;
  const RUN_AT = SWAP_AT + g.swap * g.swaps.length;
  const END_AT = RUN_AT + g.run;
  // はじめの4行（かぶりもの用の空き）は、はじめから打ってある（最初のコマから文字が動いて見えるように）
  const PRE = 4 * n;
  const total = n * n;
  const colorAt = (ch: string, body: string) => (ch === 'c' ? body : (g.colorOf[ch] ?? ''));
  const drawDuck = (rows: string[], x0: number, y0: number, cl: number, body: string) =>
    rows.forEach((row, y) =>
      row.split('').forEach((ch, x) => {
        const col = colorAt(ch, body);
        if (!col) return;
        ctx.fillStyle = col;
        ctx.fillRect(x0 + x * cl, y0 + y * cl, cl, cl);
      }),
    );
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (t < SWAP_AT) {
        // 白い紙に、文字 → 色
        ctx.fillStyle = '#fbfaf4';
        ctx.fillRect(ox, oy, cell * n, cell * n);
        const typed = t < PAINT_AT ? Math.floor(PRE + (total - PRE) * Math.min(1, t / g.type)) : total;
        // 色にする波（左上から右下へ。x + y の小さい順）
        const wave = t < PAINT_AT ? -1 : Math.min(1, (t - PAINT_AT) / g.paint) * (2 * n);
        ctx.font = '18px DotGothic16';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let k = 0; k < typed; k++) {
          const x = k % n;
          const y = Math.floor(k / n);
          const ch = g.rows[y]![x]!;
          if (x + y < wave) {
            const col = colorAt(ch, g.colorOf.c ?? '');
            if (col) {
              ctx.fillStyle = col;
              ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
            }
          } else {
            ctx.fillStyle = ch === '.' ? '#b9c3cc' : '#14141f';
            ctx.fillText(ch, ox + x * cell + cell / 2, oy + y * cell + cell / 2 + 1);
          }
        }
        // 打っている所のカーソル
        if (t < PAINT_AT && typed < total && Math.floor(t * 8) % 2 === 0) {
          ctx.fillStyle = '#e8503a';
          ctx.fillRect(ox + (typed % n) * cell + 2, oy + Math.floor(typed / n) * cell + cell - 4, cell - 4, 3);
        }
        if (t < PAINT_AT) {
          cap.innerHTML = '画像生成なし<br>文字でカモを描く';
          sub.textContent = `${typed} / ${total} 文字`;
        } else if (t < DONE_AT) {
          cap.innerHTML = '文字を<br>色にすると…';
          sub.textContent = 'k=墨 c=体 o=くちばし';
        } else {
          cap.innerHTML = '完成！';
          sub.textContent = '16×16・16色';
        }
      } else if (t < RUN_AT) {
        // 1文字（c）を変えると、色ちがい
        const k = Math.min(g.swaps.length - 1, Math.floor((t - SWAP_AT) / g.swap));
        const s = g.swaps[k]!;
        ctx.fillStyle = '#fbfaf4';
        ctx.fillRect(ox, oy, cell * n, cell * n);
        drawDuck(g.rows, ox, oy, cell, s.color);
        cap.innerHTML = '1文字かえると<br>ちがうカモ';
        sub.textContent = `c = ${s.name}`;
      } else {
        // 3羽が走る（地面が流れる）
        cap.innerHTML = '1000種類のカモが<br>レースを走る';
        sub.textContent = '';
        const tr = t - RUN_AT;
        const lanes = [g.others[0]!, g.others[1]!, g.others[2]!];
        const laneH = 130;
        lanes.forEach((fr, i) => {
          const y0 = 10 + i * laneH;
          ctx.fillStyle = '#7bb661';
          ctx.fillRect(0, y0 + 96, 360, 24);
          ctx.fillStyle = '#5c8d47';
          const shift = Math.floor(tr * 200) % 40;
          for (let x = -40; x < 400; x += 40) ctx.fillRect(x - shift, y0 + 104, 14, 6);
          const rows = i === 0 ? (Math.floor(tr / 0.13) % 2 ? g.run2 : g.rows) : null;
          const bob = Math.round(Math.sin(tr * 3 + i * 2) * 3) * 6;
          if (rows) drawDuck(rows, 120 + bob, y0, 6, g.swaps[g.swaps.length - 1]!.color);
          else {
            const gr = fr[Math.floor(tr / 0.13) % fr.length]!;
            gr.forEach((row, y) =>
              row.forEach((col, x) => {
                if (!col) return;
                ctx.fillStyle = col;
                ctx.fillRect(120 + bob + x * 6, y0 + y * 6, 6, 6);
              }),
            );
          }
        });
      }
      if (t < END_AT) requestAnimationFrame(frame);
      else done();
    };
    frame();
  });
}

/** 案B をページの中で再生する。終わったら解決する。 */
function sceneBuildRace(g: {
  hero: string[][];
  heroRun: string[][][];
  heroJoy: string[][];
  rivals: string[][][][];
  ink: string;
  build: number;
  race: number;
  win: number;
}): Promise<void> {
  const cap = document.getElementById('cap')!;
  const sub = document.getElementById('sub')!;
  const c = document.getElementById('c') as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  const draw = (gr: string[][], x0: number, y0: number, cl: number) =>
    gr.forEach((row, y) =>
      row.forEach((col, x) => {
        if (!col) return;
        ctx.fillStyle = col;
        ctx.fillRect(x0 + x * cl, y0 + y * cl, cl, cl);
      }),
    );
  const n = g.hero.length;
  const cell = 20;
  const ox = Math.floor((360 - cell * n) / 2);
  const oy = 30;
  // 置く順: 輪郭が先、そのあと色ごと（4A と同じ）
  const cells: { x: number; y: number; col: string }[] = [];
  g.hero.forEach((row, y) => row.forEach((col, x) => col && cells.push({ x, y, col })));
  cells.sort((a, b) => Number(b.col === g.ink) - Number(a.col === g.ink) || a.col.localeCompare(b.col) || a.y - b.y || a.x - b.x);
  const RACE_AT = g.build;
  const WIN_AT = RACE_AT + g.race;
  const END_AT = WIN_AT + g.win;
  // レースの位置（みんなの平均からの m）。4羽。主役（3番目のレーン）は後ろにいて、直線で外から差しきる
  const OFFSETS: [number, number][][] = [
    [
      [0, 2],
      [0.5, 8],
      [0.85, 5],
      [1, 1],
    ],
    [
      [0, 1],
      [0.5, 4],
      [0.85, 6],
      [1, 2],
    ],
    [
      [0, -2],
      [0.3, -12],
      [0.6, -14],
      [0.85, 1],
      [1, 4],
    ],
    [
      [0, 0],
      [0.5, 2],
      [0.85, 0],
      [1, -3],
    ],
  ];
  const offOf = (i: number, u: number): number => {
    const keys = OFFSETS[i]!;
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1]![0] <= u) k++;
    const [ua, va] = keys[k]!;
    const [ub, vb] = keys[k + 1]!;
    const w = Math.min(1, Math.max(0, (u - ua) / (ub - ua)));
    return va + (vb - va) * (0.5 - 0.5 * Math.cos(w * Math.PI));
  };
  const LEN = 300;
  const PX = 6;
  const HERO = 2;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (t < RACE_AT) {
        cap.innerHTML = '1ドットずつ描いた<br>このカモ、勝てる？';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox, oy, cell * n, cell * n);
        ctx.fillStyle = '#d8e4ee';
        for (let k = 0; k <= n; k++) {
          ctx.fillRect(ox + k * cell, oy, 1, cell * n);
          ctx.fillRect(ox, oy + k * cell, cell * n, 1);
        }
        // 最初のコマから1割は置いてある
        const p = Math.min(1, 0.1 + (0.9 * t) / (g.build - 0.4));
        const shown = Math.floor(cells.length * p);
        for (let k = 0; k < shown; k++) {
          const q = cells[k]!;
          ctx.fillStyle = q.col;
          ctx.fillRect(ox + q.x * cell, oy + q.y * cell, cell, cell);
        }
        sub.textContent = `${shown} / ${cells.length} ドット`;
      } else if (t < WIN_AT) {
        const u = Math.min(1, (t - RACE_AT) / g.race);
        const offs = [0, 1, 2, 3].map((i) => offOf(i, u));
        // カメラはみんなの平均を x=200 に（1m = 6px）
        const camX = LEN * u * PX - 200;
        const laneH = 100;
        for (let i = 0; i < 4; i++) {
          const y0 = 4 + i * laneH;
          if (i === HERO) {
            ctx.fillStyle = '#a9d3f2';
            ctx.fillRect(0, y0, 360, laneH);
          }
          ctx.fillStyle = i % 2 ? '#7bb661' : '#86c06b';
          ctx.fillRect(0, y0 + 75, 360, 20);
          ctx.fillStyle = '#5c8d47';
          for (let m = Math.floor(camX / 48) * 48; m < camX + 400; m += 48) ctx.fillRect(Math.round(m - camX), y0 + 83, 14, 5);
          const x = Math.round((200 + offs[i]! * PX) / 5) * 5;
          const fr = i === HERO ? g.heroRun[Math.floor(t / 0.12) % 2]! : g.rivals[i > HERO ? i - 1 : i]![Math.floor(t / 0.13 + i) % 2]!;
          draw(fr, x - 80, y0, 5);
          if (i === HERO) {
            ctx.fillStyle = '#f3ead2';
            ctx.fillRect(4, y0 + 6, 62, 26);
            ctx.fillStyle = '#e8503a';
            ctx.font = '18px DotGothic16';
            ctx.textBaseline = 'middle';
            ctx.fillText('この子', 8, y0 + 20);
          }
        }
        // ゴールの線
        const fx = Math.round(LEN * PX - camX);
        if (fx < 360)
          for (let y = 0; y < 410; y += 8) {
            ctx.fillStyle = (y / 8) % 2 ? '#14141f' : '#fbfaf4';
            ctx.fillRect(fx, y, 8, 8);
          }
        const rank = 1 + offs.filter((x, i) => i !== HERO && x > offs[HERO]!).length;
        cap.innerHTML = u < 0.55 ? 'まずは<br>うしろから…' : u < 0.8 ? '外から<br>来た！' : 'ゴール前！';
        sub.textContent = `この子は いま ${rank}番手`;
      } else {
        cap.innerHTML = '1着！';
        sub.textContent = '追い込みで差しきった';
        ctx.fillStyle = '#f3ead2';
        ctx.fillRect(ox, oy, cell * n, cell * n);
        draw(g.heroJoy, ox, oy, cell);
      }
      if (t < END_AT) requestAnimationFrame(frame);
      else done();
    };
    frame();
  });
}

try {
  rmSync(RAW, { recursive: true, force: true });
  mkdirSync(RAW, { recursive: true });
  const data = JSON.parse(readFileSync('assets/kamo/frames.json', 'utf8')) as FrameData;
  const rows = data.frames.run1!;
  const run2 = data.frames.run2!;
  const colorOf: Record<string, string> = {};
  for (const [ch, key] of Object.entries(data.legend)) if (key) colorOf[ch] = COLORS[key] ?? '';
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3 });
  // tsx が関数に名前をつける助け（__name）を、ページにも置く（page.evaluate に渡す関数が使う）
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  const ink = COLORS.ink ?? '#14141f';
  // A: 文字でカモを描く
  const [o1, o2] = looksFor(2, 433, 288) as [number, number];
  const a = await record(page, cdp, RAW, 'a', () =>
    page.evaluate(sceneText, {
      rows,
      run2,
      colorOf,
      swaps: SWAPS.map(([key, name]) => ({ name, color: COLORS[key] ?? '' })),
      others: [[], [grid(o1, 'run1'), grid(o1, 'run2')], [grid(o2, 'run1'), grid(o2, 'run2')]],
      type: TYPE_SEC,
      paint: PAINT_SEC,
      done: DONE_SEC,
      swap: SWAP_SEC,
      run: RUN_SEC,
    }),
  );
  // B: 1ドットずつ描いたカモ、勝てる？
  const [hero, ...rivals] = looksFor(4, 157, 611) as [number, ...number[]];
  const b = await record(page, cdp, RAW, 'b', () =>
    page.evaluate(sceneBuildRace, {
      hero: grid(hero, 'run1'),
      heroRun: [grid(hero, 'run1'), grid(hero, 'run2')],
      heroJoy: grid(hero, 'joy'),
      rivals: rivals.map((look) => [grid(look, 'run1'), grid(look, 'run2')]),
      ink,
      build: BUILD_SEC,
      race: RACE_SEC,
      win: WIN_SEC,
    }),
  );
  const endA = join(RAW, 'end-a.jpg');
  const endB = join(RAW, 'end-b.jpg');
  await shootEnd(page, '何色のカモが\nほしい？', endA);
  await shootEnd(page, 'この子に\n名前をつけて', endB);
  await browser.close();
  if (errors.length) throw new Error(`ページのエラー: ${errors.join('\n')}`);
  // 効果音: A は打ちはじめ・色にする・完成・走り出し。B は描きはじめ・出走・1着
  const paintAt = TYPE_SEC;
  const doneAt = paintAt + PAINT_SEC;
  const runAt = doneAt + DONE_SEC + SWAP_SEC * SWAPS.length;
  encode(
    [...timed(blankless(a), 0.1), { file: endA, sec: 2.6 }],
    [
      ['tap', 0.1],
      ['card', paintAt],
      ['hatch', doneAt],
      ['start', runAt],
    ],
    join(OUT, 'kamo-cup-shorts-v6a.mp4'),
    RAW,
    'a',
  );
  encode(
    [...timed(blankless(b), 0.1), { file: endB, sec: 2.6 }],
    [
      ['tap', 0.1],
      ['start', BUILD_SEC],
      ['hatch', BUILD_SEC + RACE_SEC],
    ],
    join(OUT, 'kamo-cup-shorts-v6b.mp4'),
    RAW,
    'b',
  );
  say(`ショート案6: ${['a', 'b'].map((k) => join(OUT, `kamo-cup-shorts-v6${k}.mp4`)).join('・')}`);
  if (!process.env.KEEP_RAW) rmSync(RAW, { recursive: true, force: true });
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
}
