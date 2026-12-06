/**
 * ロング動画「KAMO CUP の遊び方」（横 3840×2160・約1分半。D339・D340）を作る。
 * 持ち主の「ロング動画を作って、KAMO CUP のゲーム説明をするショート動画をつくったほうがいい」「（4K で）おねがいします」（2026-11-29）。
 * 見本1（3分・章の一覧つき）は5組のレビューで「画面が小さい・長い・説明書」だったので、持ち主の「A」で、1羽の一生を90秒ほどで見せる形にした（D340）。
 * 材料は scripts/remotion-rec.ts の s4 の録画（1羽を KAMO CUP まで遊ぶ。コマ・見どころの印・レースの絵の場所・自分のカモの場所 raw/s4/session.json。D365）。
 * 頭の「文字でカモを描く」（ショート 6A）は、5組のレビューで「開発者向けの動画に見えて離れる」と言われたので外した（D357）。
 * 毎時の予想レースの場面は、予想をしまっておくので外した（D349）。
 * 場面ごとに、画面の大事なところ（レースの絵・卵・引退カードなど）を切り出し、整数倍で大きく出す（ドット絵を半端に縮めない）。字幕は下の帯に大きく、1つ6秒まで。
 * 声は入れない。BGM はゲームと同じ素材（魔王魂）。
 * 使い方（npm run video:rec は、先に画面を build する）:
 *   npm run video:rec -- docs/sample/video/raw s4
 *   npx tsx scripts/duck-guide-video.ts docs/sample/video/raw/s4 <出力先の mp4>
 */
import { chromium, type Page } from 'playwright';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { say, toSequence } from './shorts-kit.ts';
import { CREDIT } from '../video/kit.ts';
import { CUP_WIN_AT, GOAL3_AT, NOSE_AT, PICK, PICK_AT, S4_STORY } from '../video/s4.ts';
import { ranksText } from '../src/core/duckmemo.ts';
import { SECTION_LABEL, WEATHER_LABEL } from '../src/core/duckrace.ts';
import { fitFrames, markTime, raceRectFor, REC_SCALE, type RecSession } from './rec-marks.ts';
import { followPositions } from './rec-follow.ts';

const RAW = path.resolve(process.argv[2] ?? 'docs/sample/video/raw/s4');
const OUT = path.resolve(process.argv[3] ?? 'docs/sample/video/kamo-cup-guide.mp4');
const WORK = path.join(RAW, 'guide');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
/** 動画の大きさ（画素）。 */
const FRAME = { width: 3840, height: 2160 };
/** 上の絵の場所の高さ（画素）。下の残りは字幕の帯。 */
const PICTURE_H = 1650;
/** 6A の動画（材料3）。 */
/** 1秒あたりのコマ。 */
const FPS = 30;
/** 終わりの札を出す秒（5回目のレビューの「終わりが長い」で 3.5秒から短く。D366）。 */
const END_SEC = 2;

/**
 * 切り出す場所（録画の CSS の座標）。'race' は録画の道具が覚えたレースの絵の場所。
 * 'follow' は自分のカモのまわり（D341。5組のレビューの「自分のカモがどれか分からない」。カモの上の黄色い ▼ も大きく映る）。
 */
type Crop = { x: number; y: number; w: number; h: number } | 'race' | 'follow';

/** 自分のカモを追うときの切り出しの大きさ（CSS。4倍で 3840×1620。前は 240 幅で左右が空いた。7回目のレビュー。D371）。 */
const FOLLOW = { w: 320, h: 135 };
/** 録画の記録（scripts/rec-marks.ts の RecSession。D359 で共通に）。 */
type Session = RecSession;

/** 場面の材料: 録画の印から（at は何番目の印か。-1 は最後の印。plus は印からずらす秒）。 */
interface Source {
  kind: 'rec';
  from: string;
  fromAt?: number;
  fromPlus?: number;
}

/**
 * 1つの場面（字幕・材料・切り出す場所・秒）。freeze は印のコマで止める。badge は絵の上に大きく重ねる字（D341。画面に「1着」が出る場面では二重になるので使わない。D359）。
 * slow は録画の何分の1の速さで出すか（写真判定のゴールをゆっくり見せる。D366）。
 */
