/**
 * KAMO CUP のサンプル動画を撮る（縦 1080×1920・mp4。音なし）。
 * 今日の卵を割る → 名前 → 出走前（レース・調教・エサ）→ レース → 続けて勝ち上がる → 夜21時の KAMO CUP → 読み当て → 引退カード、を本物の画面で遊んで録る。
 * G1 まで行くカモは、手順を先に計算して探す。夜の G1 の結果は、画面を使わない下見（別のサーバーで同じ日・同じ手順）で確かめ、勝つカモを録る。
 * 画面の上に短い説明（字幕）と、押した場所の印を重ねる（画面のコードは変えない。録画のときだけ差し込む）。
 * 録画は Chrome の画面の配信（CDP の Page.startScreencast）で、3倍の画素のまま1コマずつ受け取り、時刻どおりに ffmpeg でつなぐ
 * （Playwright の録画は CSS の大きさのままで、拡大されないため）。
 * 同じ録画から、SNS 用の15秒・30秒の「開発中」動画（kamo-cup-teaser-15s.mp4・-30s.mp4。15秒はつかみの札 → 卵 → レース → 勝ち上がり → 21時の G1 で優勝 → 引退カード → 終わりの札。
 * BGM と効果音つき）も作る。見どころの時刻は、遊びながら印（mark）を残しておき、そこを切り出す。
 * 音はゲームと同じ素材（BGM: 魔王魂・効果音: 効果音ラボ。D114）。魔王魂はクレジットが要るので、終わりの札に入れる（投稿の文にも入れる）。
 * 使い方: npm run build してから npx tsx scripts/duck-video.ts [出力先の mp4]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium, type CDPSession, type Page } from 'playwright';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, writeFileSync, linkSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { newCareer, raceOptions, type Career, type Food, type Tactic, type Training } from '../src/core/duckrace.ts';
import { cupOption } from '../src/core/duckcup.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

const OUT = process.argv[2] ?? 'docs/sample/video/kamo-cup-sample.mp4';
const RAW = join(dirname(OUT), 'raw');
/** SNS 用の動画（15秒・30秒）。 */
const TEASERS = [15, 30].map((sec) => ({ sec, out: join(dirname(OUT), `kamo-cup-teaser-${sec}s.mp4`) }));
const PORT = 8796;
const BASE = `http://localhost:${PORT}`;
const SALT = 'video';
const NAME = 'ガー子';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
// 9:16。CSS の 360×640 を3倍で録る（ドット絵が整数倍のまま）
const VIEW = { width: 360, height: 640 };
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);
mkdirSync(RAW, { recursive: true });

/** 時刻（ミリ秒）を日本時間の日付（YYYY-MM-DD）にする。 */
const jstDay = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
/** 遊ぶ日（明日から数日のうち、夜の G1 を勝てる日を下見で選ぶ。下見のサーバーと録画のサーバーで同じ日・10時にそろえる）。 */
let START = 0;
let DAY = '';
/** 遊ぶ日を、今日から offset 日あとの10時（日本時間）にそろえる。 */
function setDay(offset: number): void {
  START = Date.parse(`${jstDay(Date.now() + offset * 86400e3)}T10:00:00+09:00`);
  DAY = jstDay(START);
}

