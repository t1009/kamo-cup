/**
 * YouTube ショートの案5（D313。11/27 からの分）を作る。案4と同じく、ゲームの録画を使わず、カモのドット絵のデータから画面いっぱいの絵を描いて撮る。
 * どれも「最初のコマで問いが分かる・すぐ動く・答えが気になる・コメントは短く答えられる」に合わせた。
 * - A「この卵から、何が生まれる？」: 大きな卵にヒビが入って割れ、カモが出る。3個、だんだん速く → 3羽を並べて「どれが好き？ 1・2・3で」
 * - B「どっちが勝つ？」: 大きなカモ2羽の一騎打ち。ゴールの直前で止めて「AかBでコメント」（答えは固定コメントに）
 * - C「この子の性格は？」: 寝ている子・パンくずに寄る子・空で迷う子。性格を当てる（ゲームの読み当てと同じ）
 * 撮影と mp4 にするところは scripts/shorts-kit.ts。絵はどれも整数倍（マス目1つを CSS の整数のドット）。
 * 使い方: npx tsx scripts/duck-shorts5.ts [出力のフォルダ]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium } from 'playwright';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS } from '../src/web/ui.ts';
import { VIEW, encode, grid, looksFor, record, say, shootEnd, spriteGrid, timed } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/sample/video';
const RAW = join(OUT, 'raw-shorts5');

/** 案A: 卵ごとの長さ（秒。割れるまで）と、生まれたカモを見せる長さ。だんだん速く。 */
const EGG_SEC = [3.4, 2.3, 1.6];
const SHOW_SEC = [1.4, 1.1, 1.0];
/** 案A: 卵の中で、ヒビが入る時（その卵の長さの割合）と、割れる時。 */
const CRACK_AT = [0.3, 0.52, 0.74];
const BURST_AT = 0.92;
/** 案A: 最後に3羽を並べて見せる長さ（秒）。 */
const LINEUP_SEC = 2.4;
/** 案B: 止まるまでの秒と、止まってからの秒。 */
const DUEL_RUN = 7.4;
const DUEL_HOLD = 2.4;
/** 案C: ひとつの性格の長さ（秒）と、答えを出す時（秒）。 */
const QUIRK_SEC = 4.2;
const QUIRK_REVEAL = 2.5;
/** 案C: 最後の「性格は12種類」の長さ（秒）。 */
const QUIRK_OUTRO = 2.0;

/** パンくずの絵（レースの画面と同じ形。src/web/duck/race-view.ts）。 */
const PAN_ROWS = ['01110', '11111', '10101', '11111'];

