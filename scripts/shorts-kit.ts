/**
 * YouTube ショートを作る道具（案4・案5で共通。D302・D313）。
 * カモのドット絵のデータ（duckGrid）を、撮影のページのキャンバスに整数倍で描き、Chrome の画面の配信でコマを受け取って、ffmpeg で mp4 にする。
 * シーンは、ページの中で動く関数（page.evaluate に渡す）として、それぞれのスクリプトに書く。
 */
import type { CDPSession, Page } from 'playwright';
import { spawnSync } from 'node:child_process';
import { copyFileSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { duckGrid, type Frame } from '../src/web/duck/look.ts';
import { COLORS } from '../src/web/ui.ts';
import { LOOK_COUNT } from '../src/core/ducklooks.ts';
import { SPRITES } from '../src/generated/art.ts';

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/** 画面の大きさ（CSS。録画は3倍にして 1080×1920）。 */
export const VIEW = { width: 360, height: 640 };
/** 音のクレジット（ゲームと同じ）。 */
import { CREDIT } from '../video/kit.ts';

/** 進み具合を1行ずつ書き出す。 */
export function say(m: string): void {
  process.stdout.write(`- ${m}\n`);
}

/** カモ1羽のドット（色の16進の格子。透明は空文字）。 */
export function grid(look: number, frame: Frame): string[][] {
  return duckGrid(look, 0, frame).map((row) => row.map((k) => (k ? (COLORS[k] ?? '') : '')));
}

/** 小さな絵（assets/sprites の名前）のドット（色の16進の格子。透明は空文字）。 */
export function spriteGrid(name: string): string[][] {
  const s = SPRITES[name];
  if (!s) throw new Error(`絵がありません: ${name}`);
  return s.rows.map((row) =>
    row.split('').map((ch) => {
      const k = s.legend[ch];
      return k ? (COLORS[k] ?? '') : '';
    }),
  );
}

/** でたらめでない、見た目の番号の並び（ちがうものを count 羽。step と from で並びを変える）。 */
export function looksFor(count: number, step = 389, from = 71): number[] {
  const out: number[] = [];
  for (let k = 0; out.length < count; k++) {
    const look = (k * step + from) % LOOK_COUNT;
    if (!out.includes(look)) out.push(look);
  }
  return out;
}

/** 撮影のページ（上に字幕の帯・まんなかにキャンバス・下に小さな字。時刻 t 秒の絵を、シーンの決まりで描く）。 */
export const STAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>
body{margin:0;width:360px;height:640px;background:#6fb2e6;overflow:hidden;font-family:'DotGothic16',monospace}
#cap{position:absolute;left:0;right:0;top:0;height:100px;display:flex;align-items:center;justify-content:center;text-align:center;background:#f3ead2;color:#14141f;font-size:30px;line-height:1.25;box-shadow:inset 0 -5px 0 #14141f}
#sub{position:absolute;left:0;right:0;top:530px;text-align:center;color:#14141f;font-size:22px}
canvas{position:absolute;left:0;top:110px;image-rendering:pixelated}
</style></head><body><div id="cap"></div><canvas id="c" width="360" height="410"></canvas><div id="sub"></div></body></html>`;

/** 画面の1コマ（ファイルと、ブラウザが描いた時刻の秒 w と、届いた時刻（手元の時計）の秒 at）。 */
export interface Shot {
  file: string;
  w: number;
  at: number;
}

/** 画面の配信を受け始める（コマは raw/tag-00000.png …。劣化しない PNG で受ける。D350）。返す関数を呼ぶと止まり、書いたコマの一覧が返る。 */
export async function startCapture(cdp: CDPSession, raw: string, tag: string): Promise<() => Promise<Shot[]>> {
  const frames: Shot[] = [];
  /** 届いたコマを書く（撮り終えたら外す。外さないと、次のシーンのコマまで入っていた）。 */
  // コマの時刻は、ブラウザが描いた時刻（metadata.timestamp。秒）を使う。届いた時刻だと、まとめて届いたはじめのコマが、ほぼ0秒になって消えていた（D328）
  const onFrame = (f: { data: string; sessionId: number; metadata?: { timestamp?: number } }) => {
    const file = join(raw, `${tag}-${String(frames.length).padStart(5, '0')}.png`);
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    const at = Date.now() / 1000;
    frames.push({ file, w: f.metadata?.timestamp ?? at, at });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
  };
  cdp.on('Page.screencastFrame', onFrame);
  // JPEG だと、色のまだらとブロックが、ドット絵を大きくしたときに目立った（D350）。コマは 1080×1920 で届く（録画のブラウザを3倍にしている。D351。rec-server.ts）。ほかの道具の 360×640 のコマでも、絵は CSS の整数倍で描いているのでドットは崩れない
  await cdp.send('Page.startScreencast', { format: 'png', maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  return async () => {
    await cdp.send('Page.stopScreencast').catch(() => undefined);
    cdp.off('Page.screencastFrame', onFrame);
    return frames;
  };
}

/** 撮りはじめてから、シーンを再生するまで待つ時間（ミリ秒）。 */
const CAPTURE_WARMUP_MS = 1800;

/** コマを、届いた時刻どおりの長さで並べる（最後のコマは tail 秒）。 */
export function timed(frames: Shot[], tail: number): { file: string; sec: number }[] {
  return frames.map((f, i) => ({ file: f.file, sec: (frames[i + 1]?.w ?? f.w + tail) - f.w }));
}

/** 「このコマを何秒出す」の並びを、30コマ／秒の連番の画像（PNG）にする。材料はすべて PNG（ffmpeg は連番の拡張子で読み方を決めるので、まぜられない。D350）。 */
export function toSequence(entries: { file: string; sec: number }[], directory: string, fps = 30): string {
  const other = entries.find((entry) => !entry.file.endsWith('.png'));
  if (other) throw new Error(`動画の材料は PNG にする（D350）: ${other.file}`);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const total = entries.reduce((a, e) => a + e.sec, 0);
  let k = 0;
  let end = entries[0]?.sec ?? 0;
  const n = Math.max(1, Math.round(total * fps));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / fps;
    while (t >= end && k < entries.length - 1) end += entries[++k]!.sec;
    const to = join(directory, `s${String(i).padStart(5, '0')}.png`);
    try {
      linkSync(entries[k]!.file, to);
    } catch {
      copyFileSync(entries[k]!.file, to);
    }
  }
  return join(directory, 's%05d.png');
}

/** コマの並びと効果音（[名前, 秒]）から、mp4 を作る（BGM はレースの曲）。 */
export function encode(entries: { file: string; sec: number }[], se: [string, number][], out: string, raw: string, tag: string): void {
  const seq = toSequence(entries, join(raw, `seq-${tag}`));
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

/** 終わりの札の下の小さな字（いつもの）。 */
const END_FOOT = 'ブラウザで無料・登録なし<br>毎日0時に新しい卵';

/** 終わりの札の HTML（ゲームと同じ紺の地に、いつものロゴ。問いかけ・kamocup.app を上半分に。foot は下の小さな字）。 */
export function endHtml(question: string, foot = END_FOOT): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>body{margin:0;width:360px;height:640px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:70px;box-sizing:border-box;text-align:center}img{image-rendering:pixelated}.q{font-size:28px;line-height:1.3;background:#f3ead2;color:#14141f;padding:12px 16px;box-shadow:inset 0 0 0 4px #ffc94a}.url{font-size:30px;color:#ffc94a}.small{font-size:15px}.credit{font-size:10px}</style></head><body><div class="q">${question.split('\n').join('<br>')}</div><img src="${LOGO}" style="width:312px" alt="KAMO CUP"><div class="url">kamocup.app</div><div class="small">${foot}</div><div class="credit">${CREDIT}</div></body></html>`;
}

/** 終わりの札を1枚の画像に撮る（foot は下の小さな字。省くといつもの）。 */
export async function shootEnd(page: Page, question: string, file: string, foot?: string): Promise<void> {
  await page.setContent(endHtml(question, foot), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: 'png' });
}

