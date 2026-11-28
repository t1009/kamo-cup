/**
 * ロング動画「KAMO CUP の遊び方」（横 3840×2160・約3分半。D339）を作る。絵コンテは docs/sample/video-plan.pdf。
 * 持ち主の「ロング動画を作って、KAMO CUP のゲーム説明をするショート動画をつくったほうがいい」「（4K で）おねがいします」（2026-11-29）。
 * - 材料1: scripts/duck-video.ts の録画（1羽を KAMO CUP まで遊ぶ。KEEP_RAW=1 で残したコマと見どころの印 raw/session.json）
 * - 材料2: この道具で撮る、初めての人の最初の画面（見本のレースが走る）と、毎時の予想レースの画面
 * - 材料3: ショート 6A（文字でカモを描く）の動画
 * 縦の録画（1080×1920）を縮めずに真ん中に置き、左に章の一覧、右に大きな字幕を出す（ドット絵を整数倍のまま保つため。トレーラー D288 と同じ形）。
 * 声は入れない。BGM はゲームと同じ素材（魔王魂）。
 * 使い方: npm run build してから
 *   KEEP_RAW=1 VIDEO_DAY=YYYY-MM-DD npx tsx scripts/duck-video.ts <作業のフォルダ>/sample.mp4
 *   npx tsx scripts/duck-guide-video.ts <作業のフォルダ>/raw <出力先の mp4>
 */
import { chromium, type Page } from 'playwright';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { CREDIT, VIEW, say, startCapture, toSequence, type Shot } from './shorts-kit.ts';

const RAW = path.resolve(process.argv[2] ?? 'docs/sample/video/raw');
const OUT = path.resolve(process.argv[3] ?? 'docs/sample/video/kamo-cup-guide.mp4');
const WORK = path.join(RAW, 'guide');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/** 撮影のサーバー（duck-video.ts の 8796 と分ける）。 */
const PORT = 8791;
const BASE = `http://localhost:${PORT}`;
/** 横長の画面（CSS。2倍で 3840×2160）。 */
const WIDE = { width: 1920, height: 1080 };
/** 縦の録画を置く位置（画素。3840×2160 の中で、1080×1920 をまん中に）。 */
const PHONE_AT = { x: 1380, y: 120 };
/** 6A の動画（材料3）。 */
const V6A = path.resolve('docs/sample/video/kamo-cup-shorts-v6a.mp4');
/** 1秒あたりのコマ。 */
const FPS = 30;

/** 録画のコマ（t はブラウザが描いた時刻、w は届いた時刻）と、見どころの印（手元の時計）。 */
interface Session {
  frames: { file: string; t: number; w: number }[];
  marks: { name: string; w: number }[];
}

/** 場面の材料: 録画の印から印まで（at は何番目の印か。plus は印からずらす秒）・撮った動き・静止画・6A の動画。 */
type Source =
  | { kind: 'rec'; from: string; fromAt?: number; fromPlus?: number; sec: number }
  | { kind: 'clip'; name: 'first' | 'predict'; sec: number }
  | { kind: 'v6a'; from: number; sec: number };

/** 1つの場面（章の名前・右の大きな字幕・材料）。 */
interface Scene {
  chapter: string;
  caption: string;
  src: Source;
}

/** 章の並び（左の一覧に出す。説明欄の章の時刻も、この順）。 */
const CHAPTERS = ['つかみ', '何のゲーム？', '1日の流れ', '得意を読む', '調教とエサ', 'G1 へ', 'KAMO CUP と予想', '引退カード', '作り方'];

