/**
 * KAMO CUP のサンプル動画を撮る（縦 1080×1920・mp4。音なし）。
 * 今日の卵を割る → 名前 → 出走前（レース・調教・エサ）→ レース → 続けて勝ち上がる → 夜21時の KAMO CUP → 読み当て → 引退カード、を本物の画面で遊んで録る。
 * G1 まで行くカモは、手順を先に計算して探す。夜の G1 の結果は、画面を使わない下見（別のサーバーで同じ日・同じ手順）で確かめ、勝つカモを録る。
 * 画面の上に短い説明（字幕）と、押した場所の印を重ねる（画面のコードは変えない。録画のときだけ差し込む）。
 * 録画は Chrome の画面の配信（CDP の Page.startScreencast）で、3倍の画素のまま1コマずつ受け取り、時刻どおりに ffmpeg でつなぐ
 * （Playwright の録画は CSS の大きさのままで、拡大されないため）。
 * 使い方: npm run build してから npx tsx scripts/duck-video.ts [出力先の mp4]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium, type CDPSession, type Page } from 'playwright';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { newCareer, raceOptions, type Career, type Food, type Tactic, type Training } from '../src/core/duckrace.ts';
import { cupOption } from '../src/core/duckcup.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

const OUT = process.argv[2] ?? 'docs/sample/video/kamo-cup-sample.mp4';
const RAW = join(dirname(OUT), 'raw');
const PORT = 8796;
const BASE = `http://localhost:${PORT}`;
const SALT = 'video';
const NAME = 'ガー子';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
// 9:16。CSS の 360×640 を3倍で録る（ドット絵が整数倍のまま）
const VIEW = { width: 360, height: 640 };
const say = (m: string) => process.stdout.write(`- ${m}\n`);
mkdirSync(RAW, { recursive: true });

const jstDay = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
/** 遊ぶ日（明日から数日のうち、夜の G1 を勝てる日を下見で選ぶ。下見のサーバーと録画のサーバーで同じ日・10時にそろえる）。 */
let START = 0;
let DAY = '';
function setDay(offset: number): void {
  START = Date.parse(`${jstDay(Date.now() + offset * 86400e3)}T10:00:00+09:00`);
  DAY = jstDay(START);
}

/** 読みきった選び方（本当の能力から。tests/e2e の oraclePick と同じ）。 */
function oraclePick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) => opts[k]!.course.segments.reduce((x, g) => x + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

interface Plan { pid: string; turns: TurnChoice[]; stages: string[]; prep: { training: Training; food: Food; tactic: Tactic } }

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
    if (c.stage === 'kessho' && turns.length >= 5 && turns.length <= 7) out.push({ pid, turns, stages, prep: { training: longest, food: c.ability.fav ?? 'aona', tactic: 'senko' } });
  }
  return out;
}