/** 1つのシーンを撮る（ページでシーンを最後まで再生して、コマを返す）。 */
export async function record(page: Page, cdp: CDPSession, raw: string, tag: string, run: () => Promise<void>): Promise<Shot[]> {
  await page.setContent(STAGE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const stop = await startCapture(cdp, raw, tag);
  // 撮りはじめの約1.2秒は、ブラウザがコマを送ってこない。待たずに再生すると、シーンのはじめ（卵が割れるところなど）が撮れていなかった（D328）
  await page.waitForTimeout(CAPTURE_WARMUP_MS);
  await run();
  await page.waitForTimeout(200);
  return stop();
}

/** レース中の自分のカモの場所の1つ（届いた時刻（手元の時計）の秒と、レースの絵の canvas の画素。D341）。 */
export interface MineAt {
  w: number;
  x: number;
  y: number;
}

/** 自分のカモの場所を読む間（ミリ秒）。 */
const MINE_POLL_MS = 100;

/**
 * レース中の自分のカモの場所（canvas の data-mine。D341）を、決まった間ごとに読んで残し始める。返す関数を呼ぶと止まり、読んだ場所の一覧が返る。
 * ロング動画の道具が、自分のカモを追って切り出すのに使う。
 */
export function sampleMine(page: Page): () => MineAt[] {
  const out: MineAt[] = [];
  const timer = setInterval(() => {
    void page
      .evaluate(() => document.querySelector<HTMLCanvasElement>('[data-canvas]')?.dataset.mine ?? '')
      .then((v) => {
        const m = /^(\d+),(\d+)$/.exec(v);
        if (m) out.push({ w: Date.now() / 1000, x: Number(m[1]), y: Number(m[2]) });
      })
      .catch(() => null);
  }, MINE_POLL_MS);
  return () => {
    clearInterval(timer);
    return out;
  };
}
