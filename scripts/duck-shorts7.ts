/**
 * YouTube ショートの案7（D328）を作る。
 * 6A「文字でカモを描く」は視聴を継続 43.7%・1,090回、6B「1ドットずつ描いたこのカモ、勝てる？」（後ろがレース）は 29.9%・396回だった。
 * 文字や点がカモに変わる出だしは強く、レースは人が離れやすい。一方で、見た人が遊びに来たのは 0.3%（作る過程は「遊びたい」につながりにくい）。
 * そこで、持ち主の「ゲームを遊んでみたいって思えるタイミング」を、強い出だしのまま見せる。5組のレビュー（docs/sns/youtube-shorts.md）を受けて直した。
 * - A「この卵から、どんなカモ？」: 最初のコマから卵がゆれて割れる → 殻が3つに割れて飛び、中のカモは文字の格子 → 文字が色になる → 名前の札 → 4つの卵が次々に割れて、名前つきのちがうカモ → 札「どの子がほしい？」
 * - B「どのカモが勝つ？」: 4羽と作戦（ふつうの言葉）・考える時間 3.5秒 → 1本のコースのレース（前の2羽が飛ばしてばて、3番は2番の真後ろで前が壁、4番が外へ出て差す。最後はゆっくり）→ 答えと着順 → 札「毎時0分の予想レース」
 * 札は「チャンネル名 → リンクから」（ショートの説明のリンクは押されにくい。チャンネルのリンクに kamocup.app を置いた）。下の字は、ショートの部品で隠れない高さに。
 * 撮影と mp4 にするところは scripts/shorts-kit.ts。絵はどれも整数倍（マス目1つを CSS の整数のドット）。
 * 使い方: npx tsx scripts/duck-shorts7.ts [出力のフォルダ]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS } from '../src/web/ui.ts';
import { DUCK_NAMES_V3 } from '../src/core/ducknames.ts';
import { VIEW, encode, grid, looksFor, record, say, shootEnd, timed, type Shot } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sample/video';
const RAW = join(OUT, 'raw-shorts7');
/** 札の下の小さな字（チャンネルのリンクへ）。 */
const FOOT = 'チャンネル名をタップ → リンクから<br>無料・登録なしで遊べます';
/** 空の画面のコマとみなす大きさ（はじめのコマの何倍まで。卵だけの絵は字が少なく小さいので、はじめのコマと同じ大きさまで）。 */
const BLANK_RATIO = 1;
/** 案A: 卵がゆれて割れる秒・殻が飛ぶ秒・文字のカモを見せる秒・色にする秒・名前を見せる秒・4つの卵の秒。 */
const A = { shake: 0.6, burst: 0.3, text: 0.7, paint: 0.9, named: 1.2, many: 3.6 };
/** 案B: 考える秒・レースの秒・答えの秒。 */
const B = { quiz: 3.5, race: 6, answer: 2 };
/** 札を見せる秒。 */
const END_SEC = 1.4;

/** 撮りはじめの、シーンが描く前の空の画面のコマ（ファイルがいちばん小さい）を捨てる。最初のコマから字と絵が出ているように。 */
function blankless(shots: Shot[]): Shot[] {
  const size = (s: Shot) => statSync(s.file).size;
  const blank = size(shots[0]!);
  let k = 0;
  while (k < shots.length - 1 && size(shots[k]!) <= blank * BLANK_RATIO) k++;
  return shots.slice(k);
}

/** 小さな絵のデータ（文字の格子と、文字の意味）。 */
interface SpriteData {
  legend: Record<string, string | null>;
  rows: string[];
}