/** 案A をページの中で再生する。終わったら解決する。 */
function sceneEggs(g: {
  egg: string[][];
  ducks: { no: number; grid: string[][] }[];
  ink: string;
  eggSec: number[];
  showSec: number[];
  crackAt: number[];
  burstAt: number;
  lineup: number;
}): Promise<void> {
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
  // ヒビ（卵の絵の中の座標。ゲームの卵と同じ形）
  const cracks: [number, number][][] = [
    [
      [5, 4],
      [6, 5],
      [5, 6],
    ],
    [
      [7, 6],
      [8, 7],
      [4, 7],
      [3, 8],
    ],
    [
      [9, 8],
      [2, 9],
      [6, 7],
      [10, 8],
    ],
  ];
  const cell = 20;
  const ex = Math.floor((360 - g.egg[0]!.length * cell) / 2);
  const ey = 50;
  const starts: number[] = [];
  let at = 0.1;
  g.eggSec.forEach((s, k) => {
    starts.push(at);
    at += s + g.showSec[k]!;
  });
  const LINE_AT = at;
  const END_AT = LINE_AT + g.lineup;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      // 地面
      ctx.fillStyle = '#7bb661';
      ctx.fillRect(0, 340, 360, 70);
      if (t < LINE_AT) {
        let k = 0;
        while (k < starts.length - 1 && starts[k + 1]! <= t) k++;
        const u = (t - starts[k]!) / g.eggSec[k]!;
        const duck = g.ducks[k]!;
        if (u < g.burstAt) {
          cap.innerHTML = k === 0 ? 'この卵から<br>何が生まれる？' : `${k + 1}個目の卵は…？`;
          sub.textContent = '';
          const step = g.crackAt.filter((a) => u >= a).length;
          // ヒビが入るたびに、少し揺れる（ドット単位で左右に）
          const since = step ? u - g.crackAt[step - 1]! : 1;
          const shake = since < 0.08 ? (Math.floor(since * 100) % 2 ? cell / 2 : -cell / 2) : 0;
          draw(g.egg, ex + shake, ey, cell);
          ctx.fillStyle = g.ink;
          for (let s = 0; s < step; s++) for (const [x, y] of cracks[s]!) ctx.fillRect(ex + shake + x * cell, ey + y * cell, cell, cell);
        } else {
          // 割れた: 殻のかけらが飛び、カモが出る
          const v = t - (starts[k]! + g.eggSec[k]! * g.burstAt);
          cap.innerHTML = '生まれた！';
          sub.textContent = `No.${duck.no} / 1000`;
          draw(duck.grid, 20, 20, cell);
          ctx.fillStyle = '#f3ead2';
          for (let p = 0; p < 8; p++) {
            const ang = (p / 8) * Math.PI * 2;
            const r = 40 + v * 420;
            if (r < 260) ctx.fillRect(Math.round(180 + Math.cos(ang) * r), Math.round(180 + Math.sin(ang) * r * 0.7), cell, cell);
          }
        }
      } else {
        cap.innerHTML = 'どれが好き？<br>1・2・3で';
        sub.textContent = 'コメントで教えて';
        g.ducks.forEach((d, k) => {
          const x0 = 12 + k * 116;
          draw(d.grid, x0, 120, 6);
          ctx.fillStyle = '#14141f';
          ctx.font = '28px DotGothic16';
          ctx.fillText(String(k + 1), x0 + 40, 100);
        });
      }
      if (t < END_AT) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
}

/** 案B をページの中で再生する。終わったら解決する。 */
function sceneDuel(g: { a: string[][][]; b: string[][][]; run: number; hold: number }): Promise<void> {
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
  const cell = 10;
  const size = 16 * cell;
  // 先頭の入れかわり（A が前に出る → B が追いつき前へ → A が盛り返す → 並んで止まる。ドット単位）
  const lead = (t: number): number => {
    const keys: [number, number][] = [
      [0, 0],
      [1.8, 80],
      [3.6, -60],
      [5.4, 40],
      [6.6, -20],
      [g.run, 0],
    ];
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1]![0] <= t) k++;
    const [ta, va] = keys[k]!;
    const [tb, vb] = keys[k + 1]!;
    const u = Math.min(1, Math.max(0, (t - ta) / (tb - ta)));
    return Math.round((va + (vb - va) * (0.5 - 0.5 * Math.cos(u * Math.PI))) / cell) * cell;
  };
  const baseX = 70;
  const finishX = baseX + size + 4;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = Math.min((performance.now() - t0) / 1000, g.run + g.hold);
      const tr = Math.min(t, g.run);
      const stopped = t >= g.run;
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      const d = lead(tr);
      const lanes: [string, string[][][], number, number][] = [
        ['A', g.a, 10, d / 2],
        ['B', g.b, 205, -d / 2],
      ];
      for (const [name, frames, y0, off] of lanes) {
        // 地面（流れる）
        ctx.fillStyle = '#7bb661';
        ctx.fillRect(0, y0 + size - cell, 360, 56);
        ctx.fillStyle = '#5c8d47';
        const shift = Math.floor(tr * 200) % 48;
        for (let x = -48; x < 400; x += 48) ctx.fillRect(x - shift, y0 + size + 16, 16, 8);
        const fr = stopped ? frames[0]! : frames[Math.floor(tr / 0.13) % frames.length]!;
        draw(fr, baseX + Math.round(off), y0, cell);
        ctx.fillStyle = '#14141f';
        ctx.font = '40px DotGothic16';
        ctx.fillText(name, 16, y0 + 56);
      }
      // ゴールの線（最後の2秒で右から近づく）
      const fx = Math.round(finishX + Math.max(0, g.run - tr) * 120);
      if (fx < 360)
        for (let y = 0; y < 410; y += 8) {
          ctx.fillStyle = (y / 8) % 2 ? '#14141f' : '#fbfaf4';
          ctx.fillRect(fx, y, 8, 8);
          ctx.fillStyle = (y / 8) % 2 ? '#fbfaf4' : '#14141f';
          ctx.fillRect(fx + 8, y, 8, 8);
        }
      if (!stopped) {
        cap.innerHTML = 'どっちが勝つ？';
        sub.textContent = `ゴールまで ${Math.max(1, Math.ceil((g.run - tr) * 6))}m`;
      } else {
        cap.innerHTML = 'AかBで<br>コメント！';
        sub.textContent = '答えは固定コメントに';
      }
      if (t < g.run + g.hold) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
}