/** 台本（絵コンテ docs/sample/video-plan.pdf のとおり）。秒は、その場面を出す長さ。 */
const SCENES: Scene[] = [
  { chapter: 'つかみ', caption: 'このカモは\n今日生まれて\n今日引退しました', src: { kind: 'rec', from: 'cupGoal', fromPlus: -3, sec: 7 } },
  { chapter: 'つかみ', caption: '最後は「上位〇%」の\n引退カード', src: { kind: 'rec', from: 'card', sec: 5 } },
  { chapter: '何のゲーム？', caption: 'ドット絵のカモを\n育てて、レースに出す\n\nブラウザで無料\n登録なし', src: { kind: 'clip', name: 'first', sec: 12 } },
  { chapter: '1日の流れ', caption: '毎日0時に\n新しい卵が届く\n\nタップして割る', src: { kind: 'rec', from: 'egg', sec: 7 } },
  { chapter: '1日の流れ', caption: '名前をつけて\nすぐ1戦目', src: { kind: 'rec', from: 'named', sec: 9 } },
  { chapter: '1日の流れ', caption: 'はじめは\n「出走」を押すだけ\n\nコースは\n陸・水・空の3区間', src: { kind: 'rec', from: 'race', fromAt: 0, sec: 9 } },
  { chapter: '得意を読む', caption: 'どの区間が得意かは\n隠れている\n\n区間の順位で読む', src: { kind: 'rec', from: 'race', fromAt: 1, sec: 12 } },
  { chapter: '得意を読む', caption: '2戦目からは\nレース・調教・エサを\n自分で選べる', src: { kind: 'rec', from: 'paddock2', sec: 5 } },
  {
    chapter: '調教とエサ',
    caption: 'いちばん長い区間を\n鍛えると効く\n\n合うエサで\n伸びが大きい',
    src: { kind: 'rec', from: 'paddock2', fromPlus: 5, sec: 6 },
  },
  { chapter: 'G1 へ', caption: '勝てば上のクラスへ\n未勝利 → L → 重賞 → G1', src: { kind: 'rec', from: 'up', fromAt: 1, fromPlus: -2, sec: 9 } },
  { chapter: 'G1 へ', caption: '負けが続くと引退\nその日のうちに\nどこまで行けるか', src: { kind: 'rec', from: 'race', fromAt: 3, sec: 10 } },
  { chapter: 'G1 へ', caption: 'G1 を勝ったら\nKAMO CUP の出走権', src: { kind: 'rec', from: 'g1Goal', fromPlus: -4, sec: 10 } },
  { chapter: 'KAMO CUP と予想', caption: 'KAMO CUP は\n走ったら引退の\n最後の1戦', src: { kind: 'rec', from: 'cupAsk', sec: 8 } },
  { chapter: 'KAMO CUP と予想', caption: '10羽立て\n名物のカモも出てくる', src: { kind: 'rec', from: 'cupStart', sec: 14 } },
  {
    chapter: 'KAMO CUP と予想',
    caption: '毎時0分は予想レース\n無料の pt で1羽を予想\n\n当てた人が少ないほど\n高配当',
    src: { kind: 'clip', name: 'predict', sec: 10 },
  },
  { chapter: '引退カード', caption: '引退したら\n隠れた得意を読み当て', src: { kind: 'rec', from: 'farewell', fromPlus: 2, sec: 12 } },
  { chapter: '引退カード', caption: '結果は「上位〇%」\n答えは載らないので\nそのままシェア', src: { kind: 'rec', from: 'card', sec: 9 } },
  { chapter: '作り方', caption: '絵は画像生成なし\n文字の格子で\n1ドットずつ', src: { kind: 'v6a', from: 0, sec: 9 } },
  { chapter: '作り方', caption: '1000種類のカモ\nみんな走る', src: { kind: 'v6a', from: 9, sec: 5 } },
];

/** 横長の背景の CSS（ゲームと同じ紺・字・色）。 */
const WIDE_CSS = `body{margin:0;width:1920px;height:1080px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;overflow:hidden;position:relative}
img{image-rendering:pixelated}
.left{position:absolute;left:60px;top:70px;width:560px}
.left ol{list-style:none;margin:36px 0 0;padding:0;font-size:30px;line-height:2}
.left li{color:#6c7196}.left li.on{color:#ffc94a}.left li.on::before{content:'▶ '}
.right{position:absolute;left:1270px;top:0;width:610px;height:1080px;display:flex;align-items:center}
.cap{font-size:54px;line-height:1.5;color:#ffc94a;text-shadow:0 4px 0 #14141f;white-space:pre-line}
.url{position:absolute;left:60px;bottom:60px;font-size:40px;color:#ffc94a}
.credit{position:absolute;right:40px;bottom:24px;font-size:16px;color:#8a8fae}
.phone{position:absolute;left:690px;top:60px;width:540px;height:960px;box-shadow:0 0 0 6px #14141f,0 0 0 10px #ffc94a}
.center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:40px;text-align:center}
.big{font-size:72px;line-height:1.4;color:#ffc94a}`;