/** 色の格子を、文字の格子にする（カモのデータの文字。体の色は c、知らない色はパレットの名前の頭文字）。 */
function textOf(g: string[][], body: string): string[] {
  const frames = JSON.parse(readFileSync('assets/kamo/frames.json', 'utf8')) as { legend: Record<string, string | null> };
  const letterOf: Record<string, string> = {};
  for (const [ch, key] of Object.entries(frames.legend)) if (key && COLORS[key]) letterOf[COLORS[key]] ??= ch;
  const keyOf: Record<string, string> = {};
  for (const [key, hex] of Object.entries(COLORS)) keyOf[hex] ??= key;
  return g.map((row) => row.map((col) => (!col ? '.' : col === body ? 'c' : (letterOf[col] ?? (keyOf[col] ?? 'x').charAt(0)))).join(''));
}

/** 格子の中でいちばん多い色（カモの体の色）。 */
function bodyOf(g: string[][]): string {
  const n: Record<string, number> = {};
  for (const row of g) for (const col of row) if (col) n[col] = (n[col] ?? 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]![0];
}

/** 案A をページの中で再生する。終わったら解決する。 */
function sceneEgg(g: {
  egg: string[][];
  heroText: string[];
  hero: string[][];
  heroRun: string[][];
  heroName: string;
  many: { joy: string[][]; name: string }[];
  t: { shake: number; burst: number; text: number; paint: number; named: number; many: number };
}): Promise<void> {
  const cap = document.getElementById('cap')!;
  const sub = document.getElementById('sub')!;
  // 下の字は、ショートの部品（下の2割）で隠れない高さに
  sub.style.top = '468px';
  sub.style.fontSize = '24px';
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
  const H = g.egg.length;
  const W = g.egg[0]!.length;
  const mid = Math.floor(H / 2);
  const ink = '#14141f';
  /** 卵を描く。crack は割れ目の進み（0〜1）。fly は殻が飛ぶ進み（0〜1。1 で上の殻は消える）。 */
  const drawEgg = (x0: number, y0: number, cl: number, crack: number, fly: number) => {
    g.egg.forEach((row, y) =>
      row.forEach((col, x) => {
        if (!col) return;
        if (y < mid) {
          if (fly >= 1) return;
          // 上の殻は3つに割れて、左・上・右へ飛ぶ
          const part = x < W / 3 ? 0 : x < (2 * W) / 3 ? 1 : 2;
          const dx = [-1, 0, 1][part]! * fly * 140;
          const dy = -fly * (part === 1 ? 220 : 150);
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(x0 + x * cl + dx), Math.round(y0 + y * cl + dy), cl, cl);
        } else {
          ctx.fillStyle = col;
          ctx.fillRect(x0 + x * cl, y0 + y * cl, cl, cl);
        }
      }),
    );
    // 割れ目（ぎざぎざ。左から右へ）
    const n = Math.floor(W * crack);
    ctx.fillStyle = ink;
    if (fly === 0) for (let x = 1; x < Math.min(W - 1, n + 1); x++) ctx.fillRect(x0 + x * cl, y0 + (mid - (x % 2)) * cl, cl, cl);
  };
  /** 下の殻のふちに影（カモと殻を分ける）。 */
  const shellShade = (x0: number, y0: number, cl: number) => {
    ctx.fillStyle = '#b8794a';
    for (let x = 1; x < W - 1; x++) ctx.fillRect(x0 + x * cl, y0 + mid * cl, cl, Math.max(2, Math.floor(cl / 3)));
  };
  /** 名前の札。 */
  const nameTag = (name: string, cx: number, y: number, size: number) => {
    ctx.font = `${size}px DotGothic16`;
    const w = Math.ceil(ctx.measureText(name).width) + 16;
    ctx.fillStyle = '#f3ead2';
    ctx.fillRect(Math.round(cx - w / 2), y, w, size + 12);
    ctx.fillStyle = ink;
    ctx.fillRect(Math.round(cx - w / 2), y + size + 9, w, 3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(name, cx, y + 6);
  };
  const ecell = 16;
  const ex = Math.floor((360 - ecell * W) / 2);
  const ey = 150;
  const n = g.heroText.length;
  const hcell = 14;
  const hx = Math.floor((360 - hcell * n) / 2);
  const hy = 56;
  // 生まれたカモの下の殻（カモの足もとに、小さめに）
  const scell = 12;
  const sx = Math.floor((360 - scell * W) / 2);
  const sy = hy + 15 * hcell - mid * scell;
  const BURST_AT = g.t.shake;
  const TEXT_AT = BURST_AT + g.t.burst;
  const PAINT_AT = TEXT_AT + g.t.text;
  const NAMED_AT = PAINT_AT + g.t.paint;
  const MANY_AT = NAMED_AT + g.t.named;
  const END_AT = MANY_AT + g.t.many;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (t < BURST_AT) {
        // 最初のコマから、ゆれて割れ目が走る
        const dx = Math.round(Math.sin(t * 40) * 2) * 4;
        drawEgg(ex + dx, ey, ecell, 0.3 + (0.7 * t) / g.t.shake, 0);
        cap.innerHTML = 'この卵から<br>どんなカモ？';
        sub.textContent = '割れる…！';
      } else if (t < MANY_AT) {
        const fly = Math.min(1, (t - BURST_AT) / g.t.burst);
        // 割れた瞬間に1コマだけ光る
        if (t - BURST_AT < 0.08) {
          ctx.fillStyle = '#fbfaf4';
          ctx.fillRect(0, 0, 360, 410);
        }
        if (t < PAINT_AT + g.t.paint) {
          // 中のカモは、まず文字の格子。左上から色になる
          const wave = t < PAINT_AT ? -1 : Math.min(1, (t - PAINT_AT) / g.t.paint) * (2 * n);
          ctx.font = 'bold 15px DotGothic16';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
              const ch = g.heroText[y]![x]!;
              if (x + y < wave) {
                const col = g.hero[y]![x]!;
                if (col) {
                  ctx.fillStyle = col;
                  ctx.fillRect(hx + x * hcell, hy + y * hcell, hcell, hcell);
                }
              } else if (ch !== '.' && t >= TEXT_AT) {
                ctx.fillStyle = '#fbfaf4';
                ctx.fillRect(hx + x * hcell, hy + y * hcell, hcell, hcell);
                ctx.fillStyle = ink;
                ctx.fillText(ch, hx + x * hcell + hcell / 2, hy + y * hcell + hcell / 2 + 1);
              }
            }
          cap.innerHTML = t < PAINT_AT ? '中から<br>文字が出てきた' : '文字が<br>色になると…';
          sub.textContent = t < PAINT_AT ? 'カモのデータ（16×16）' : '';
        } else {
          // 名前の札。羽をぱたぱた（喜ぶコマと走るコマを交互に）
          draw(Math.floor(t / 0.18) % 2 ? g.heroRun : g.hero, hx, hy, hcell);
          nameTag(g.heroName, 180, 4, 26);
          cap.innerHTML = '生まれた！';
          sub.textContent = '見た目は 1000通り';
        }
        if (fly < 1) drawEgg(ex, ey, ecell, 1, fly);
        else {
          drawEgg(sx, sy, scell, 1, 1);
          shellShade(sx, sy, scell);
        }
      } else {
        // 4つの卵が次々に割れて、名前つきのちがうカモ
        const cl = 8;
        const step = 0.75;
        g.many.forEach((d, i) => {
          const x0 = 10 + (i % 2) * 175;
          const y0 = 4 + Math.floor(i / 2) * 178;
          const at = MANY_AT + 0.15 + i * step;
          const tag = String(i + 1);
          if (t < at) {
            const dx = t > at - 0.4 ? Math.round(Math.sin(t * 40) * 2) * 3 : 0;
            drawEgg(x0 + 40 + dx, y0 + 40, 7, t > at - 0.4 ? (t - (at - 0.4)) / 0.4 : 0, 0);
          } else {
            const fly = Math.min(1, (t - at) / 0.25);
            draw(d.joy, x0 + 18, y0 + 4, cl);
            drawEgg(x0 + 40, y0 + 60, 7, 1, fly);
            shellShade(x0 + 40, y0 + 60, 7);
            nameTag(d.name, x0 + 82, y0 + 134, 18);
          }
          ctx.fillStyle = '#e8503a';
          ctx.fillRect(x0, y0, 26, 28);
          ctx.fillStyle = '#fbfaf4';
          ctx.font = '22px DotGothic16';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, x0 + 13, y0 + 15);
        });
        cap.innerHTML = '毎日0時に<br>新しい卵';
        sub.textContent = 'どの子が ほしい？';
      }
      if (t < END_AT) requestAnimationFrame(frame);
      else done();
    };
    frame();
  });
}