/** 案C をページの中で再生する。終わったら解決する。 */
function sceneQuirks(g: {
  sleep: string[][];
  run: string[][][];
  fly: string[][][];
  zzz: string[][];
  pan: string[];
  panColor: string;
  sec: number;
  reveal: number;
  outro: number;
  outroDucks: string[][][];
}): Promise<void> {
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
  const cell = 12;
  const size = 16 * cell;
  const cx = Math.floor((360 - size) / 2);
  const groundY = 300;
  const parts = [
    { q: 'スタートなのに…<br>この子の性格は？', a: 'ねぼすけ！', note: '晴れの日は、うとうと' },
    { q: 'レースの途中で…<br>この子の性格は？', a: 'くいしんぼう！', note: 'パンくずに一直線' },
    { q: '空の区間で…<br>この子の性格は？', a: 'まいご！', note: '空でくるくる' },
  ];
  const END_AT = parts.length * g.sec + g.outro;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      const k = Math.floor(t / g.sec);
      const u = t - k * g.sec;
      const part = parts[k];
      ctx.fillStyle = '#6fb2e6';
      ctx.fillRect(0, 0, 360, 410);
      if (part) {
        cap.innerHTML = u < g.reveal ? part.q : part.a;
        sub.textContent = u < g.reveal ? '' : part.note;
        if (k < 2) {
          ctx.fillStyle = '#7bb661';
          ctx.fillRect(0, groundY, 360, 110);
        }
        if (k === 0) {
          // 寝ている: 動かず、Z が上へ
          draw(g.sleep, cx, groundY - size + cell, cell);
          const zy = Math.round(groundY - size - 20 - (u % 1.2) * 30);
          draw(g.zzz, cx + size - 30, zy, 6);
        } else if (k === 1) {
          // 走っていて、パンくずを見つけて止まる
          const stopAt = 1.0;
          const moving = u < stopAt;
          const shift = Math.floor(Math.min(u, stopAt) * 200) % 48;
          ctx.fillStyle = '#5c8d47';
          for (let x = -48; x < 400; x += 48) ctx.fillRect(x - shift, groundY + 30, 16, 8);
          const fr = moving ? g.run[Math.floor(u / 0.13) % g.run.length]! : g.run[Math.floor(u / 0.25) % g.run.length]!;
          const duckX = cx - 40;
          const panX = Math.round(duckX + size - 12 + Math.max(0, stopAt - u) * 200);
          ctx.fillStyle = g.panColor;
          g.pan.forEach((row, y) =>
            row.split('').forEach((b, x) => {
              if (b === '1') ctx.fillRect(panX + x * cell, groundY - (g.pan.length - y) * cell, cell, cell);
            }),
          );
          draw(fr, duckX, groundY - size + cell + (moving ? 0 : (Math.floor(u / 0.25) % 2) * cell), cell);
        } else {
          // 空で、くるくる回る
          const fr = g.fly[Math.floor(u / 0.15) % g.fly.length]!;
          const ang = u * 3.2;
          const x = Math.round((cx + Math.cos(ang) * 70) / cell) * cell;
          const y = Math.round((80 + Math.sin(ang) * 50) / cell) * cell;
          ctx.fillStyle = '#fbfaf4';
          ctx.fillRect(30, 40, 72, 24);
          ctx.fillRect(260, 300, 72, 24);
          draw(fr, x, y, cell);
        }
      } else {
        cap.innerHTML = '性格は12種類<br>走りから当てよう';
        sub.textContent = '';
        ctx.fillStyle = '#7bb661';
        ctx.fillRect(0, groundY, 360, 110);
        g.outroDucks.forEach((d, i) => draw(d, 12 + i * 116, groundY - 96 + 6, 6));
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
  const ink = COLORS.ink ?? '#14141f';
  // A: 卵から3羽
  const eggLooks = looksFor(3, 211, 418);
  const eggs = await record(page, cdp, RAW, 'a', () =>
    page.evaluate(sceneEggs, {
      egg: spriteGrid('tamago'),
      ducks: eggLooks.map((look) => ({ no: look + 1, grid: grid(look, 'joy') })),
      ink,
      eggSec: EGG_SEC,
      showSec: SHOW_SEC,
      crackAt: CRACK_AT,
      burstAt: BURST_AT,
      lineup: LINEUP_SEC,
    }),
  );
  // B: 一騎打ち
  const [lookA, lookB] = looksFor(2, 137, 902) as [number, number];
  const duel = await record(page, cdp, RAW, 'b', () =>
    page.evaluate(sceneDuel, { a: [grid(lookA, 'run1'), grid(lookA, 'run2')], b: [grid(lookB, 'run1'), grid(lookB, 'run2')], run: DUEL_RUN, hold: DUEL_HOLD }),
  );
  // C: 性格
  const [lookS, lookP, lookM, ...outro] = looksFor(6, 523, 77) as [number, number, number, ...number[]];
  const quirks = await record(page, cdp, RAW, 'c', () =>
    page.evaluate(sceneQuirks, {
      sleep: grid(lookS, 'droopy'),
      run: [grid(lookP, 'run1'), grid(lookP, 'run2')],
      fly: [grid(lookM, 'fly1'), grid(lookM, 'fly2')],
      zzz: spriteGrid('zzz'),
      pan: PAN_ROWS,
      panColor: COLORS.wood ?? '#b8794a',
      sec: QUIRK_SEC,
      reveal: QUIRK_REVEAL,
      outro: QUIRK_OUTRO,
      outroDucks: outro.map((look) => grid(look, 'smile')),
    }),
  );
  const endA = join(RAW, 'end-a.jpg');
  const endB = join(RAW, 'end-b.jpg');
  const endC = join(RAW, 'end-c.jpg');
  await shootEnd(page, 'どの子が好き？\n1・2・3で教えて', endA);
  await shootEnd(page, 'AかBか\nコメントで教えて', endB);
  await shootEnd(page, 'ほかにどんな性格が\nありそう？', endC);
  await browser.close();
  if (errors.length) throw new Error(`ページのエラー: ${errors.join('\n')}`);
  // 効果音: A はヒビでタップ・割れてかえる音・並べて札の音。B は出走と、止まって札の音。C は答えごとに札の音・パンで食べる音
  const eggSe: [string, number][] = [];
  let at = 0.1;
  EGG_SEC.forEach((s, k) => {
    for (const c of CRACK_AT) eggSe.push(['tap', at + s * c]);
    eggSe.push(['hatch', at + s * BURST_AT]);
    at += s + SHOW_SEC[k]!;
  });
  eggSe.push(['card', at]);
  encode([...timed(eggs, 0.1), { file: endA, sec: 2.6 }], eggSe, join(OUT, 'kamo-cup-shorts-v5a.mp4'), RAW, 'a');
  encode(
    [...timed(duel, 0.1), { file: endB, sec: 2.6 }],
    [
      ['start', 0.1],
      ['select', DUEL_RUN],
    ],
    join(OUT, 'kamo-cup-shorts-v5b.mp4'),
    RAW,
    'b',
  );
  encode(
    [...timed(quirks, 0.1), { file: endC, sec: 2.6 }],
    [
      ['card', QUIRK_REVEAL],
      ['eat', QUIRK_SEC + 1.0],
      ['card', QUIRK_SEC + QUIRK_REVEAL],
      ['card', QUIRK_SEC * 2 + QUIRK_REVEAL],
    ],
    join(OUT, 'kamo-cup-shorts-v5c.mp4'),
    RAW,
    'c',
  );
  say(`ショート案5: ${['a', 'b', 'c'].map((k) => join(OUT, `kamo-cup-shorts-v5${k}.mp4`)).join('・')}`);
  if (!process.env.KEEP_RAW) rmSync(RAW, { recursive: true, force: true });
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
}