interface Scene {
  caption: string;
  src: Source;
  crop: Crop;
  sec: number;
  freeze?: true;
  badge?: string;
  /** 重ねる字の大きさ（CSS の画素。16 の倍数でドットをにじませない。長い札は1行に収まるように小さく。D371）。 */
  badgePx?: number;
  slow?: number;
}

/** 問いの場面: デビュー戦のゴールのレースの絵の全体（順位の札の列も入る。高さ 270 までなら2倍で出せる。D368）に、区間の順位を大きく重ねる（D371）。 */
const DEBUT_WIDE: Crop = { x: 0, y: 176, w: 360, h: 270 };
/** 引退カード（答えの行「得意」まで。D355。3倍で出せる大きさ）。 */
const CARD: Crop = { x: 0, y: 92, w: 360, h: 180 };
/** 写真判定: ゴールの線と、くちばし差の2羽（自分のカモと2番。CSS。ゆっくり見せる場面と止める場面で同じところ。前はカモたちが入る大きさで、だれとの差か分からなかった。D368）。横長の絵なので、S4 の NOSE より左右に広い。 */
const NOSE: Crop = { x: 158, y: 206, w: 140, h: 105 };
/** ゆっくり見せる写真判定の秒と、録画の何分の1の速さか（始まりは、止める場面の NOSE_AT（S4 と同じ）で終わるように計算する）。 */
const NOSE_SEC = 2;
const NOSE_SLOW = 2;
/** KAMO CUP の追うカメラの秒（写真判定へつなぐ）。 */
const PACK_SEC = 3;

/**
 * 台本（1羽の1日を「読む → 選ぶ → 勝つ」の物語に。D358・D365・D366・D368・D371）。
 * 6回目の5組のレビュー（docs/reviews/2026-12-01-youtube-guide.md）を受けて D368 で:
 * 手がかりの差がはっきりしたカモ（1戦目は陸5位・水6位・空1位）に撮りなおし・ふれあうはアニメ・写真判定は2羽だけに寄せる。
 * 7回目のレビュー（止まった字の画面が長い・問いの前の字幕が答えを言う・読みメモが答えを言う・1着が箱だけ・出だしにつかみがない・縦の絵で左右が空く）を受けて D371 で:
 * 写真判定から始める（S4 と同じつかみ）・デビュー戦の字幕は答えを言わない・区間の順位はゲームの字ではなく大きな札で・読みメモの場面を外す・
 * レースの札は2枚を見せて、選ぶと1枚に閉じるところ・1着はゴールする絵・優勝はレースの絵の「KAMO CUP 優勝！」・追うカメラを横いっぱいに・
 * G1 は何戦目か（カードの「8戦」と合う）・答えはカードと同じ得意と天気。答えを言うのは最後の答え合わせだけ。
 * 材料は scripts/remotion-rec.ts の s4 の録画（ショート S4 と同じカモ。デビュー戦・3戦目・G1・KAMO CUP は最後まで録ってある）。
 */