/** 読みきった選び方（本当の能力から。tests/e2e の oraclePick と同じ）。 */
function oraclePick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) =>
    opts[k]!.course.segments.reduce((x, g) => x + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

interface Plan {
  pid: string;
  turns: TurnChoice[];
  stages: string[];
  prep: { training: Training; food: Food; tactic: Tactic };
}

/** G1 まで5〜7戦で届くプレイヤーを n 人（夜の調教・エサ・作戦も、読みきった選び方で決めておく）。 */
function candidates(n: number): Plan[] {
  const out: Plan[] = [];
  const { course } = cupOption(DAY);
  const longest = course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  for (let i = 0; out.length < n && i < 20000; i++) {
    const pid = randomBytes(16).toString('hex');
    const key = createHash('sha256').update(`kamo:${SALT}:${pid}`).digest('hex').slice(0, 16);
    let c: Career = { ...newCareer(DAY, key, 0), name: NAME };
    const turns: TurnChoice[] = [];
    const stages: string[] = [];
    while (c.stage !== 'kessho' && c.stage !== 'retired') {
      stages.push(c.stage);
      const t = oraclePick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho' && turns.length >= 5 && turns.length <= 7)
      out.push({ pid, turns, stages, prep: { training: longest, food: c.ability.fav ?? 'aona', tactic: 'senko' } });
  }
  return out;
}

/** サーバーを起こす（時計は START にそろえる）。 */
function startServer(port: number): ChildProcess {
  return spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
    env: {
      ...process.env,
      PORT: String(port),
      DB_PATH: ':memory:',
      ADMIN_TOKEN: 'x',
      HASH_SALT: SALT,
      RATE_LIMIT_PER_MIN: '10000',
      ALLOW_CLOCK: '1',
      CLOCK_OFFSET_MS: String(START - Date.now()),
      VAPID_PUBLIC_KEY: '',
      VAPID_PRIVATE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
/** サーバーが起きて画面を返すまで待つ（何度か試してだめなら止める）。 */
async function ready(base: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${base}/duck.html`)).ok) return;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('サーバーが起きません');
}
/** base のサーバーの時計を、今日（日本時間）の hh:mm まで進める。 */
async function clockTo(base: string, hhmm: string): Promise<void> {
  const post = (ms: number) =>
    fetch(`${base}/api/admin/clock`, {
      method: 'POST',
      headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
      body: JSON.stringify({ addMs: Math.max(0, ms) }),
    });
  const now = Date.parse(((await (await post(0)).json()) as { now: string }).now);
  await post(Date.parse(`${jstDay(now)}T${hhmm}:00+09:00`) - now);
}

/** 下見: 画面を使わずに同じ手順で遊び、夜の G1 を勝つかを確かめる（同じ塩・同じ日・同じ手順なら、夜の結果も同じ）。 */
async function dryRun(plan: Plan, port: number): Promise<number> {
  const base = `http://localhost:${port}`;
  const srv = startServer(port);
  try {
    await ready(base);
    const api = (path: string, body?: unknown) =>
      fetch(`${base}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { cookie: `kc_pid=${plan.pid}`, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    await api('/api/kamo/season');
    for (const t of plan.turns) {
      await api('/api/kamo/season/slot', { kind: 'free' });
      if (!(await api('/api/kamo/season/turn', { week: DAY, name: NAME, turn: t })).ok) return 99;
    }
    await api('/api/kamo/cup/prep', plan.prep);
    await clockTo(base, '21:05');
    const m = (await (await api('/api/kamo/cup')).json()) as { result: { order: number[]; me: number } | null };
    return m.result && m.result.me >= 0 ? m.result.order.indexOf(m.result.me) + 1 : 99;
  } finally {
    srv.kill();
  }
}

let server: ChildProcess | null = null;

/** 録画のサーバーの時計を進める（進めたあとの時刻を返す）。 */
async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}
/** 録画のサーバーの時計を、今日（日本時間）の hh:mm まで進める。 */
async function toTime(hhmm: string): Promise<void> {
  const now = await addClock(0);
  await addClock(Date.parse(`${jstDay(now)}T${hhmm}:00+09:00`) - now);
}

/** 録画のときだけ重ねるもの: 上の字幕と、押した場所の印（ドット絵らしく四角）。開き直しても残るよう、ページを開くたびに差し込む。 */
const OVERLAY = `(() => {
  const css = document.createElement('style');
  css.textContent = '#kcap{position:fixed;left:8px;right:8px;top:8px;z-index:99999;background:#14141f;color:#ffc94a;font:700 17px/1.45 "DotGothic16",monospace;padding:9px 10px;box-shadow:inset 0 0 0 3px #ffc94a,0 4px 0 #000;text-align:center;pointer-events:none;display:none;white-space:pre-line}'
    + '.ktap{position:fixed;width:30px;height:30px;margin:-15px 0 0 -15px;box-shadow:inset 0 0 0 4px #ffc94a;z-index:99999;pointer-events:none}'
    + '#kdev{position:fixed;right:8px;bottom:8px;z-index:99999;background:#e0453a;color:#fbfaf4;font:700 13px/1 "DotGothic16",monospace;padding:6px 8px;box-shadow:inset 0 0 0 2px #14141f,0 3px 0 #000;pointer-events:none}';
  const add = () => {
    document.head.appendChild(css);
    const el = document.createElement('div');
    el.id = 'kcap';
    document.body.appendChild(el);
    const t = sessionStorage.getItem('kcap') || '';
    el.textContent = t;
    el.style.display = t ? 'block' : 'none';
    const dev = document.createElement('div');
    dev.id = 'kdev';
    dev.textContent = '開発中';
    document.body.appendChild(dev);
  };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  document.addEventListener('pointerdown', (e) => {
    const d = document.createElement('div');
    d.className = 'ktap';
    d.style.left = e.clientX + 'px';
    d.style.top = e.clientY + 'px';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 420);
  }, true);
})();`;

/** 画面の配信を受け取って、1コマずつ JPEG に書く（届いた時刻も残す）。stop で止めて、コマの一覧を返す。 */
interface Frame {
  file: string;
  t: number;
  w: number;
}
/** 画面の配信を受け始める。返す関数を呼ぶと止まり、書いたコマの一覧が返る。 */
async function startCapture(cdp: CDPSession, dir: string): Promise<() => Promise<Frame[]>> {
  const frames: Frame[] = [];
  cdp.on('Page.screencastFrame', (f: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
    const file = join(dir, `f${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    const w = Date.now() / 1000;
    frames.push({ file, t: f.metadata.timestamp ?? w, w });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  return async () => {
    await cdp.send('Page.stopScreencast').catch(() => undefined);
    return frames;
  };
}

/**
 * 「このコマを何秒出す」の並びを、30コマ／秒の連番の画像（dir/s00000.jpg …）にする。
 * ffmpeg の concat に短いコマを渡すと、時刻が1/25秒に丸められて順が乱れる（ffmpeg 4.2）ので、コマ選びは自分でする。
 * @returns 連番の画像の名前の形（ffmpeg の -i に渡す）
 */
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

/** 見どころの印（手元の時計の秒）。SNS 用の動画で、ここを切り出す。 */
const marks: { name: string; w: number }[] = [];
/** 見どころの印を、今の時刻で残す。 */
const mark = (name: string) => marks.push({ name, w: Date.now() / 1000 });

/** SNS 用の動画の、はじめと終わりの札（ゲームと同じ字・色・ロゴ。360×640 を3倍で撮る）。 */
const CARD_CSS = `body{margin:0;width:360px;height:640px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;overflow:hidden}
img{image-rendering:pixelated}.dev{background:#e0453a;color:#fbfaf4;padding:8px 12px;font-size:20px;box-shadow:inset 0 0 0 3px #14141f,0 4px 0 #000}
.big{font-size:30px;line-height:1.45;color:#ffc94a;text-shadow:0 3px 0 #14141f}.mid{font-size:20px;line-height:1.6}.small{font-size:12px;color:#8a8fae}
.frame{padding:14px 16px;box-shadow:inset 0 0 0 3px #ffc94a,0 4px 0 #000;background:#14141f}`;
/** はじめ（title）か終わり（end）の札の HTML を作る。 */
function cardHtml(kind: 'title' | 'end', base: string): string {
  const head = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>${CARD_CSS}</style></head><body>`;
  if (kind === 'title') {
    return `${head}<div class="dev">開発中</div><div class="big">お金を賭けない<br>ドット絵の<br>カモレース</div><img src="${base}/kamo-icon-192.png" width="128" height="128" alt=""><div class="mid">つくってます</div></body></html>`;
  }
  return `${head}<img src="${base}/kamo-cup-title.png" style="width:{W}px" alt="KAMO CUP"><div class="frame mid">毎日0時に、新しい卵<br>毎晩21時に、G1</div><div class="dev">開発中</div><div class="small">音楽：魔王魂　効果音：効果音ラボ</div></body></html>`;
}

/** 字幕を出す（空なら消す）。 */
async function cap(p: Page, text: string): Promise<void> {
  await p.evaluate((t) => {
    sessionStorage.setItem('kcap', t);
    const el = document.getElementById('kcap');
    if (el) {
      el.textContent = t;
      el.style.display = t ? 'block' : 'none';
    }
  }, text);
}

/** 画面の上で ms ミリ秒待つ。 */
const wait = (p: Page, ms: number) => p.waitForTimeout(ms);
/** 見えるところまで寄せて、少し待ってから押す（見ている人が追えるように）。 */
async function tap(p: Page, sel: string, before = 450, after = 350): Promise<void> {
  const el = p.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  await wait(p, before);
  await el.click();
  await wait(p, after);
}

/** 出走前: レース・調教・エサ・作戦を選んで走らせる。full なら最後まで見せる、そうでなければ少し見て飛ばす。 */
async function raceTurn(p: Page, st: TurnChoice, opts: { slow: boolean; full: boolean }): Promise<void> {
  await p.waitForSelector('[data-t]');
  const pace = opts.slow ? 650 : 220;
  const opt = await p.$$('[data-o]');
  if (opt.length > 1) await tap(p, `[data-o="${st.option}"]`, pace, pace);
  await tap(p, `[data-t="${st.training}"]`, pace, pace);
  await p.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
  if (opts.slow) await wait(p, 900);
  await tap(p, `[data-f="${st.food}"]`, pace, pace);
  await p.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
  if (st.tactic && (await p.$('[data-tac]'))) await tap(p, `[data-tac="${st.tactic}"]`, pace, pace);
  if (await p.$('[data-b]')) await tap(p, '[data-b="1"]', pace, pace);
  await tap(p, '[data-start]', opts.slow ? 600 : 250, 0);
  await p.waitForSelector('canvas');
  mark('race');
  if (opts.full) await p.waitForSelector('[data-next]', { timeout: 120000 });
  else {
    await wait(p, 3200);
    if (await p.$('[data-skip]')) await p.click('[data-skip]');
    await p.waitForSelector('[data-next]');
  }
}

/** 切り出す1区間（札の画像か、録画のコマの区間）。cues は効果音（at は録画の時刻。札なら区間のはじめ）。 */
interface Cue {
  se: string;
  at?: number;
}
type Part = { img: string; sec: number; cues?: Cue[] } | { from: number; to: number; sec: number; cues?: Cue[] };
/** 印の時刻を引く道具。 */
interface MarkAt {
  at: (name: string, k?: number) => number;
  count: (name: string) => number;
}

/** 15秒の切り方: つかみ → 卵 → レース → 勝ち上がり3つ → G1 のスタートとゴール → 優勝 → カード → 終わり。 */
function parts15(m: MarkAt, cards: Record<'title' | 'end', string>): Part[] {
  const { at, count } = m;
  const p: Part[] = [{ img: cards.title, sec: 1.4 }];
  p.push({ from: at('egg'), to: at('hatched') + 0.6, sec: 1.6, cues: [{ se: 'hatch', at: at('hatched') }] });
  p.push({ from: at('race') + 0.2, to: at('race') + 2.7, sec: 2.3, cues: [{ se: 'start' }] });
  for (let k = 0; k < Math.min(3, count('up')); k++) p.push({ from: at('up', k) + 0.15, to: at('up', k) + 0.75, sec: 0.6 });
  p.push({ from: at('cupStart') + 0.3, to: at('cupStart') + 1.1, sec: 0.8 });
  // ゴールのあと結果の画面までは止まっているので、ゴールの3秒前からゴールまでと、結果の画面を別に
  p.push({ from: at('cupGoal') - 3.2, to: at('cupGoal') + 0.5, sec: 3.0, cues: [{ se: 'win', at: at('cupGoal') }] });
  p.push({ from: at('cupEnd') + 0.1, to: at('cupEnd') + 1.2, sec: 1.0 });
  p.push({ from: at('card') + 0.3, to: at('card') + 1.8, sec: 1.4, cues: [{ se: 'card' }] });
  return p;
}

/** 30秒の切り方: 15秒に、名前・出走前の選び方・夜の G1 の支度・カードの中身を足して、ゆっくりめに。 */
function parts30(m: MarkAt, cards: Record<'title' | 'end', string>): Part[] {
  const { at, count } = m;
  const p: Part[] = [{ img: cards.title, sec: 2.2 }];
  p.push({ from: at('egg') - 0.6, to: at('hatched') + 0.9, sec: 2.6, cues: [{ se: 'hatch', at: at('hatched') }] });
  // 名前をつける（字幕「一羽ずつ能力がちがう」）
  p.push({ from: at('hatched') + 1.2, to: at('named'), sec: 2.0 });
  // 出走前: レース・調教・エサを選ぶ（速めに）
  p.push({ from: at('paddock'), to: at('race') - 0.2, sec: 2.6 });
  p.push({ from: at('race') + 0.2, to: at('race') + 3.4, sec: 3.0, cues: [{ se: 'start' }] });
  for (let k = 0; k < Math.min(4, count('up')); k++)
    p.push({ from: at('up', k) + 0.1, to: at('up', k) + 1.0, sec: 0.8, cues: k === 0 ? [{ se: 'levelup' }] : [] });
  // 夜の G1 の支度（字幕「G1 は毎晩21時の一発勝負」）と「……そして夜21時」
  p.push({ from: at('cupPrep'), to: at('night') + 1.2, sec: 2.6 });
  p.push({ from: at('cupStart') + 0.2, to: at('cupStart') + 1.8, sec: 1.6, cues: [{ se: 'start' }] });
  p.push({ from: at('cupGoal') - 4.6, to: at('cupGoal') + 0.6, sec: 4.6, cues: [{ se: 'win', at: at('cupGoal') }] });
  p.push({ from: at('cupEnd') + 0.1, to: at('cupEnd') + 1.6, sec: 1.5 });
  p.push({ from: at('card') + 0.3, to: at('card') + 3.0, sec: 2.6, cues: [{ se: 'card' }] });
  return p;
}

/**
 * SNS 用の動画を作る（15秒・30秒）。録画のコマから見どころを切り出し（速さを変えて長さを合わせる）、はじめと終わりの札をつけ、BGM と効果音を重ねる。
 * @param build 切り方（parts15 / parts30）。終わりの札は、残りの秒数（1.2秒以上）
 */
function makeTeaser(
  frames: Frame[],
  cards: Record<'title' | 'end', string>,
  total: number,
  build: (m: MarkAt, c: Record<'title' | 'end', string>) => Part[],
  out: string,
): void {
  // 手元の時計（印）→ コマの時刻
  const off = frames.reduce((a, f) => a + (f.t - f.w), 0) / frames.length;
  const at = (name: string, k = 0): number => {
    const mk = marks.filter((x) => x.name === name)[k];
    if (!mk) throw new Error(`印がありません: ${name}`);
    return mk.w + off;
  };
  const count = (name: string) => marks.filter((x) => x.name === name).length;
  const parts = build({ at, count }, cards);
  const used = parts.reduce((a, x) => a + x.sec, 0);
  parts.push({ img: cards.end, sec: Math.max(1.2, total - used) });
  // 切り出したコマを、決めた長さに合うよう速さを変えて並べる。効果音の時刻も、できあがりの時刻に直す
  const entries: { file: string; sec: number }[] = [];
  const se: [string, number][] = [];
  let clock = 0;
  for (const part of parts) {
    if ('img' in part) {
      entries.push({ file: part.img, sec: part.sec });
      for (const c of part.cues ?? []) se.push([c.se, clock]);
    } else {
      const speed = (part.to - part.from) / part.sec;
      // 区間のはじめに映っているコマから
      const startIdx = Math.max(0, frames.findIndex((f) => f.t > part.from) - 1);
      const sel = frames.slice(startIdx).filter((f, k) => k === 0 || f.t < part.to);
      sel.forEach((f, k) => {
        const a = Math.max(f.t, part.from);
        const b = Math.min(sel[k + 1]?.t ?? part.to, part.to);
        if (b > a) entries.push({ file: f.file, sec: (b - a) / speed });
      });
      for (const c of part.cues ?? []) se.push([c.se, clock + ((c.at ?? part.from) - part.from) / speed]);
    }
    clock += part.sec;
  }
  const seq = toSequence(entries, join(RAW, `teaser${total}`));
  // 音: レースの BGM（はじめから、終わりで消える）と効果音
  const snd = (f: string) => resolve('src/web/public/sound', f);
  const inputs = ['-framerate', '30', '-i', seq, '-i', snd('bgm/race.mp3'), ...se.flatMap(([f]) => ['-i', snd(`se/${f}.mp3`)])];
  const mix = se.map(([, t], i) => `[${i + 2}:a]adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)},volume=0.9[s${i}]`).join(';');
  // ffmpeg 4.2 の amix には normalize がないので、足したあとで入力の数だけ大きくする
  const filter = `[0:v]scale=1080:1920:flags=neighbor,format=yuv420p[v];[1:a]volume=0.55,afade=t=out:st=${total - 1.2}:d=1.2[bgm];${mix};[bgm]${se.map((_, i) => `[s${i}]`).join('')}amix=inputs=${se.length + 1}:duration=first:dropout_transition=0,volume=${se.length + 1}[a]`;
  const r = spawnSync(
    FFMPEG,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      ...inputs,
      '-filter_complex',
      filter,
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-t',
      String(total),
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '22',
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
  if (r.status !== 0) throw new Error(`ffmpeg で SNS 用の動画（${total}秒）を作れませんでした`);
}

try {
  // 下見: 夜の G1 を勝つ日とカモを探す（夜のコース・天気・種・名物のカモの並びは日で決まるので、日を変えながら1日3羽ずつ）
  let found: Plan | null = null;
  let bestPlace = 99;
  let bestDay = 1;
  let port = PORT + 1;
  for (let d = 1; d <= 14 && bestPlace > 1; d++) {
    setDay(d);
    for (const plan of candidates(3)) {
      const place = await dryRun(plan, port++);
      say(`下見 ${DAY}: ${plan.stages.length}戦で G1 → 夜の G1 ${place}着`);
      if (place < bestPlace) {
        bestPlace = place;
        found = plan;
        bestDay = d;
      }
      if (place === 1) break;
    }
  }
  if (!found) throw new Error('G1 まで行くカモが見つかりませんでした');
  setDay(bestDay);
  server = startServer(PORT);
  await ready(BASE);
  say(`プレイヤー ${found.pid.slice(0, 8)}…（${found.stages.join('→')}→G1。夜の G1 は ${bestPlace}着の見込み）`);

  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: found.pid, url: BASE }]);
  await ctx.addInitScript(OVERLAY);
  const p = await ctx.newPage();
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  const started = Date.now();

  // 1. 今日の卵（読み込みが終わってから録り始める）
  await p.goto(`${BASE}/duck.html`);
  await p.waitForSelector('[data-egg]');
  await p.evaluate(() => document.fonts.ready);
  const stopCapture = await startCapture(await ctx.newCDPSession(p), RAW);
  await cap(p, 'お金を賭けない、ドット絵のカモレース\n毎日0時に、新しい「今日の卵」');
  await wait(p, 2600);
  mark('egg');
  for (let i = 0; i < 12 && !(await p.$('[data-name]')); i++) {
    await p.click('[data-egg]').catch(() => undefined);
    await wait(p, 420);
  }
  // 2. 名前
  await p.waitForSelector('[data-name]');
  mark('hatched');
  await cap(p, '一羽ずつ能力がちがう\n得意な区間や天気は隠れている');
  await wait(p, 1800);
  await p.fill('[data-name]', '');
  await p.locator('[data-name]').pressSequentially(NAME, { delay: 260 });
  await wait(p, 500);
  mark('named');
  await tap(p, '[data-go]');

  // 3. 1戦目（ゆっくり、レースは最後まで）
  await cap(p, 'レース・調教・エサを選んで、得意を読む');
  await p.waitForSelector('[data-t]');
  mark('paddock');
  await raceTurn(p, found.turns[0]!, { slow: true, full: false });
  await cap(p, '');
  await wait(p, 2200);
  await cap(p, 'その日のうちに、続けて最大10戦');

  // 4. 続けて勝ち上がる（G1 まで）
  let k = 1;
  let cupDone = false;
  for (let guard = 0; guard < 80; guard++) {
    await wait(p, 200);
    if (await p.$('[data-qs]')) break;
    if (await p.$('[data-t]')) {
      // 重賞からは作戦も。2戦目は最後まで見せる
      await raceTurn(p, found.turns[k++]!, { slow: false, full: false });
      await wait(p, 1300);
      continue;
    }
    if (await p.$('[data-next]')) {
      await tap(p, '[data-next]', 300, 200);
      continue;
    }
    if (await p.$('[data-go]')) {
      const head = (await p.textContent('.res-head').catch(() => '')) ?? '';
      const h = head.trim();
      if (/L|重賞|G1|昇級|上が/.test(h)) await cap(p, /[！!]$/.test(h) ? h : `${h}！`);
      mark('up');
      await wait(p, 1800);
      await tap(p, '[data-go]', 200, 200);
      await cap(p, 'その日のうちに、続けて最大10戦');
      continue;
    }
    if (await p.$('[data-quiz]')) {
      await tap(p, '[data-quiz]');
      continue;
    }
    // 夜21時の KAMO CUP の結果
    if (await p.$('[data-cup-watch]')) {
      await cap(p, '21:00 今夜の G1 発走！');
      await tap(p, '[data-cup-watch]', 900, 0);
      await p.waitForSelector('canvas');
      mark('cupStart');
      // ゴールの瞬間（実況に「1着でゴール」が出たとき）
      await p.waitForFunction(() => document.body.innerText.includes('1着でゴール'), undefined, { timeout: 120000, polling: 50 });
      mark('cupGoal');
      await p.waitForSelector('[data-next]', { timeout: 120000 });
      mark('cupEnd');
      await cap(p, '');
      await wait(p, 3000);
      cupDone = true;
      continue;
    }
    // G1 に上がった: 今夜の調教・エサ・作戦を決めて、21時5分へ
    if (await p.$('[data-cup-go]')) {
      await cap(p, 'G1 は毎晩21時の一発勝負\n人のカモが5羽そろえば KAMO CUP');
      mark('cupPrep');
      await p.locator('.cup-box').scrollIntoViewIfNeeded();
      await wait(p, 2600);
      await tap(p, `[data-ct="${found.prep.training}"]`, 500, 300);
      await tap(p, `[data-cf="${found.prep.food}"]`, 400, 300);
      await tap(p, `[data-cc="${found.prep.tactic}"]`, 400, 300);
      await Promise.all([p.waitForResponse((r) => r.url().includes('/api/kamo/cup/prep')), tap(p, '[data-cup-go]', 400, 0)]);
      await wait(p, 1200);
      await toTime('21:05');
      await cap(p, '……そして夜21時');
      mark('night');
      await wait(p, 1500);
      await p.reload();
      await p.waitForSelector('[data-cup-watch], .season-box', { timeout: 10000 });
      continue;
    }
    if (await p.$('.season-box')) {
      if (await p.$('[data-cup] .boot')) continue;
      if (await p.$('[data-run]')) {
        await wait(p, 700);
        await tap(p, '[data-run]', 300, 200);
        continue;
      }
      if (!(await p.$('[data-cup-go]')) && !cupDone) {
        await toTime('21:05');
        await p.reload();
        await p.waitForSelector('.season-box, [data-qs], [data-quiz]', { timeout: 10000 });
      }
    }
  }

  // 5. 読み当て
  await p.waitForSelector('[data-qs]');
  await cap(p, '引退したら、隠れた得意を読み当て');
  await wait(p, 1800);
  await tap(p, '[data-qs="swim"]', 500, 300);
  await tap(p, '[data-qw="ame"]', 500, 300);
  if (await p.$('[data-qt]')) await tap(p, '[data-qt]', 500, 300);
  await tap(p, '[data-answer]', 600, 0);
  await tap(p, '[data-end-skip]', 600, 0);
  await tap(p, '[data-end-next]', 600, 0);
  // 6. 引退カード
  await p.waitForSelector('.card-png', { timeout: 60000 });
  mark('card');
  await cap(p, '結果は「上位〇%」の引退カードに\n答えは載らないので、そのままシェア');
  await p.locator('.card-png').scrollIntoViewIfNeeded();
  await wait(p, 4500);
  await p.mouse.wheel(0, 500);
  await wait(p, 2200);
  await cap(p, 'KAMO CUP（カモカップ）\n毎日の卵と、毎晩21時のレース');
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(p, 3500);

  const frames = await stopCapture();
  // SNS 用の札（字幕や印を重ねない、別の窓で撮る）
  const cardCtx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3 });
  const cp = await cardCtx.newPage();
  const cards: Record<'title' | 'end', string> = { title: join(RAW, 'card-title.jpg'), end: join(RAW, 'card-end.jpg') };
  for (const kind of ['title', 'end'] as const) {
    await cp.setContent(cardHtml(kind, BASE).replace('{W}', '312'), { waitUntil: 'networkidle' });
    await cp.evaluate(() => document.fonts.ready);
    await cp.screenshot({ path: cards[kind], type: 'jpeg', quality: 95 });
  }
  await cardCtx.close();
  await ctx.close();
  await browser.close();
  say(`録画 ${Math.round((Date.now() - started) / 1000)} 秒・${frames.length} コマ`);
  if (errors.length) throw new Error(`画面のエラー: ${errors.join('\n')}`);
  if (frames.length < 2) throw new Error('コマが届きませんでした');
  // コマを届いた時刻どおりに並べる（画面が変わらないあいだはコマが来ないので、前のコマを長く出す）
  const seq = toSequence(
    frames.map((f, i) => ({ file: f.file, sec: (frames[i + 1]?.t ?? f.t + 1.5) - f.t })),
    join(RAW, 'full'),
  );
  // mp4（H.264・yuv420p・30fps。SNS にそのまま載る形）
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
      '-vf',
      'scale=1080:1920:flags=neighbor',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '26',
      '-tune',
      'animation',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      OUT,
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Error(`ffmpeg で mp4 にできませんでした（コマは ${RAW} に残しました）`);
  say(`動画: ${OUT}${existsSync(OUT) ? '' : '（見つかりません）'}`);
  for (const t of TEASERS) {
    makeTeaser(frames, cards, t.sec, t.sec === 15 ? parts15 : parts30, t.out);
    say(`SNS 用（${t.sec}秒）: ${t.out}${existsSync(t.out) ? '' : '（見つかりません）'}`);
  }
  rmSync(RAW, { recursive: true, force: true });
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server?.kill();
  process.exit();
}