/** フォントの読み込みつきの HTML の頭。 */
const head = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>${WIDE_CSS}</style></head><body>`;

/** 場面の背景（左に章の一覧・右に字幕・まん中にスマホの枠。スマホの中身は ffmpeg で重ねる）。 */
function sideHtml(logo: string, chapter: string, caption: string): string {
  const list = CHAPTERS.map((c) => `<li class="${c === chapter ? 'on' : ''}">${c}</li>`).join('');
  return `${head}<div class="left"><img src="${logo}" style="width:468px" alt="KAMO CUP"><ol>${list}</ol></div><div class="phone"></div><div class="right"><div class="cap">${caption}</div></div><div class="url">kamocup.app</div><div class="credit">${CREDIT}</div></body></html>`;
}

/** 終わりの札。 */
function endHtml(logo: string): string {
  return `${head}<div class="center"><img src="${logo}" style="width:624px" alt="KAMO CUP"><div class="big">毎日0時に、新しい卵<br>ブラウザで無料・登録なし</div><div class="big">kamocup.app</div></div><div class="credit">${CREDIT}</div></body></html>`;
}

/** 撮影のサーバーを起こす（中身は空・時計はいま）。 */
function startServer(): ChildProcess {
  return spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'guide', RATE_LIMIT_PER_MIN: '10000', KAMO_ADS: 'off' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** サーバーが画面を返すまで待つ。 */
async function ready(): Promise<void> {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) return;
    } catch {
      // 起動中
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('サーバーが起きません');
}

/** 撮ったコマを、届いた時刻どおりの長さで並べ、全体を sec 秒にそろえる（足りなければ最後のコマをのばす）。 */
function fit(frames: { file: string; t: number }[], sec: number): { file: string; sec: number }[] {
  const out: { file: string; sec: number }[] = [];
  let used = 0;
  for (const [i, f] of frames.entries()) {
    const next = frames[i + 1];
    const d = next ? next.t - f.t : sec - used;
    const take = Math.min(d, sec - used);
    if (take <= 0) break;
    out.push({ file: f.file, sec: take });
    used += take;
  }
  const last = out.at(-1);
  if (last && used < sec) last.sec += sec - used;
  return out;
}

/** 初めての人の最初の画面（見本のレースが走る）と、毎時の予想レースの画面を撮る。 */
async function shootClips(page: Page): Promise<Record<'first' | 'predict', Shot[]>> {
  const cdp = await page.context().newCDPSession(page);
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-demo-race]');
  const stopFirst = await startCapture(cdp, WORK, 'first');
  await page.waitForTimeout(14_000);
  const first = await stopFirst();
  await page.click('[data-predict]');
  await page.waitForSelector('[data-pk]');
  await page.waitForTimeout(800);
  const stopPredict = await startCapture(cdp, WORK, 'predict');
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 420);
  await page.waitForTimeout(9000);
  const predict = await stopPredict();
  return { first, predict };
}

/** 6A の動画を、30コマ／秒の画像に書き出す。 */
function v6aFrames(): { file: string; t: number }[] {
  const directory = path.join(WORK, 'v6a');
  mkdirSync(directory, { recursive: true });
  const r = spawnSync(
    FFMPEG,
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', V6A, '-vf', `fps=${FPS},scale=1080:1920:flags=neighbor`, '-q:v', '2', path.join(directory, 'v%05d.jpg')],
    {
      stdio: 'inherit',
    },
  );
  if (r.status !== 0) throw new Error('6A の動画を読めませんでした');
  return readdirSync(directory)
    .filter((f) => f.endsWith('.jpg'))
    .toSorted((a, b) => a.localeCompare(b))
    .map((f, i) => ({ file: path.join(directory, f), t: i / FPS }));
}

/** 横長の背景を1枚撮る。 */
async function shootWide(page: Page, html: string, file: string): Promise<void> {
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: 'jpeg', quality: 95 });
}

/** 場面ごとのスマホの中身（コマの並び）を作る。 */
function phoneEntries(
  s: Scene,
  session: Session,
  clips: Record<'first' | 'predict', Shot[]>,
  v6a: { file: string; t: number }[],
): { file: string; sec: number }[] {
  const source = s.src;
  if (source.kind === 'clip')
    return fit(
      clips[source.name].map((f) => ({ file: f.file, t: f.w })),
      source.sec,
    );
  if (source.kind === 'v6a')
    return fit(
      v6a.filter((f) => f.t >= source.from),
      source.sec,
    );
  // 録画: 印（手元の時計）→ コマの時刻（ブラウザの時計）にずらす
  const off = session.frames.reduce((a, f) => a + (f.t - f.w), 0) / session.frames.length;
  const mk = session.marks.filter((m) => m.name === source.from)[source.fromAt ?? 0];
  if (!mk) throw new Error(`見どころの印がありません: ${source.from}（${source.fromAt ?? 0}番目）`);
  const from = mk.w + off + (source.fromPlus ?? 0);
  const start = Math.max(0, session.frames.findIndex((f) => f.t > from) - 1);
  return fit(session.frames.slice(start), source.sec);
}

/** ffmpeg で、背景とスマホの中身を重ね、BGM をつけて書き出す。 */
function encode(phoneSeq: string, backSeq: string, total: number): void {
  const bgm = path.resolve('src/web/public/sound/bgm/home.mp3');
  const fade = (total - 2).toFixed(2);
  const r = spawnSync(
    FFMPEG,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-i',
      backSeq,
      '-framerate',
      String(FPS),
      '-i',
      phoneSeq,
      '-stream_loop',
      '-1',
      '-i',
      bgm,
      '-filter_complex',
      `[1:v]scale=1080:1920:flags=neighbor[ph];[0:v][ph]overlay=${PHONE_AT.x}:${PHONE_AT.y},format=yuv420p[v];[2:a]volume=0.45,afade=t=out:st=${fade}:d=2[a]`,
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
      '18',
      '-tune',
      'animation',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      OUT,
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Error('ffmpeg でロング動画を作れませんでした');
}

/** 章の時刻（説明欄に貼る形）。 */
function chapterTimes(): string[] {
  let t = 0;
  const out: string[] = [];
  for (const s of SCENES) {
    if (!out.some((x) => x.endsWith(` ${s.chapter}`))) out.push(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')} ${s.chapter}`);
    t += s.src.sec;
  }
  return out;
}