const SCENES: Scene[] = [
  { caption: 'くちばし差の写真判定。勝ったのは…', src: { kind: 'rec', from: 'cupGoal', fromPlus: NOSE_AT }, crop: NOSE, sec: 2, freeze: true },
  {
    caption: '今朝0時に届いた卵から、カモが生まれた。得意は隠れている',
    src: { kind: 'rec', from: 'hatched', fromPlus: 0.6 },
    crop: { x: 60, y: 225, w: 240, h: 140 },
    sec: 2,
  },
  { caption: '1戦目は「おまかせで出走」を押すだけ。▼がこのカモ', src: { kind: 'rec', from: 'race1', fromPlus: 3 }, crop: 'follow', sec: 2.5 },
  // 答えを言わない（前は「陸と水では後ろのほう。最後の区間で、上がってきた」と問いの前に答えを言っていた。7回目のレビュー）
  { caption: 'どの区間で前に出るか、見ていてください', src: { kind: 'rec', from: 'race1', fromPlus: 12.5 }, crop: DEBUT_WIDE, sec: 3.5 },
  {
    caption: `${String(S4_STORY.debut.place)}着。区間の順位から、このカモの得意は？ 陸・水・空`,
    src: { kind: 'rec', from: 'goal1', fromPlus: 0.5 },
    crop: DEBUT_WIDE,
    sec: 3,
    freeze: true,
    badge: ranksText(S4_STORY.debut.ranks).replaceAll('・', '　'),
    badgePx: 128,
  },
  {
    caption: '2戦目は「ふれあう」。なつくと、手がかりが増える',
    src: { kind: 'rec', from: 'fureai2', fromPlus: 0 },
    crop: { x: 0, y: 90, w: 360, h: 210 },
    sec: 1.5,
  },
  { caption: '3戦目。水があるレースより、水がないレースを選ぶ', src: { kind: 'rec', from: 'pick3', fromPlus: PICK_AT }, crop: PICK, sec: 2.6 },
  { caption: 'レースでも、空の区間で先頭', src: { kind: 'rec', from: 'race3', fromPlus: 10 }, crop: 'follow', sec: 3 },
  { caption: '読みが当たって1着！', src: { kind: 'rec', from: 'goal3', fromPlus: GOAL3_AT }, crop: 'follow', sec: 1.5 },
  {
    caption: `その日のうちに${String(S4_STORY.g1Race)}戦目で G1。ここも空の区間で1着`,
    src: { kind: 'rec', from: 'g1Goal', fromPlus: -4.2 },
    crop: 'follow',
    sec: 2.5,
  },
  {
    caption: '最後の1戦 KAMO CUP。▼がこのカモ',
    src: { kind: 'rec', from: 'cupGoal', fromPlus: NOSE_AT - NOSE_SEC / NOSE_SLOW - PACK_SEC },
    crop: 'follow',
    sec: PACK_SEC,
  },
  {
    caption: 'くちばし差の写真判定…',
    src: { kind: 'rec', from: 'cupGoal', fromPlus: NOSE_AT - NOSE_SEC / NOSE_SLOW },
    crop: NOSE,
    sec: NOSE_SEC,
    slow: NOSE_SLOW,
  },
  { caption: 'くちばし差の写真判定…', src: { kind: 'rec', from: 'cupGoal', fromPlus: NOSE_AT }, crop: NOSE, sec: 1.5, freeze: true },
  // 優勝は、レースの絵に出る「KAMO CUP 優勝！」の札とカモたち（前は結果の画面の箱だけ。7回目のレビュー）
  { caption: 'KAMO CUP 優勝！', src: { kind: 'rec', from: 'cupGoal', fromPlus: CUP_WIN_AT }, crop: 'race', sec: 1.5 },
  {
    caption: `答え合わせ。得意は「${SECTION_LABEL[S4_STORY.answer.section]}」と「${WEATHER_LABEL[S4_STORY.answer.weather]}」。その日のうちに${String(S4_STORY.g1Race + 1)}戦`,
    src: { kind: 'rec', from: 'card', fromPlus: 1.5 },
    crop: CARD,
    sec: 3.5,
  },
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

/** 重ねる字のふだんの大きさ（CSS の画素）。 */
const BADGE_PX = 208;

/** 絵の上に重ねる大きな字（すきとおった画像。D341）を撮る（折り返さない。D371）。 */
async function shootBadge(page: Page, text: string, file: string, px = BADGE_PX): Promise<void> {
  await page.setContent(
    `${head.replace('background:#1e2140', 'background:transparent')}<div style="position:absolute;left:0;right:0;top:40px;display:flex;justify-content:center"><div style="font-size:${String(px)}px;white-space:nowrap;color:#ffc94a;padding:10px 60px;background:#14141f;box-shadow:inset 0 0 0 8px #ffc94a">${text}</div></div></body></html>`,
    { waitUntil: 'networkidle' },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: 'png', omitBackground: true });
}

/** 横長の札を1枚撮る。 */
async function shootWide(page: Page, html: string, file: string): Promise<void> {
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, type: 'png' });
}