/** 案B をページの中で再生する。終わったら解決する。 */
function sceneQuiz(g: {
  runs: string[][][][];
  joy: string[][];
  labels: string[];
  winner: number;
  order: string;
  t: { quiz: number; race: number; answer: number };
}): Promise<void> {
  const cap = document.getElementById('cap')!;
  const sub = document.getElementById('sub')!;
  sub.style.top = '468px';
  sub.style.fontSize = '24px';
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
  /** キーフレームの間をなめらかにつなぐ。 */
  const at = (keys: [number, number][], u: number): number => {
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1]![0] <= u) k++;
    const [ua, va] = keys[k]!;
    const [ub, vb] = keys[k + 1]!;
    const w = Math.min(1, Math.max(0, (u - ua) / (ub - ua)));
    return va + (vb - va) * (0.5 - 0.5 * Math.cos(w * Math.PI));
  };
  // 前後の位置（みんなの平均からの m）と、横の位置（px。上が内側）。1本のコース
  const X: [number, number][][] = [
    [
      [0, 6],
      [0.35, 16],
      [0.6, 12],
      [0.82, 2],
      [1, -8],
    ],
    [
      [0, 3],
      [0.35, 10],
      [0.6, 8],
      [0.82, 1],
      [1, -4],
    ],
    [
      [0, -2],
      [0.35, -4],
      [0.6, -2],
      [0.82, -9],
      [1, -1],
    ],
    [
      [0, -4],
      [0.35, -14],
      [0.6, -10],
      [0.82, -3],
      [1, 7],
    ],
  ];
  const Y: [number, number][][] = [
    [
      [0, 150],
      [1, 150],
    ],
    [
      [0, 205],
      [1, 205],
    ],
    [
      [0, 260],
      [0.45, 260],
      [0.58, 205],
      [1, 205],
    ],
    [
      [0, 290],
      [0.6, 290],
      [0.75, 322],
      [1, 322],
    ],
  ];
  const LEN = 300;
  const PX = 6;
  const cl = 4;
  const RACE_AT = g.t.quiz;
  const ANSWER_AT = RACE_AT + g.t.race;
  const END_AT = ANSWER_AT + g.t.answer;
  /** レースの進み（最後の 15% はゆっくり）。 */
  const progress = (s: number): number => (s < 0.7 ? (s / 0.7) * 0.85 : 0.85 + ((s - 0.7) / 0.3) * 0.15);
  /** 作戦の札（上にずっと出しておく）。 */
  const legend = () => {
    ctx.fillStyle = '#f3ead2';
    ctx.fillRect(0, 0, 360, 74);
    ctx.fillStyle = '#14141f';
    ctx.fillRect(0, 71, 360, 3);
    ctx.font = '20px DotGothic16';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    g.labels.forEach((label, i) => {
      const x = 8 + (i % 2) * 178;
      const y = 18 + Math.floor(i / 2) * 34;
      ctx.fillStyle = '#e8503a';
      ctx.fillRect(x, y - 13, 24, 26);
      ctx.fillStyle = '#fbfaf4';
      ctx.fillText(String(i + 1), x + 6, y + 1);
      ctx.fillStyle = '#14141f';
      ctx.fillText(label, x + 30, y + 1);
    });
  };
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (t < ANSWER_AT) {
        const u = t < RACE_AT ? 0 : progress(Math.min(1, (t - RACE_AT) / g.t.race));
        const camX = LEN * u * PX - 180;
        // 1本のコース（芝と、流れる白い線）
        ctx.fillStyle = '#86c06b';
        ctx.fillRect(0, 96, 360, 254);
        ctx.fillStyle = '#7bb661';
        ctx.fillRect(0, 96, 360, 8);
        ctx.fillStyle = '#fbfaf4';
        for (let m = Math.floor(camX / 60) * 60; m < camX + 420; m += 60) ctx.fillRect(Math.round(m - camX), 98, 24, 4);
        const fx = Math.round(LEN * PX - camX);
        if (fx < 360)
          for (let y = 96; y < 350; y += 8) {
            ctx.fillStyle = ((y - 96) / 8) % 2 ? '#14141f' : '#fbfaf4';
            ctx.fillRect(fx, y, 8, 8);
          }
        // 奥（上）から順に描く
        const ys = [0, 1, 2, 3].map((i) => at(Y[i]!, u));
        [0, 1, 2, 3]
          .sort((a, b) => ys[a]! - ys[b]!)
          .forEach((i) => {
            const x = Math.round((180 + at(X[i]!, u) * PX) / cl) * cl - 32;
            const y = Math.round(ys[i]! / cl) * cl - 40;
            const fr = g.runs[i]![t < RACE_AT ? 0 : Math.floor(t / 0.12 + i) % 2]!;
            draw(fr, x, y, cl);
            // 番号の札（カモの上）
            ctx.fillStyle = '#e8503a';
            ctx.fillRect(x + 4, y + 2, 20, 22);
            ctx.fillStyle = '#fbfaf4';
            ctx.font = '18px DotGothic16';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), x + 14, y + 14);
            // ばてた汗（前の2羽）
            if (i < 2 && u > 0.5 && Math.floor(t * 6) % 2 === 0) {
              ctx.fillStyle = '#d6ecff';
              ctx.fillRect(x + 30, y + 10, 6, 12);
              ctx.fillRect(x + 40, y + 4, 6, 12);
            }
            // 前が壁（3番の上に「！」）
            if (i === 2 && u >= 0.6 && u < 0.8) {
              ctx.fillStyle = '#e8503a';
              ctx.fillRect(x + 40, y - 6, 22, 30);
              ctx.fillStyle = '#fbfaf4';
              ctx.fillRect(x + 48, y - 1, 6, 14);
              ctx.fillRect(x + 48, y + 16, 6, 4);
            }
          });
        legend();
        if (t < RACE_AT) {
          // 考える時間の帯（へっていく）
          ctx.fillStyle = '#ffc94a';
          ctx.fillRect(0, 342, Math.round(360 * (1 - t / RACE_AT)), 8);
          cap.innerHTML = 'どのカモが<br>勝つ？';
          sub.textContent = '番号をコメントで';
        } else if (u < 0.35) {
          cap.innerHTML = '1と2が<br>飛ばしていく！';
          sub.textContent = 'ペースが 速い';
        } else if (u < 0.6) {
          cap.innerHTML = '1と2が<br>ばててきた…';
          sub.textContent = 'スタミナが 切れそう';
        } else if (u < 0.8) {
          cap.innerHTML = '3は<br>前が壁！';
          sub.textContent = '2の真後ろで 抜けない';
        } else {
          cap.innerHTML = '4が<br>外から！';
          sub.textContent = '';
        }
      } else {
        ctx.fillStyle = '#f3ead2';
        ctx.fillRect(30, 20, 300, 300);
        draw(g.joy, 36 + (Math.floor(t / 0.2) % 2) * 0, 26 - (Math.floor(t / 0.2) % 2) * 12, 18);
        cap.innerHTML = `正解は ${g.winner + 1}<br>${g.labels[g.winner]!}！`;
        sub.textContent = `着順 ${g.order}`;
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
  const egg = JSON.parse(readFileSync('assets/sprites/tamago.json', 'utf8')) as SpriteData;
  const eggGrid = egg.rows.map((row) => row.split('').map((ch) => (egg.legend[ch] ? (COLORS[egg.legend[ch]] ?? '') : '')));
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3 });
  // tsx が関数に名前をつける助け（__name）を、ページにも置く（page.evaluate に渡す関数が使う）
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  // A: この卵から、どんなカモ？（主役は黄色のシルクハット。白い王冠はニワトリに見えると言われた）
  const quizLooks = looksFor(4, 197, 342);
  const heroLook = quizLooks[0]!;
  const hero = grid(heroLook, 'joy');
  // 白・クリームの体は、王冠や小さな絵でニワトリに見えやすいので外す
  const pale = new Set([COLORS.white, COLORS.cream]);
  const many = looksFor(12, 271, 531).filter((l) => l !== heroLook && !pale.has(bodyOf(grid(l, 'joy'))));
  const names = [DUCK_NAMES_V3[1]!, DUCK_NAMES_V3[13]!, DUCK_NAMES_V3[21]!, DUCK_NAMES_V3[7]!, DUCK_NAMES_V3[38]!];
  const a = await record(page, cdp, RAW, 'a', () =>
    page.evaluate(sceneEgg, {
      egg: eggGrid,
      heroText: textOf(hero, bodyOf(hero)),
      hero,
      heroRun: grid(heroLook, 'run1'),
      heroName: names[0]!,
      many: many.slice(0, 4).map((look, i) => ({ joy: grid(look, 'joy'), name: names[i + 1]! })),
      t: A,
    }),
  );
  // B: どのカモが勝つ？（4番の「最後方から」が勝つ）
  const labels = ['ずっと先頭', '前のほう', 'まん中でためる', '最後方から'];
  const winner = 3;
  const looks = [quizLooks[1]!, quizLooks[2]!, quizLooks[3]!, looksFor(1, 1, 610)[0]!];
  const b = await record(page, cdp, RAW, 'b', () =>
    page.evaluate(sceneQuiz, {
      runs: looks.map((look) => [grid(look, 'run1'), grid(look, 'run2')]),
      joy: grid(looks[winner]!, 'joy'),
      labels,
      winner,
      order: '4→3→2→1',
      t: B,
    }),
  );
  const endA = join(RAW, 'end-a.jpg');
  const endB = join(RAW, 'end-b.jpg');
  await shootEnd(page, 'どの子がほしい？\n1〜4でコメント', endA, `毎日0時に、あなたの卵が届く<br>${FOOT}`);
  await shootEnd(page, '毎時0分に\n予想レース（無料pt）', endB, `あなたの予想は当たった？<br>${FOOT}`);
  await browser.close();
  if (errors.length) throw new Error(`ページのエラー: ${errors.join('\n')}`);
  // 効果音: A は割れる・色にする・4つの卵。B は出走・答え
  encode(
    [...timed(blankless(a), 0.1), { file: endA, sec: END_SEC }],
    [
      ['tap', 0.1],
      ['hatch', A.shake],
      ['card', A.shake + A.burst + A.text],
      ['tap', A.shake + A.burst + A.text + A.paint + A.named + 0.15],
    ],
    join(OUT, 'kamo-cup-shorts-v7a.mp4'),
    RAW,
    'a',
  );
  encode(
    [...timed(blankless(b), 0.1), { file: endB, sec: END_SEC }],
    [
      ['tap', 0.1],
      ['start', B.quiz],
      ['hatch', B.quiz + B.race],
    ],
    join(OUT, 'kamo-cup-shorts-v7b.mp4'),
    RAW,
    'b',
  );
  say(`ショート案7: ${['a', 'b'].map((k) => join(OUT, `kamo-cup-shorts-v7${k}.mp4`)).join('・')}`);
  if (!process.env.KEEP_RAW) rmSync(RAW, { recursive: true, force: true });
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
}
