/**
 * ロング動画「KAMO CUP の遊び方」（横 3840×2160・約1分半。D339・D340）を作る。
 * 持ち主の「ロング動画を作って、KAMO CUP のゲーム説明をするショート動画をつくったほうがいい」「（4K で）おねがいします」（2026-11-29）。
 * 見本1（3分・章の一覧つき）は5組のレビューで「画面が小さい・長い・説明書」だったので、持ち主の「A」で、1羽の一生を90秒ほどで見せる形にした（D340）。
 * - 材料1: scripts/duck-video.ts の録画（1羽を KAMO CUP まで遊ぶ。KEEP_RAW=1 で残したコマ・見どころの印・レースの絵の場所 raw/session.json）
 * - 材料2: この道具で撮る、毎時の予想レースの画面
 * - 材料3: ショート 6A（文字でカモを描く）の動画
 * 場面ごとに、画面の大事なところ（レースの絵・卵・引退カードなど）を切り出し、整数倍で大きく出す（ドット絵を半端に縮めない）。字幕は下の帯に大きく、1つ6秒まで。
 * 声は入れない。BGM はゲームと同じ素材（魔王魂）。
 * 使い方: npm run build してから
 *   KEEP_RAW=1 VIDEO_DAY=YYYY-MM-DD npx tsx scripts/duck-video.ts <作業のフォルダ>/sample.mp4
 *   npx tsx scripts/duck-guide-video.ts <作業のフォルダ>/raw <出力先の mp4>
 */
import { chromium, type Page } from 'playwright';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CREDIT, VIEW, say, startCapture, toSequence, type Shot } from './shorts-kit.ts';

const RAW = path.resolve(process.argv[2] ?? 'docs/sample/video/raw');
const OUT = path.resolve(process.argv[3] ?? 'docs/sample/video/kamo-cup-guide.mp4');
const WORK = path.join(RAW, 'guide');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/** 撮影のサーバー（duck-video.ts の 8796 と分ける）。 */
const PORT = 8791;
const BASE = `http://localhost:${PORT}`;
/** 動画の大きさ（画素）。 */
const FRAME = { width: 3840, height: 2160 };
/** 上の絵の場所の高さ（画素）。下の残りは字幕の帯。 */
const PICTURE_H = 1650;
/** 録画の倍率（CSS の 360×640 を3倍で 1080×1920 に録っている）。 */
const REC_SCALE = 3;
/** 6A の動画（材料3）。 */
const V6A = path.resolve('docs/sample/video/kamo-cup-shorts-v6a.mp4');
/** 1秒あたりのコマ。 */
const FPS = 30;
/** 終わりの札を出す秒。 */
const END_SEC = 5;

/**
 * 切り出す場所（録画の CSS の座標）。'race' は録画の道具が覚えたレースの絵の場所。
 * 'follow' は自分のカモのまわり（D341。5組のレビューの「自分のカモがどれか分からない」。カモの上の黄色い ▼ も大きく映る）。
 */
type Crop = { x: number; y: number; w: number; h: number } | 'race' | 'follow';

/** 自分のカモを追うときの切り出しの大きさ（CSS。4倍で 2880×1620）。 */
const FOLLOW = { w: 240, h: 135 };
/** 自分のカモの絵の中心（描いた場所から、ドット）。 */
const MINE_CENTER = { x: 8, y: 2 };
/** レースの絵の、ドット1つの CSS の大きさ（2倍で描いている）。 */
const RACE_DOT = 2;
/** 追うカメラのなめらかさ（1コマで、目あてとの差の何割だけ寄せるか）。 */
const FOLLOW_EASE = 0.15;

/** 録画のコマ（t はブラウザが描いた時刻、w は届いた時刻）・見どころの印（手元の時計）・レースの絵の場所（CSS）・自分のカモの場所（D341）。 */
interface Session {
  frames: { file: string; t: number; w: number }[];
  marks: { name: string; w: number }[];
  raceRect: { x: number; y: number; width: number; height: number } | null;
  mine?: { w: number; x: number; y: number }[];
}