/** 場面のコマの並びを作る。 */
function sceneFrames(s: Scene, session: Session): { file: string; sec: number }[] {
  const source = s.src;
  // 録画: 印（手元の時計）→ コマの時刻（ブラウザの時計）にずらす
  const from = markTime(session.frames, session.marks, source.from, source.fromAt ?? 0, source.fromPlus ?? 0);
  const start = Math.max(0, session.frames.findIndex((f) => f.t > from) - 1);
  // 止める場面（G1 のゴールの「1着！」）は、印のコマを出しつづける
  if (s.freeze) return [{ file: session.frames[start]!.file, sec: s.sec }];
  // ゆっくり見せる場面は、コマの時刻の間を slow 倍にのばす
  const slow = s.slow ?? 1;
  return fitFrames(
    session.frames.slice(start).map((f) => ({ file: f.file, t: f.t * slow })),
    s.sec,
  );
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
function followExpr(entries: { file: string; sec: number }[], session: Session, source: Source): { x: string; y: string } {
  const rect = raceRectFor(session, source.from, source.fromAt ?? 0);
  if (!rect) throw new Error('レースの絵の場所がありません（npm run video:rec で s4 を録り直す）');
  const pos = followPositions(arrivalPerFrame(entries, session), rect, session.mine ?? [], FOLLOW, FPS);
  return { x: frameExpr(pos.map((p) => p.x * REC_SCALE)), y: frameExpr(pos.map((p) => p.y * REC_SCALE)) };
}

/** 切り出す場所（画素）と、絵の場所に入るいちばん大きな整数倍。 */
function cropBox(crop: Crop, session: Session, source: Source): { x: number; y: number; w: number; h: number; scale: number } {
  let box: { x: number; y: number; w: number; h: number };
  if (crop === 'follow') box = { x: 0, y: 0, ...FOLLOW };
  else if (crop === 'race') {
    const r = raceRectFor(session, source.from, source.fromAt ?? 0);
    if (!r) throw new Error('レースの絵の場所がありません（npm run video:rec で s4 を録り直す）');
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
if (!existsSync(sessionFile)) throw new Error(`${sessionFile} がありません（npm run video:rec -- docs/sample/video/raw s4 を先に動かす）`);
const session = JSON.parse(readFileSync(sessionFile, 'utf8')) as Session;
mkdirSync(WORK, { recursive: true });
const logo = `data:image/png;base64,${readFileSync(path.resolve('src/web/public/kamo-cup-title.png')).toString('base64')}`;
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const wide = await (await browser.newContext({ viewport: { width: FRAME.width / 2, height: FRAME.height / 2 }, deviceScaleFactor: 2 })).newPage();
  const parts: string[] = [];
  for (const [k, s] of SCENES.entries()) {
    const back = path.join(WORK, `back-${k}.png`);
    await shootWide(wide, sceneHtml(s.caption), back);
    const out = path.join(WORK, `part-${k}.mp4`);
    const entries = sceneFrames(s, session);
    const badge = s.badge ? path.join(WORK, `badge-${k}.png`) : undefined;
    if (s.badge && badge) await shootBadge(wide, s.badge, badge, s.badgePx);
    encodeScene(toSequence(entries, path.join(WORK, `seq-${k}`)), back, cropBox(s.crop, session, s.src), s.sec, out, {
      ...(s.crop === 'follow' ? { follow: followExpr(entries, session, s.src) } : {}),
      ...(badge ? { badge } : {}),
    });
    parts.push(out);
  }
  // 終わりの札（絵の場所にも、札の同じところを重ねる）
  const end = path.join(WORK, 'end.png');
  await shootWide(wide, endHtml(logo), end);
  const endOut = path.join(WORK, 'part-end.mp4');
  encodeScene(end, end, { x: 0, y: 0, w: FRAME.width, h: PICTURE_H, scale: 1 }, END_SEC, endOut, { phone: false });
  parts.push(endOut);
  const total = SCENES.reduce((sum, s) => sum + s.sec, END_SEC);
  joinScenes(parts, total);
  say(`ロング動画（${total}秒）: ${OUT}（${Math.round(statSync(OUT).size / 1e6)}MB）`);
} finally {
  await browser.close();
}