/** 終わりの札を出す秒。 */
const END_SEC = 6;

const sessionFile = path.join(RAW, 'session.json');
if (!existsSync(sessionFile)) throw new Error(`${sessionFile} がありません（KEEP_RAW=1 で duck-video.ts を先に動かす）`);
const session = JSON.parse(readFileSync(sessionFile, 'utf8')) as Session;
mkdirSync(WORK, { recursive: true });
const logo = `data:image/png;base64,${readFileSync(path.resolve('src/web/public/kamo-cup-title.png')).toString('base64')}`;
const server = startServer();
const browser = await chromium.launch({ channel: 'msedge' });
try {
  await ready();
  const phone = await (await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, locale: 'ja-JP' })).newPage();
  const clips = await shootClips(phone);
  const v6a = v6aFrames();
  const wide = await (await browser.newContext({ viewport: WIDE, deviceScaleFactor: 2 })).newPage();
  const phoneAll: { file: string; sec: number }[] = [];
  const backAll: { file: string; sec: number }[] = [];
  for (const [k, s] of SCENES.entries()) {
    const back = path.join(WORK, `back-${k}.jpg`);
    await shootWide(wide, sideHtml(logo, s.chapter, s.caption), back);
    const entries = phoneEntries(s, session, clips, v6a);
    phoneAll.push(...entries);
    backAll.push({ file: back, sec: entries.reduce((sum, entry) => sum + entry.sec, 0) });
  }
  // 終わりの札。スマホの場所には、札の同じ部分を切り出して重ねる（重ねても札がそのまま見える）
  const end = path.join(WORK, 'end.jpg');
  await shootWide(wide, endHtml(logo), end);
  const endPhone = path.join(WORK, 'end-phone.jpg');
  const crop = spawnSync(
    FFMPEG,
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', end, '-vf', `crop=1080:1920:${PHONE_AT.x}:${PHONE_AT.y}`, '-q:v', '2', endPhone],
    {
      stdio: 'inherit',
    },
  );
  if (crop.status !== 0) throw new Error('終わりの札を切り出せませんでした');
  backAll.push({ file: end, sec: END_SEC });
  phoneAll.push({ file: endPhone, sec: END_SEC });
  const total = backAll.reduce((sum, entry) => sum + entry.sec, 0);
  encode(toSequence(phoneAll, path.join(WORK, 'seq-phone')), toSequence(backAll, path.join(WORK, 'seq-back')), total);
  say(`ロング動画（${Math.round(total)}秒）: ${OUT}（${Math.round(statSync(OUT).size / 1e6)}MB）`);
  say(`章: ${chapterTimes().join(' / ')}`);
} finally {
  await browser.close();
  server.kill();
}