/** 場面の材料: 録画の印から（at は何番目の印か。-1 は最後の印。plus は印からずらす秒）・予想の画面・6A の動画。 */
type Source = { kind: 'rec'; from: string; fromAt?: number; fromPlus?: number } | { kind: 'predict' } | { kind: 'v6a'; from: number };

/** 1つの場面（字幕・材料・切り出す場所・秒）。freeze は印のコマで止める。badge は絵の上に大きく重ねる字（D341。G1 のゴールの「1着！」）。 */
interface Scene {
  caption: string;
  src: Source;
  crop: Crop;
  sec: number;
  freeze?: true;
  badge?: string;
}

/** 画面の上のほうの説明（勝ち上がり・結果など。見出しから絵まで。高さ 180 なら3倍で出せる）。 */
const TOP: Crop = { x: 0, y: 110, w: 360, h: 180 };
/** 引退カードのところ。 */
const CARD: Crop = { x: 0, y: 220, w: 360, h: 180 };

/**
 * 台本（1羽の一生。字幕は1つ6秒まで）。G1 のレースは最後まで録ってあるので、区間の場面は G1 のゴールの印から戻って取る
 * （ほかのレースは途中で飛ばしている。何戦目に G1 かは、録るカモで変わる）。
 */
const SCENES: Scene[] = [
  { caption: '文字の格子から、カモが生まれる', src: { kind: 'v6a', from: 1 }, crop: { x: 20, y: 140, w: 320, h: 270 }, sec: 4 },
  { caption: 'このカモは、今日生まれて今日引退した', src: { kind: 'rec', from: 'card', fromPlus: 1 }, crop: CARD, sec: 5 },
  { caption: '毎日0時に、新しい卵が届く', src: { kind: 'rec', from: 'egg' }, crop: { x: 0, y: 360, w: 360, h: 180 }, sec: 5 },
  { caption: '割って、名前をつけたら、すぐ出走', src: { kind: 'rec', from: 'named', fromPlus: -1.5 }, crop: { x: 0, y: 150, w: 360, h: 180 }, sec: 5 },
  { caption: 'コースは陸・水・空の3つの区間', src: { kind: 'rec', from: 'g1Goal', fromPlus: -16 }, crop: 'follow', sec: 6 },
  { caption: 'どの区間が得意かは、隠れている', src: { kind: 'rec', from: 'g1Goal', fromPlus: -10 }, crop: 'follow', sec: 6 },
  { caption: '勝てば、上のクラスへ', src: { kind: 'rec', from: 'race', fromPlus: 4 }, crop: TOP, sec: 5 },
  { caption: 'その日のうちに、未勝利 → 重賞 → G1', src: { kind: 'rec', from: 'up', fromAt: -1, fromPlus: -1 }, crop: TOP, sec: 5 },
  { caption: 'G1 のゴール前', src: { kind: 'rec', from: 'g1Goal', fromPlus: -4 }, crop: 'follow', sec: 4 },
  { caption: 'G1 で1着！ KAMO CUP の出走権', src: { kind: 'rec', from: 'g1Goal', fromPlus: 0.3 }, crop: 'race', sec: 3, freeze: true, badge: '1着！' },
  { caption: '最後の1戦 KAMO CUP。10羽立て', src: { kind: 'rec', from: 'cupStart', fromPlus: 2 }, crop: 'follow', sec: 6 },
  { caption: 'ゴール前の競り合い', src: { kind: 'rec', from: 'cupGoal', fromPlus: -5 }, crop: 'follow', sec: 6 },
  { caption: '毎時0分は予想レース。当てた人が少ないほど高配当', src: { kind: 'predict' }, crop: { x: 0, y: 0, w: 360, h: 180 }, sec: 6 },
  { caption: '結果は引退カードに。答えは伏せてシェア', src: { kind: 'rec', from: 'card', fromPlus: 1.5 }, crop: CARD, sec: 6 },
];