/** サーバーを起こす（時計は START にそろえる）。 */
function startServer(port: number): ChildProcess {
  return spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
    env: { ...process.env, PORT: String(port), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: SALT, RATE_LIMIT_PER_MIN: '10000', ALLOW_CLOCK: '1', CLOCK_OFFSET_MS: String(START - Date.now()), VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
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
async function clockTo(base: string, hhmm: string): Promise<void> {
  const post = (ms: number) => fetch(`${base}/api/admin/clock`, { method: 'POST', headers: { authorization: 'Bearer x', 'content-type': 'application/json' }, body: JSON.stringify({ addMs: Math.max(0, ms) }) });
  const now = Date.parse(((await (await post(0)).json()) as { now: string }).now);
  await post(Date.parse(`${jstDay(now)}T${hhmm}:00+09:00`) - now);
}

/** 下見: 画面を使わずに同じ手順で遊び、夜の G1 を勝つかを確かめる（同じ塩・同じ日・同じ手順なら、夜の結果も同じ）。 */
async function dryRun(plan: Plan, port: number): Promise<number> {
  const base = `http://localhost:${port}`;
  const srv = startServer(port);
  try {
    await ready(base);
    const api = (path: string, body?: unknown) => fetch(`${base}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { cookie: `kc_pid=${plan.pid}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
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

async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, { method: 'POST', headers: { authorization: 'Bearer x', 'content-type': 'application/json' }, body: JSON.stringify({ addMs: Math.max(0, ms) }) });
  return Date.parse(((await r.json()) as { now: string }).now);
}
async function toTime(hhmm: string): Promise<void> {
  const now = await addClock(0);
  await addClock(Date.parse(`${jstDay(now)}T${hhmm}:00+09:00`) - now);
}

/** 録画のときだけ重ねるもの: 上の字幕と、押した場所の印（ドット絵らしく四角）。開き直しても残るよう、ページを開くたびに差し込む。 */
const OVERLAY = `(() => {
  const css = document.createElement('style');
  css.textContent = '#kcap{position:fixed;left:8px;right:8px;top:8px;z-index:99999;background:#14141f;color:#ffc94a;font:700 17px/1.45 "DotGothic16",monospace;padding:9px 10px;box-shadow:inset 0 0 0 3px #ffc94a,0 4px 0 #000;text-align:center;pointer-events:none;display:none;white-space:pre-line}'
    + '.ktap{position:fixed;width:30px;height:30px;margin:-15px 0 0 -15px;box-shadow:inset 0 0 0 4px #ffc94a;z-index:99999;pointer-events:none}';
  const add = () => {
    document.head.appendChild(css);
    const el = document.createElement('div');
    el.id = 'kcap';
    document.body.appendChild(el);
    const t = sessionStorage.getItem('kcap') || '';
    el.textContent = t;
    el.style.display = t ? 'block' : 'none';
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
async function startCapture(cdp: CDPSession, dir: string): Promise<() => Promise<Array<{ file: string; t: number }>>> {
  const frames: Array<{ file: string; t: number }> = [];
  cdp.on('Page.screencastFrame', (f: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
    const file = join(dir, `f${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp ?? Date.now() / 1000 });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  return async () => {
    await cdp.send('Page.stopScreencast').catch(() => undefined);
    return frames;
  };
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
  if (opts.full) await p.waitForSelector('[data-next]', { timeout: 120000 });
  else {
    await wait(p, 3200);
    if (await p.$('[data-skip]')) await p.click('[data-skip]');
    await p.waitForSelector('[data-next]');
  }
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
  await cap(p, 'お金を賭けない、ドット絵のカモ競馬\n毎日0時に、新しい「今日の卵」');
  await wait(p, 2600);
  for (let i = 0; i < 12 && !(await p.$('[data-name]')); i++) {
    await p.click('[data-egg]').catch(() => undefined);
    await wait(p, 420);
  }
  // 2. 名前
  await p.waitForSelector('[data-name]');
  await cap(p, '一羽ずつ能力がちがう\n得意な区間や天気は隠れている');
  await wait(p, 1800);
  await p.fill('[data-name]', '');
  await p.type('[data-name]', NAME, { delay: 260 });
  await wait(p, 500);
  await tap(p, '[data-go]');

  // 3. 1戦目（ゆっくり、レースは最後まで）
  await cap(p, 'レース・調教・エサを選んで、得意を読む');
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
      await p.waitForSelector('[data-next]', { timeout: 120000 });
      await cap(p, '');
      await wait(p, 3000);
      cupDone = true;
      continue;
    }
    // G1 に上がった: 今夜の調教・エサ・作戦を決めて、21時5分へ
    if (await p.$('[data-cup-go]')) {
      await cap(p, 'G1 は毎晩21時の一発勝負\n人のカモが5羽そろえば KAMO CUP');
      await p.locator('.cup-box').scrollIntoViewIfNeeded();
      await wait(p, 2600);
      await tap(p, `[data-ct="${found.prep.training}"]`, 500, 300);
      await tap(p, `[data-cf="${found.prep.food}"]`, 400, 300);
      await tap(p, `[data-cc="${found.prep.tactic}"]`, 400, 300);
      await Promise.all([p.waitForResponse((r) => r.url().includes('/api/kamo/cup/prep')), tap(p, '[data-cup-go]', 400, 0)]);
      await wait(p, 1200);
      await toTime('21:05');
      await cap(p, '……そして夜21時');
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
  // 6. 引退カード
  await p.waitForSelector('.card-png', { timeout: 60000 });
  await cap(p, '結果は「上位〇%」の引退カードに\n答えは載らないので、そのままシェア');
  await p.locator('.card-png').scrollIntoViewIfNeeded();
  await wait(p, 4500);
  await p.mouse.wheel(0, 500);
  await wait(p, 2200);
  await cap(p, 'KAMO CUP（カモカップ）\n毎日の卵と、毎晩21時のレース');
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(p, 3500);

  const frames = await stopCapture();
  await ctx.close();
  await browser.close();
  say(`録画 ${Math.round((Date.now() - started) / 1000)} 秒・${frames.length} コマ`);
  if (errors.length) throw new Error(`画面のエラー: ${errors.join('\n')}`);
  if (frames.length < 2) throw new Error('コマが届きませんでした');
  // コマを届いた時刻どおりに並べる（画面が変わらないあいだはコマが来ないので、前のコマを長く出す）
  const list = ['ffconcat version 1.0'];
  frames.forEach((f, i) => {
    const next = frames[i + 1]?.t ?? f.t + 1.5;
    list.push(`file '${resolve(f.file).replace(/\\/g, '/')}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
  });
  list.push(`file '${resolve(frames[frames.length - 1]!.file).replace(/\\/g, '/')}'`);
  const listFile = join(RAW, 'list.txt');
  writeFileSync(listFile, list.join('\n'));
  // mp4（H.264・yuv420p・30fps。SNS にそのまま載る形）
  const r = spawnSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', 'scale=1080:1920:flags=neighbor,fps=30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', OUT], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg で mp4 にできませんでした（コマは ${RAW} に残しました）`);
  rmSync(RAW, { recursive: true, force: true });
  say(`動画: ${OUT}${existsSync(OUT) ? '' : '（見つかりません）'}`);
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server?.kill();
  process.exit();
}