/** 横長の札の CSS（ゲームと同じ紺・字・色。CSS の 1920×1080 を2倍で撮る）。 */
const WIDE_CSS = `body{margin:0;width:1920px;height:1080px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;overflow:hidden;position:relative}
img{image-rendering:pixelated}
.band{position:absolute;left:0;right:0;top:${PICTURE_H / 2}px;bottom:0;background:#14141f;box-shadow:inset 0 4px 0 #ffc94a;display:flex;align-items:center;justify-content:center}
.cap{font-size:64px;line-height:1.35;color:#ffc94a;text-align:center;padding:0 60px}
.tag{position:absolute;right:28px;bottom:16px;font-size:22px;color:#ffc94a}
.credit{position:absolute;left:28px;bottom:16px;font-size:14px;color:#8a8fae}
.center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:40px;text-align:center}
.big{font-size:72px;line-height:1.4;color:#ffc94a}`;

/** フォントの読み込みつきの HTML の頭。 */
const head = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>${WIDE_CSS}</style></head><body>`;

/** 場面の背景（下に字幕の帯。上の絵は ffmpeg で重ねる）。 */
const sceneHtml = (caption: string): string =>
  `${head}<div class="band"><div class="cap">${caption}</div><div class="tag">kamocup.app</div><div class="credit">${CREDIT}</div></div></body></html>`;

/** 終わりの札。 */
const endHtml = (logo: string): string =>
  `${head}<div class="center"><img src="${logo}" style="width:624px" alt="KAMO CUP"><div class="big">毎日0時に、新しい卵<br>ブラウザで無料・登録なし</div><div class="big">kamocup.app</div></div><div class="credit">${CREDIT}</div></body></html>`;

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

/** コマを、届いた時刻どおりの長さで並べ、全体を sec 秒にそろえる（足りなければ最後のコマをのばす）。 */
function fit(frames: { file: string; t: number }[], sec: number): { file: string; sec: number }[] {
  const out: { file: string; sec: number }[] = [];
  let used = 0;
  for (const [i, f] of frames.entries()) {
    const next = frames[i + 1];
    const take = Math.min(next ? next.t - f.t : sec - used, sec - used);
    if (take <= 0) break;
    out.push({ file: f.file, sec: take });
    used += take;
  }
  const last = out.at(-1);
  if (last && used < sec) last.sec += sec - used;
  return out;
}

/** 毎時の予想レースの画面を撮る（初めての人の画面の「予想レースだけ見る」から開く）。 */
async function shootPredict(page: Page): Promise<Shot[]> {
  const cdp = await page.context().newCDPSession(page);
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-predict]');
  await page.waitForSelector('[data-pk]');
  // 説明の字ではなく、出走表（カモと倍率）が見えるところまで動かす（D341。5組のレビューの「予想の画面が字の壁」）
  await page
    .locator('.pick-race')
    .first()
    .evaluate((element) => element.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(800);
  const stop = await startCapture(cdp, WORK, 'predict');
  await page.waitForTimeout(7000);
  return stop();
}

/** 6A の動画を、30コマ／秒の画像に書き出す。 */
function v6aFrames(): { file: string; t: number }[] {
  const directory = path.join(WORK, 'v6a');
  mkdirSync(directory, { recursive: true });
  const r = spawnSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', V6A, '-vf', `fps=${FPS}`, '-q:v', '2', path.join(directory, 'v%05d.jpg')], {
    stdio: 'inherit',
  });
  if (r.status !== 0) throw new Error('6A の動画を読めませんでした');
  return readdirSync(directory)
    .filter((f) => f.endsWith('.jpg'))
    .toSorted((a, b) => a.localeCompare(b))
    .map((f, i) => ({ file: path.join(directory, f), t: i / FPS }));
}

/** 絵の上に重ねる大きな字（すきとおった画像。D341）を撮る。 */
async function shootBadge(page: Page, text: string, file: string): Promise<void> {
  await page.setContent(
    `${head.replace('background:#1e2140', 'background:transparent')}<div style="position:absolute;left:0;right:0;top:40px;display:flex;justify-content:center"><div style="font-size:200px;color:#ffc94a;padding:10px 60px;background:#14141f;box-shadow:inset 0 0 0 8px #ffc94a">${text}</div></div></body></html>`,
    { waitUntil: 'networkidle' },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: 'png', omitBackground: true });
}

/** 横長の札を1枚撮る。 */
async function shootWide(page: Page, html: string, file: string): Promise<void> {
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: 'jpeg', quality: 95 });
}

/** 場面のコマの並びを作る。 */
function sceneFrames(s: Scene, session: Session, predict: Shot[], v6a: { file: string; t: number }[]): { file: string; sec: number }[] {
  const source = s.src;
  if (source.kind === 'predict')
    return fit(
      predict.map((f) => ({ file: f.file, t: f.w })),
      s.sec,
    );
  if (source.kind === 'v6a')
    return fit(
      v6a.filter((f) => f.t >= source.from),
      s.sec,
    );
  // 録画: 印（手元の時計）→ コマの時刻（ブラウザの時計）にずらす
  const off = session.frames.reduce((sum, f) => sum + (f.t - f.w), 0) / session.frames.length;
  const mk = session.marks.filter((m) => m.name === source.from).at(source.fromAt ?? 0);
  if (!mk) throw new Error(`見どころの印がありません: ${source.from}（${source.fromAt ?? 0}番目）`);
  const from = mk.w + off + (source.fromPlus ?? 0);
  const start = Math.max(0, session.frames.findIndex((f) => f.t > from) - 1);
  // 止める場面（G1 のゴールの「1着！」）は、印のコマを出しつづける
  if (s.freeze) return [{ file: session.frames[start]!.file, sec: s.sec }];
  return fit(session.frames.slice(start), s.sec);
}

/** 出力のコマ（30コマ／秒）ごとに、出す録画のコマが届いた時刻（手元の時計の秒）を並べる（toSequence と同じ決め方）。 */
function arrivalPerFrame(entries: { file: string; sec: number }[], session: Session): number[] {
  const arrived = new Map(session.frames.map((f) => [f.file, f.w]));
  const total = entries.reduce((sum, entry) => sum + entry.sec, 0);
  const n = Math.max(1, Math.round(total * FPS));
  const out: number[] = [];
  let k = 0;
  let end = entries[0]?.sec ?? 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / FPS;
    while (t >= end && k < entries.length - 1) end += entries[++k]!.sec;
    out.push(arrived.get(entries[k]!.file) ?? 0);
  }
  return out;
}

/** v を lo から hi のあいだに収める。 */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 自分のカモを追う切り出しの左上（CSS）を、出力のコマごとに決める（自分のカモの場所の記録から。なめらかに寄せる）。 */
function followPositions(times: number[], session: Session): { x: number; y: number }[] {
  const rect = session.raceRect;
  if (!rect) throw new Error('レースの絵の場所がありません（duck-video.ts を録り直す）');
  const mine = session.mine ?? [];
  const out: { x: number; y: number }[] = [];
  let at = 0;
  let current: { x: number; y: number } | null = null;
  for (const w of times) {
    while (at < mine.length - 1 && mine[at + 1]!.w <= w) at++;
    const m = mine[at];
    const cx = m ? rect.x + (m.x + MINE_CENTER.x) * RACE_DOT : rect.x + rect.width / 2;
    const cy = m ? rect.y + (m.y + MINE_CENTER.y) * RACE_DOT : rect.y + rect.height / 2;
    const want = {
      x: clamp(cx - FOLLOW.w / 2, rect.x, rect.x + rect.width - FOLLOW.w),
      y: clamp(cy - FOLLOW.h / 2, rect.y, rect.y + rect.height - FOLLOW.h),
    };
    current = current ? { x: current.x + (want.x - current.x) * FOLLOW_EASE, y: current.y + (want.y - current.y) * FOLLOW_EASE } : want;
    out.push({ x: Math.round(current.x), y: Math.round(current.y) });
  }
  return out;
}

/** コマごとの値の並びを、ffmpeg の式（コマの番号 n で分ける if のつながり）にする。同じ値が続くところは1つにまとめる。 */
function frameExpr(values: number[]): string {
  const runs: { until: number; v: number }[] = [];
  for (const [i, v] of values.entries()) {
    const last = runs.at(-1);
    if (last?.v === v) last.until = i + 1;
    else runs.push({ until: i + 1, v });
  }
  let expr = String(runs.at(-1)?.v ?? 0);
  for (let i = runs.length - 2; i >= 0; i--) expr = `if(lt(n,${runs[i]!.until}),${runs[i]!.v},${expr})`;
  return expr;
}

/** 自分のカモを追う切り出しの位置（録画の画素。CSS の 1 の倍数＝画素の 3 の倍数にそろえて、ドット絵の目をくずさない）。 */
function followExpr(entries: { file: string; sec: number }[], session: Session): { x: string; y: string } {
  const pos = followPositions(arrivalPerFrame(entries, session), session);
  return { x: frameExpr(pos.map((p) => p.x * REC_SCALE)), y: frameExpr(pos.map((p) => p.y * REC_SCALE)) };
}

/** 切り出す場所（画素）と、絵の場所に入るいちばん大きな整数倍。 */
function cropBox(crop: Crop, session: Session): { x: number; y: number; w: number; h: number; scale: number } {
  let box: { x: number; y: number; w: number; h: number };
  if (crop === 'follow') box = { x: 0, y: 0, ...FOLLOW };
  else if (crop === 'race') {
    const r = session.raceRect;
    if (!r) throw new Error('レースの絵の場所がありません（duck-video.ts を録り直す）');
    box = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  } else box = crop;
  const px = { x: box.x * REC_SCALE, y: box.y * REC_SCALE, w: box.w * REC_SCALE, h: box.h * REC_SCALE };
  const scale = Math.max(1, Math.floor(Math.min(FRAME.width / px.w, PICTURE_H / px.h)));
  return { ...px, scale };
}

/** ffmpeg の、余計な表示を出さない指定。 */
const QUIET = ['-y', '-hide_banner', '-loglevel', 'error'];
/** 絵の書き出し（ドット絵向けの設定）。 */
const X264 = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-tune', 'animation'];

/** 1つの場面を mp4 にする（背景の札の上に、切り出した絵を整数倍で重ねる。音はあとでつける）。録画のコマは 360×640 で届くことがあるので、まず 1080×1920 にそろえる（ちょうど3倍）。 */
function encodeScene(
  input: string,
  back: string,
  box: { x: number; y: number; w: number; h: number; scale: number },
  sec: number,
  out: string,
  options: { phone?: boolean; follow?: { x: string; y: string }; badge?: string } = {},
): void {
  const phone = options.phone ?? true;
  const outW = box.w * box.scale;
  const outH = box.h * box.scale;
  const at = { x: Math.round((FRAME.width - outW) / 2), y: Math.round((PICTURE_H - outH) / 2) };
  const pos = options.follow ? `x='${options.follow.x}':y='${options.follow.y}'` : `x=${box.x}:y=${box.y}`;
  const pic = `[0:v]${phone ? 'scale=1080:1920:flags=neighbor,' : ''}crop=w=${box.w}:h=${box.h}:${pos},scale=${outW}:${outH}:flags=neighbor[p];[1:v][p]overlay=${at.x}:${at.y}`;
  // 大きな字（「1着！」）は、絵の上に重ねる（すきとおった画像。動画と同じ大きさ）
  const filter = options.badge ? `${pic}[c];[c][2:v]overlay=0:0,format=yuv420p[v]` : `${pic},format=yuv420p[v]`;
  const r = spawnSync(
    FFMPEG,
    [
      ...QUIET,
      '-framerate',
      String(FPS),
      '-i',
      input,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-i',
      back,
      ...(options.badge ? ['-i', options.badge] : []),
      '-filter_complex',
      filter,
      '-map',
      '[v]',
      '-t',
      sec.toFixed(3),
      ...X264,
      '-r',
      String(FPS),
      out,
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Error(`ffmpeg で場面を作れませんでした: ${out}`);
}

/** 場面の mp4 をつなぎ、BGM をつけて書き出す。 */
function joinScenes(parts: string[], total: number): void {
  const list = path.join(WORK, 'parts.txt');
  writeFileSync(list, parts.map((p) => `file '${p.replaceAll('\\', '/')}'`).join('\n'));
  const bgm = path.resolve('src/web/public/sound/bgm/home.mp3');
  const r = spawnSync(
    FFMPEG,
    [
      ...QUIET,
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      list,
      '-stream_loop',
      '-1',
      '-i',
      bgm,
      '-filter_complex',
      `[1:a]volume=0.45,afade=t=out:st=${(total - 2).toFixed(2)}:d=2[a]`,
      '-map',
      '0:v',
      '-map',
      '[a]',
      '-t',
      total.toFixed(3),
      '-c:v',
      'copy',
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
  if (r.status !== 0) throw new Error('ffmpeg でロング動画をつなげませんでした');
}

const sessionFile = path.join(RAW, 'session.json');
if (!existsSync(sessionFile)) throw new Error(`${sessionFile} がありません（KEEP_RAW=1 で duck-video.ts を先に動かす）`);
const session = JSON.parse(readFileSync(sessionFile, 'utf8')) as Session;
mkdirSync(WORK, { recursive: true });
const logo = `data:image/png;base64,${readFileSync(path.resolve('src/web/public/kamo-cup-title.png')).toString('base64')}`;
const server = startServer();
const browser = await chromium.launch({ channel: 'msedge' });
try {
  await ready();
  const phone = await (await browser.newContext({ viewport: VIEW, deviceScaleFactor: REC_SCALE, locale: 'ja-JP' })).newPage();
  const predict = await shootPredict(phone);
  const v6a = v6aFrames();
  const wide = await (await browser.newContext({ viewport: { width: FRAME.width / 2, height: FRAME.height / 2 }, deviceScaleFactor: 2 })).newPage();
  const parts: string[] = [];
  for (const [k, s] of SCENES.entries()) {
    const back = path.join(WORK, `back-${k}.jpg`);
    await shootWide(wide, sceneHtml(s.caption), back);
    const out = path.join(WORK, `part-${k}.mp4`);
    const entries = sceneFrames(s, session, predict, v6a);
    const badge = s.badge ? path.join(WORK, `badge-${k}.png`) : undefined;
    if (s.badge && badge) await shootBadge(wide, s.badge, badge);
    encodeScene(toSequence(entries, path.join(WORK, `seq-${k}`)), back, cropBox(s.crop, session), s.sec, out, {
      ...(s.crop === 'follow' ? { follow: followExpr(entries, session) } : {}),
      ...(badge ? { badge } : {}),
    });
    parts.push(out);
  }
  // 終わりの札（絵の場所にも、札の同じところを重ねる）
  const end = path.join(WORK, 'end.jpg');
  await shootWide(wide, endHtml(logo), end);
  const endOut = path.join(WORK, 'part-end.mp4');
  encodeScene(end, end, { x: 0, y: 0, w: FRAME.width, h: PICTURE_H, scale: 1 }, END_SEC, endOut, { phone: false });
  parts.push(endOut);
  const total = SCENES.reduce((sum, s) => sum + s.sec, END_SEC);
  joinScenes(parts, total);
  say(`ロング動画（${total}秒）: ${OUT}（${Math.round(statSync(OUT).size / 1e6)}MB）`);
} finally {
  await browser.close();
  server.kill();
}
