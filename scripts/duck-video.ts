/**
 * KAMO CUP のサンプル動画を撮る（縦 1080×1920・mp4）。版3の決まり（D227。その日のうちに未勝利 → L → 重賞 → G1、G1 を勝ったら最後の1戦 KAMO CUP）の流れを、本物の画面で遊んで録る。
 * 今日の卵を割る → 名前 → 1戦目（おすすめで出走）→ 2戦目から出走前（レース・調教・エサ・作戦）→ 続けて勝ち上がる → G1 優勝
 * →「KAMO CUP に出場しますか？」→ KAMO CUP（10羽立て。人が足りない枠は名物のカモ）→ 引退の場面 → 読み当て → 引退カード。
 * 新しいサーバー（DB は空）ではゴーストがいないので、出走表は CPU と名物のカモだけ。同じ塩・同じ日・同じ手順なら結果も同じなので、
 * KAMO CUP で優勝する手順を core（playTurn）で先に探してから録る。
 * 画面の上に短い説明（字幕）と、押した場所の印を重ねる（画面のコードは変えない。録画のときだけ差し込む）。
 * 録画は Chrome の画面の配信（CDP の Page.startScreencast）で、3倍の画素のまま1コマずつ受け取り、時刻どおりに ffmpeg でつなぐ
 * （Playwright の録画は CSS の大きさのままで、拡大されないため）。
 * 同じ録画から、SNS 用の15秒・30秒の宣伝動画（kamo-cup-teaser-15s.mp4・-30s.mp4。BGM と効果音つき）も作る。見どころの時刻は、遊びながら印（mark）を残しておき、そこを切り出す。
 * YouTube 用のトレーラー（kamo-cup-trailer-youtube.mp4。横 3840×2160・約42秒。D288）も作る。縦の録画（1080×1920）を縮めずに真ん中に置き、左にロゴ、右に場面ごとの説明を大きな字で出す。
 * YouTube ショート（kamo-cup-shorts.mp4。縦 1080×1920・約22秒。D298）も作る。5組のレビューを受けた台本（docs/sns/youtube-shorts.md の案2）で、レースの絵だけを切り出して2倍にし、上に大きな字幕の帯を出す。
 * 遊ぶ日は、環境変数 VIDEO_DAY（YYYY-MM-DD）で決められる（なければ明日）。
 * 音はゲームと同じ素材（BGM: 魔王魂・効果音: こんとどぅふぇ・イワシロ音楽素材）。クレジットは終わりの札に入れる（投稿の文にも入れる）。
 * 使い方: npm run build してから npx tsx scripts/duck-video.ts [出力先の mp4]（ffmpeg が要る。環境変数 FFMPEG で場所を指定できる）
 */
import { chromium, type CDPSession, type Page } from 'playwright';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, writeFileSync, linkSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import {
  BASE_FOODS,
  FOOD_SECTION,
  SECTIONS,
  canPickTactic,
  hasKamoCupTicket,
  newCareer,
  raceOptions,
  rulesOf,
  tacticsFor,
  type Career,
  type Food,
  type Section,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

const OUT = process.argv[2] ?? 'docs/sample/video/kamo-cup-sample.mp4';
const RAW = join(dirname(OUT), 'raw');
/** SNS 用の動画（15秒・30秒）。 */
const TEASERS = [15, 30].map((sec) => ({ sec, out: join(dirname(OUT), `kamo-cup-teaser-${sec}s.mp4`) }));
/** 紹介動画（どういうゲームか。説明の札と場面を順に。D263 の追記）の長さ（秒）と置き場。 */
const INTRO_SEC = 36;
const INTRO_OUT = join(dirname(OUT), 'kamo-cup-intro.mp4');
/** YouTube 用のトレーラーの長さ（秒）と置き場（D288）。 */
const TRAILER_SEC = 42;
const TRAILER_OUT = join(dirname(OUT), 'kamo-cup-trailer-youtube.mp4');
/** トレーラーの横長の札・背景を撮る大きさ（CSS。2倍で 3840×2160。真ん中の 540×960 に縦の録画 1080×1920 がそのまま入る）。 */
const WIDE = { width: 1920, height: 1080 };
const PORT = 8796;
const BASE = `http://localhost:${PORT}`;
const SALT = 'video';
const NAME = 'ガー子';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
// 9:16。CSS の 360×640 を3倍で録る（ドット絵が整数倍のまま）
const VIEW = { width: 360, height: 640 };
/** 1日のうちに走れるいつものレースの数（KAMO CUP の前まで。動画が長くなりすぎないよう、この戦数までに G1 を勝つカモを選ぶ）。 */
const MAX_TURNS_BEFORE_CUP = 8;
/** 手順を探すプレイヤーの数の上限。 */
const SEARCH_LIMIT = 20000;
/** 優勝の手順が見つからないときに、ここまでの着順で妥協する。 */
const FALLBACK_PLACE = 2;
/** 日付の1日（ミリ秒）と、日本時間のずれ（ミリ秒）。 */
const DAY_MS = 86400e3;
const JST_MS = 9 * 3600e3;
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);
mkdirSync(RAW, { recursive: true });

/** 時刻（ミリ秒）を日本時間の日付（YYYY-MM-DD）にする。 */
const jstDay = (ms: number) => new Date(ms + JST_MS).toISOString().slice(0, 10);
/** 遊ぶ日（明日の10時。日本時間）。版3の日（KAMO CUP は出走権をとったカモの最後の1戦）。 */
const START = Date.parse(`${process.env.VIDEO_DAY ?? jstDay(Date.now() + DAY_MS)}T10:00:00+09:00`);
const DAY = jstDay(START);

/** いちばん長い区間（調教のおすすめ。同じ長さなら前の区間）。 */
const longestOf = (o: { course: { segments: readonly { kind: Section; len: number }[] } }): Section =>
  o.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;

/**
 * 画面と同じ手順の選び方。1戦目は、はじめての人の「おすすめ」（画面の autoPick と同じ: いちばん長い区間の調教と、その区間のエサ。作戦はない）。
 * 2戦目からは、本当の能力から読みきった選び方（G1 クラスでは G1 の札。tests/e2e の g1Pick と同じ）。作戦を選べるレースでは先行。
 */
function videoPick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  if (c.races.length === 0) {
    const longest = longestOf(opts[0]!);
    return { option: 0, training: longest, food: BASE_FOODS.find((f) => FOOD_SECTION[f] === longest)! };
  }
  let best = 0;
  if (c.stage === 'kessho')
    best = Math.max(
      0,
      opts.findIndex((o) => o.grade === 'kessho'),
    );
  else {
    const fit = (k: number) =>
      opts[k]!.course.segments.reduce((x, g) => x + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
    for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  }
  return { option: best, training: longestOf(opts[best]!), food: c.ability.fav ?? 'aona', ...(canPickTactic(c) ? { tactic: 'senko' as const } : {}) };
}

interface Plan {
  pid: string;
  /** KAMO CUP の前までの手順（最後が G1 の優勝）。 */
  turns: TurnChoice[];
  /** KAMO CUP の手順（札は 0 番）。 */
  cup: TurnChoice;
  /** KAMO CUP の着順（core で計算した見込み）。 */
  place: number;
  stages: string[];
  /** 勝ち上がった先のクラス（勝ち上がりの画面の字幕に使う）。 */
  ups: string[];
  /** 読み当てで選ぶ答え（いちばん得意な区間と天気）。 */
  quiz: { section: Section; weather: string };
}

/**
 * KAMO CUP の出走権を MAX_TURNS_BEFORE_CUP 戦までにとり、KAMO CUP で優勝する（見つからなければ FALLBACK_PLACE 着以内の）プレイヤーと手順を探す。
 * KAMO CUP の調教・エサ・作戦は、ふつうの選び方（いちばん長い区間・好物・先行）から先に試す。
 */
function findPlan(): Plan {
  let fallback: Plan | null = null;
  for (let i = 0; i < SEARCH_LIMIT; i++) {
    const pid = randomBytes(16).toString('hex');
    const key = createHash('sha256').update(`kamo:${SALT}:${pid}`).digest('hex').slice(0, 16);
    let c: Career = { ...newCareer(DAY, key, 0), name: NAME };
    const turns: TurnChoice[] = [];
    const ups: string[] = [];
    while (!hasKamoCupTicket(c) && c.stage !== 'retired' && turns.length < MAX_TURNS_BEFORE_CUP) {
      const t = videoPick(c, key);
      turns.push(t);
      const before = c.stage;
      c = playTurn(c, key, t).career;
      if (c.stage !== before && c.stage !== 'retired') ups.push(c.stage);
    }
    if (!hasKamoCupTicket(c)) continue;
    const cupOpt = raceOptions(c, key)[0]!;
    const fav: Food = c.ability.fav ?? 'aona';
    const trainings: Training[] = [longestOf(cupOpt), ...(['run', 'swim', 'fly', 'rest', 'fureai'] as const)];
    const foods: Food[] = [fav, ...BASE_FOODS, 'cider'];
    const tactics = ['senko' as const, ...tacticsFor(rulesOf(c))];
    let best: { cup: TurnChoice; place: number } | null = null;
    for (const training of trainings)
      for (const food of foods)
        for (const tactic of tactics) {
          if (best?.place === 1) break;
          const cup: TurnChoice = { option: 0, training, food, tactic };
          const { place } = playTurn(c, key, cup);
          if (!best || place < best.place) best = { cup, place };
        }
    if (!best) continue;
    const section = SECTIONS.reduce((x, k) => (c.ability[k] > c.ability[x] ? k : x), SECTIONS[0]!);
    const plan: Plan = {
      pid,
      turns,
      cup: best.cup,
      place: best.place,
      stages: c.races.map((r) => `${r.stage}${r.place}`),
      ups,
      quiz: { section, weather: c.ability.weather },
    };
    if (best.place === 1) return plan;
    if (best.place <= FALLBACK_PLACE && (!fallback || plan.place < fallback.place)) fallback = plan;
  }
  if (fallback) return fallback;
  throw new Error('KAMO CUP まで行くカモが見つかりませんでした');
}

/** サーバーを起こす（時計は START にそろえる。区切りの「ひとやすみ」は出さない）。 */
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
      KAMO_ADS: 'off',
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

let server: ChildProcess | null = null;

/**
 * 録画のときだけ重ねるもの: 上の字幕と、押した場所の印（ドット絵らしく四角）。開き直しても残るよう、ページを開くたびに差し込む。
 * 字幕と印は popover（いちばん上の層）にして、出しなおすたびに、開いているダイアログ（KAMO CUP に出るか）より上に出す。
 */
const OVERLAY = `(() => {
  const css = document.createElement('style');
  css.textContent = '#kcap{position:fixed;inset:8px 8px auto 8px;margin:0;border:0;z-index:99999;background:#14141f;color:#ffc94a;font:700 17px/1.45 "DotGothic16",monospace;padding:9px 10px;box-shadow:inset 0 0 0 3px #ffc94a,0 4px 0 #000;text-align:center;pointer-events:none;white-space:pre-line;overflow:visible}'
    + '.ktap{position:fixed;inset:auto;width:30px;height:30px;margin:-15px 0 0 -15px;padding:0;border:0;background:transparent;box-shadow:inset 0 0 0 4px #ffc94a;z-index:99999;pointer-events:none;overflow:visible}';
  const add = () => {
    document.head.appendChild(css);
    const el = document.createElement('div');
    el.id = 'kcap';
    el.popover = 'manual';
    document.body.appendChild(el);
    const t = sessionStorage.getItem('kcap') || '';
    el.textContent = t;
    if (t) el.showPopover();
  };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  // 実況に「火がついた」が出たら、見どころの印（ショートの案3。D301）
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if ((n.textContent || '').includes('火がついた')) window.kamoHap?.('fire');
  }).observe(document, { childList: true, subtree: true });
  document.addEventListener('pointerdown', (e) => {
    const d = document.createElement('div');
    d.className = 'ktap';
    d.popover = 'manual';
    d.style.left = e.clientX + 'px';
    d.style.top = e.clientY + 'px';
    document.body.appendChild(d);
    d.showPopover();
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
/** KAMO CUP のレースの絵の場所（CSS の座標。ショートで切り出す。D298）。 */
let raceRect: { x: number; y: number; width: number; height: number } | null = null;
/** 覚えたレースの絵の場所（録画のあとで読む。D298）。 */
function recordedRect(): { x: number; y: number; width: number; height: number } | null {
  return raceRect;
}
/** 見どころの印を、今の時刻で残す。 */
const mark = (name: string) => marks.push({ name, w: Date.now() / 1000 });

/** 音のクレジット（ゲームの下のクレジットと同じ）。 */
const CREDIT = '音楽：魔王魂　効果音：こんとどぅふぇ・イワシロ音楽素材';
/** SNS 用の動画の、はじめと終わりの札（ゲームと同じ字・色・ロゴ。360×640 を3倍で撮る）。 */
const CARD_CSS = `body{margin:0;width:360px;height:640px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;overflow:hidden}
img{image-rendering:pixelated}
.big{font-size:30px;line-height:1.45;color:#ffc94a;text-shadow:0 3px 0 #14141f}.mid{font-size:20px;line-height:1.6}.small{font-size:11px;color:#8a8fae}
.url{font-size:22px;color:#ffc94a;letter-spacing:1px}
.frame{padding:14px 16px;box-shadow:inset 0 0 0 3px #ffc94a,0 4px 0 #000;background:#14141f}`;
/** はじめ（title）か終わり（end）の札の HTML を作る。 */
function cardHtml(kind: 'title' | 'end' | 'endIntro' | 'explain', base: string, text = ''): string {
  const head = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>${CARD_CSS}</style></head><body>`;
  if (kind === 'title') {
    return `${head}<img src="${base}/kamo-icon-192.png" width="192" height="192" alt=""><div class="big">ドット絵の<br>カモを育てて<br>レースに出す</div></body></html>`;
  }
  // 説明の札（紹介動画。大きな字だけ。上に小さなカモ）
  if (kind === 'explain')
    return `${head}<img src="${base}/kamo-icon-192.png" width="96" height="96" alt=""><div class="big">${text.split('\n').join('<br>')}</div></body></html>`;
  // 紹介動画の終わりの札（何のゲームか・登録なし・無料。持ち主の「カモを育ててレースに出走ってのがメインゲーム」。「お金を賭けない」は、かえって賭けごとを思わせるので出さない）
  if (kind === 'endIntro')
    return `${head}<img src="${base}/kamo-cup-title.png" style="width:{W}px" alt="KAMO CUP"><div class="frame mid">カモを育てて走らせる<br>登録なし・無料<br>スマホで1日3分</div><div class="url">kamocup.app</div><div class="small">${CREDIT}</div></body></html>`;
  return `${head}<img src="${base}/kamo-cup-title.png" style="width:{W}px" alt="KAMO CUP"><div class="frame mid">毎日0時に、新しい卵<br>G1 を勝ったら KAMO CUP</div><div class="url">kamocup.app</div><div class="small">${CREDIT}</div></body></html>`;
}

/** 字幕を出す（空なら消す）。出しなおすので、開いているダイアログより上に出る。 */
async function cap(p: Page, text: string): Promise<void> {
  await p.evaluate((t) => {
    sessionStorage.setItem('kcap', t);
    const el = document.getElementById('kcap');
    if (!el) return;
    el.textContent = t;
    if (el.matches(':popover-open')) el.hidePopover();
    if (t) el.showPopover();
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

/**
 * 出走前: レース・調教・エサ・作戦を選んで走らせる（はじめての1戦目は、おすすめで決まるので出走を押すだけ）。
 * full なら最後まで見せる（goal を渡すと、自分のカモが1着でゴールした時刻に印。start はスタートの印の名前）、そうでなければ少し見て飛ばす。
 */
async function raceTurn(p: Page, st: TurnChoice, opts: { slow: boolean; full: boolean; goal?: string; start?: string }): Promise<void> {
  await p.waitForSelector('[data-start]', { state: 'attached' });
  const pace = opts.slow ? 700 : 220;
  if (await p.$('[data-easy]')) {
    await p.waitForSelector('[data-start]:not([disabled])', { timeout: 20000 });
    await wait(p, 700);
  } else {
    if ((await p.$$('[data-o]')).length > 1) await tap(p, `[data-o="${st.option}"]`, pace, pace);
    await tap(p, `[data-t="${st.training}"]`, pace, pace / 2);
    await tap(p, '[data-t-ok]', pace / 2, pace);
    await p.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
    if (opts.slow) await wait(p, 900);
    await tap(p, `[data-f="${st.food}"]`, pace, pace / 2);
    await tap(p, '[data-f-ok]', pace / 2, pace);
    await p.waitForSelector('[data-start]:not([disabled])', { timeout: 15000 });
    if (st.tactic && (await p.$('[data-tac]'))) await tap(p, `[data-tac="${st.tactic}"]`, pace, pace);
  }
  await tap(p, '[data-start]', opts.slow ? 600 : 250, 0);
  await p.waitForSelector('[data-skip]', { timeout: 15000 });
  mark(opts.start ?? 'race');
  // KAMO CUP のレースの絵の場所を覚える（ショートで切り出す。D298）
  if (opts.start) raceRect = await p.locator('[data-canvas]').boundingBox();
  if (opts.goal) {
    const goal = opts.goal;
    // ゴールの瞬間（実況に1着のゴール〔ducktalk の TALK_GOAL〕か、見せ場のカットインが出たとき）
    await p
      .waitForFunction(
        () => /1着|ゴールイン/.test(document.querySelector('[data-talk]')?.textContent ?? '') || !!document.querySelector('[data-cut]:not(.hide)'),
        undefined,
        {
          timeout: 120000,
          polling: 50,
        },
      )
      .then(() => mark(goal))
      .catch(() => say(`ゴールの印（${goal}）がとれませんでした`));
  }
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
type Part = { img: string; sec: number; cues?: Cue[] } | { from: number; to: number; sec: number; cues?: Cue[]; side?: number };
/** 印の時刻を引く道具。 */
interface MarkAt {
  at: (name: string, k?: number) => number;
  count: (name: string) => number;
}

/**
 * 等速の1区間（録画のとおりの速さ。速回しにしない）。
 * 前は区間を決めた秒数に詰めて速回しにしていて、カモの動きがせわしなく、字幕も読めなかった（持ち主の「テンポ早すぎる」）。
 */
function seg(from: number, to: number, cues?: Cue[], side?: number): Part {
  return { from, to, sec: to - from, ...(cues ? { cues } : {}), ...(side !== undefined ? { side } : {}) };
}

/** 動画の札（つかみ・終わり・紹介動画の説明と終わり）の画像の置き場。 */
interface Cards {
  title: string;
  end: string;
  endIntro: string;
  explain: string[];
  /** トレーラー（D288）: 横長のはじめ・終わりの札と、場面ごとの左右の背景（真ん中は録画が入る）。 */
  wideTitle: string;
  wideEnd: string;
  wideSide: string[];
}

/** トレーラーの右に出す、場面ごとの説明（D288）。 */
const TRAILER_TEXT = [
  '毎日0時に\n新しい卵が\nとどく',
  '名前をつけて\n出走！',
  '陸・水・空\n得意な区間は\n隠れている',
  '調教・エサ・作戦で\n得意を読む',
  'その日のうちに\n未勝利から\nG1 へ',
  'G1 を勝ったら\n最後の1戦\nKAMO CUP',
  '引退したら\n上位〇%の\nカードに',
];

/** トレーラーの横長の札・背景の CSS（1920×1080。左 690・真ん中 540×960 の穴・右 690）。 */
const WIDE_CSS = `body{margin:0;width:1920px;height:1080px;background:#1e2140;color:#f3ead2;font-family:'DotGothic16',monospace;overflow:hidden;position:relative}
img{image-rendering:pixelated;display:block}
.col{position:absolute;top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center}
.l{left:0;width:690px}.r{right:0;width:690px}.c{left:0;right:0}
.hole{position:absolute;left:690px;top:60px;width:540px;height:960px;background:#14141f}
.big{font-size:64px;line-height:1.5;color:#ffc94a;text-shadow:0 6px 0 #14141f}
.mid{font-size:40px;line-height:1.6}.small{font-size:20px;color:#8a8fae}
.url{font-size:44px;color:#ffc94a;letter-spacing:2px}
.frame{padding:24px 36px;box-shadow:inset 0 0 0 6px #ffc94a,0 8px 0 #000;background:#14141f}`;

/** トレーラーの横長の札・背景の HTML（CSS 1920×1080。2倍で撮る）。side は、真ん中に録画が入る背景。 */
function wideHtml(kind: 'title' | 'end' | 'side', base: string, text = ''): string {
  const head = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>${WIDE_CSS}</style></head><body>`;
  const logo = (w: number) => `<img src="${base}/kamo-cup-title.png" style="width:${w}px" alt="KAMO CUP">`;
  if (kind === 'title')
    return `${head}<div class="col c">${logo(624)}<div class="big">ドット絵のカモを育てて<br>レースに出す</div><div class="small">スマホのブラウザで・登録なし・無料</div></div></body></html>`;
  if (kind === 'end')
    return `${head}<div class="col c">${logo(624)}<div class="frame mid">毎日0時に新しい卵<br>G1 を勝ったら KAMO CUP<br>登録なし・無料</div><div class="url">kamocup.app</div><div class="small">${CREDIT}</div></div></body></html>`;
  return `${head}<div class="col l">${logo(312)}<div class="url">kamocup.app</div></div><div class="hole"></div><div class="col r"><div class="big">${text.split('\n').join('<br>')}</div></div></body></html>`;
}

/** 紹介動画の説明の札（順に。場面の前に1枚ずつ）。 */
const EXPLAIN = [
  '毎日0時に\n新しい卵が\nとどく',
  '名前をつけて\n出走！\n1戦は1分ほど',
  '陸・水・空の\n3つの区間\n得意は隠れている',
  '調教・エサ・作戦で\n得意を読んで\n勝ち上がる',
  'G1 を勝ったら\n最後の1戦\nKAMO CUP',
  '引退したら\n上位〇%の\nカードにのこる',
];

/**
 * 紹介動画の切り方（約35秒。すべて等速）: どういうゲームかを、説明の札 → その場面、の順に6つ見せる。
 * 持ち主の「どういうゲームなのかの紹介をする動画がいいんじゃないかな。最初は」。終わりの札は「カモを育てて走らせる・登録なし・無料」。
 */
function partsIntro(m: MarkAt, cards: Cards): Part[] {
  const { at } = m;
  const card = (k: number): Part => ({ img: cards.explain[k]!, sec: 1.9 });
  return [
    { img: cards.title, sec: 2.0 },
    card(0),
    seg(at('hatched') - 1.2, at('hatched') + 1.2, [{ se: 'hatch', at: at('hatched') }]),
    card(1),
    seg(at('race') + 0.2, at('race') + 3.2, [{ se: 'start', at: at('race') + 0.2 }]),
    card(2),
    // 1戦目のレースは録画で数秒で飛ばすので、レースの途中は KAMO CUP のスタートのあと（区間の帯と、走るカモが見える）
    seg(at('cupStart') + 0.8, at('cupStart') + 3.8),
    card(3),
    seg(at('paddock2'), at('paddock2') + 3.5),
    card(4),
    seg(at('cupGoal') - 3.5, at('cupGoal') + 1.0, [{ se: 'win', at: at('cupGoal') }]),
    card(5),
    seg(at('card') + 2.9, at('card') + 5.5, [{ se: 'card', at: at('card') + 2.9 }]),
  ];
}

/**
 * トレーラーの切り方（約42秒。すべて等速。D288）: つかみの札 → 場面ごとに右の説明を替えながら、卵 → 出走 → 区間 → 出走前 → 勝ち上がりと G1 → KAMO CUP → 引退カード → 終わりの札。
 */
function partsTrailer(m: MarkAt, cards: Cards): Part[] {
  const { at, count } = m;
  const lastUp = Math.max(0, count('up') - 1);
  return [
    { img: cards.wideTitle, sec: 3.0 },
    seg(at('hatched') - 1.6, at('hatched') + 2.2, [{ se: 'hatch', at: at('hatched') }], 0),
    seg(at('race') + 0.2, at('race') + 4.2, [{ se: 'start', at: at('race') + 0.2 }], 1),
    seg(at('cupStart') + 0.8, at('cupStart') + 5.3, undefined, 2),
    seg(at('paddock2'), at('paddock2') + 4.5, undefined, 3),
    seg(at('up', lastUp) + 0.1, at('up', lastUp) + 2.0, [{ se: 'levelup', at: at('up', lastUp) + 0.1 }], 4),
    seg(at('g1Goal') - 1.6, at('g1Goal') + 1.2, [{ se: 'win', at: at('g1Goal') }], 4),
    seg(at('cupAsk') + 0.2, at('cupAsk') + 2.6, undefined, 5),
    seg(at('cupGoal') - 6.0, at('cupGoal') + 1.5, [{ se: 'win', at: at('cupGoal') }], 5),
    seg(at('card') + 2.8, at('card') + 5.8, [{ se: 'card', at: at('card') + 2.8 }], 6),
  ];
}

/** ショートの長さの目安（秒）と置き場（D298。YouTube ショート。縦 1080×1920）。 */
const SHORTS_OUT = join(dirname(OUT), 'kamo-cup-shorts.mp4');
/** ショートの字幕の帯の高さ（録画の画素。上 15% に字幕。もとの画面の上のボタンを隠す）。 */
const SHORTS_BAND = 288;
/** レースの絵を切り出す幅（録画の画素。真ん中から。2倍にして横 1080 にする）と、縦に使う割合（上の空を少し落とす）。 */
const SHORTS_CROP = { w: 540, x: 270, topCut: 0.1, keep: 0.85 } as const;
/** 案3のアップ（D301）: 切り出す幅（4倍にして横 1080）と、真ん中にする位置（レースの絵の左からの割合。先頭は 0.66 あたりに映る）。 */
const SHORTS_ZOOM = { w: 270, at: 0.62 } as const;
/** 案3のショートの置き場。 */
const SHORTS_V3_OUT = { a: join(dirname(OUT), 'kamo-cup-shorts-v3a.mp4'), b: join(dirname(OUT), 'kamo-cup-shorts-v3b.mp4') } as const;

/** ショートの1場面（録画の区間か止めた1コマ。レースの絵だけを切り出して2倍にするか。上の字幕）。 */
interface ShortsPart {
  from: number;
  to: number;
  /** 止めた1コマを sec 秒出す（なければ区間を等速で）。 */
  hold?: number;
  /** 札の名前（あれば録画の代わりに、その札の画像を出す）。 */
  img?: string;
  race: boolean;
  /** レースの絵の大きさ（2: 真ん中を2倍・4: 先頭のあたりを4倍のアップ。D301）。 */
  zoom?: 2 | 4;
  caption: string;
  cues?: Cue[];
}

/**
 * ショートの切り方（約22秒。D298。5組のレビューを受けた案2。docs/sns/youtube-shorts.md）:
 * 最後の直線「▼のカモ、勝てる？」→ ゴールの直前で止めて「勝つ？負ける？ コメントで」→ 卵 → 出走前 → レース → 引退カード → 終わりの札 → 答え。
 * 答えは最後に出し、終わりからはじめにつながるようにする（くり返し見てもらう）。
 */
function partsShorts(m: MarkAt): ShortsPart[] {
  const { at } = m;
  const goal = at('cupGoal');
  return [
    { from: goal - 4.8, to: goal - 0.4, race: true, caption: '▼のカモ、勝てる？', cues: [{ se: 'start', at: goal - 4.8 }] },
    { from: goal - 0.4, to: goal - 0.4, hold: 3.0, race: true, caption: '勝つ？ 負ける？\nコメントで' },
    { from: at('hatched') - 1.2, to: at('hatched') + 1.0, race: false, caption: 'ドット絵のカモを育てる', cues: [{ se: 'hatch', at: at('hatched') }] },
    { from: at('paddock2'), to: at('paddock2') + 2.5, race: false, caption: '1戦は1分' },
    { from: at('cupStart') + 1.0, to: at('cupStart') + 3.5, race: true, caption: '陸・水・空を走る' },
    { from: at('card') + 2.9, to: at('card') + 5.4, race: false, caption: '結果はカードに', cues: [{ se: 'card', at: at('card') + 2.9 }] },
    { from: 0, to: 0, hold: 2.6, img: 'end', race: false, caption: '' },
    { from: goal - 0.4, to: goal + 2.0, race: true, caption: '答え：勝った！', cues: [{ se: 'win', at: goal }] },
  ];
}

/** KAMO CUP のレースの中で、名前の印のいちばんはじめ（なければ null）。 */
function markInCup(m: MarkAt, name: string): number | null {
  const from = m.at('cupStart');
  const to = m.at('cupGoal');
  for (let k = 0; k < m.count(name); k++) {
    const w = m.at(name, k);
    if (w >= from && w <= to) return w;
  }
  return null;
}

/**
 * ショートの案3-A（約11秒。D301。案2は最初の1〜2秒で87%がスワイプした）: 「カモに火がついた」から入り（先頭のあたりを2倍）、
 * ゴール前 → 写真判定の手前で止めて「勝ったのは何番？」→ 終わりの札「答えは固定コメントで」。炎がなければ、ゴール前から。4倍のアップはカモを外したのでやめた。
 */
function partsShortsV3a(m: MarkAt): ShortsPart[] {
  const goal = m.at('cupGoal');
  const fire = markInCup(m, 'fire');
  const open: ShortsPart =
    fire !== null
      ? { from: fire - 0.6, to: fire + 2.2, race: true, zoom: 2, caption: 'カモに\n火がついた', cues: [{ se: 'start', at: fire - 0.6 }] }
      : { from: goal - 5.6, to: goal - 3.0, race: true, zoom: 2, caption: 'ゴール前の\nカモのアップ', cues: [{ se: 'start', at: goal - 5.6 }] };
  return [
    open,
    { from: goal - 3.0, to: goal - 0.5, race: true, zoom: 2, caption: 'ゴール前' },
    { from: goal - 0.5, to: goal - 0.5, hold: 2.2, race: true, zoom: 2, caption: '勝ったのは何番？' },
    { from: 0, to: 0, hold: 3.0, img: 'endA', race: false, caption: '' },
  ];
}

/**
 * ショートの案3-B（約12秒。D301）: カモのアップ（4倍）で「全部ドット絵」→ 写真判定からゴールとカットイン（2倍）→ 終わりの札「このカモに名前をつけるなら？」。
 * 名づけは正解がないので、だれでもコメントを書ける（レビューの「名前をつけて」）。
 */
function partsShortsV3b(m: MarkAt): ShortsPart[] {
  const start = m.at('cupStart');
  const goal = m.at('cupGoal');
  return [
    { from: start + 1.2, to: start + 3.8, race: true, zoom: 2, caption: 'ドット絵の\nカモのレース', cues: [{ se: 'start', at: start + 1.2 }] },
    { from: goal - 3.6, to: goal - 1.0, race: true, zoom: 2, caption: 'ゴール前の\nたたき合い' },
    { from: goal - 1.0, to: goal + 1.6, race: true, zoom: 2, caption: '写真判定！', cues: [{ se: 'win', at: goal }] },
    { from: 0, to: 0, hold: 3.0, img: 'endB', race: false, caption: '' },
  ];
}

/** ショートの字幕の帯（1080×SHORTS_BAND。CSS 360×96 を3倍で撮る）の HTML。bright は案3の明るい帯（D301）。 */
function shortsCaptionHtml(text: string, bright = false): string {
  if (bright)
    return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>body{margin:0;width:360px;height:96px;background:#f3ead2;color:#14141f;font-family:'DotGothic16',monospace;display:flex;align-items:center;justify-content:center;text-align:center;font-size:30px;line-height:1.25;box-shadow:inset 0 -5px 0 #14141f}</style></head><body><div>${text.split('\n').join('<br>')}</div></body></html>`;
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>body{margin:0;width:360px;height:96px;background:#14141f;color:#ffc94a;font-family:'DotGothic16',monospace;display:flex;align-items:center;justify-content:center;text-align:center;font-size:28px;line-height:1.3;text-shadow:0 3px 0 #000;box-shadow:inset 0 -4px 0 #ffc94a}</style></head><body><div>${text.split('\n').join('<br>')}</div></body></html>`;
}

/** 案3の終わりの札（明るい地に問いかけ・kamocup.app を上半分に。D301）。 */
function shortsEndHtmlV3(base: string, question: string): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>body{margin:0;width:360px;height:640px;background:#6fb2e6;color:#14141f;font-family:'DotGothic16',monospace;display:flex;flex-direction:column;align-items:center;gap:16px;padding-top:60px;box-sizing:border-box;text-align:center}img{image-rendering:pixelated}.q{font-size:28px;line-height:1.3;background:#f3ead2;padding:12px 16px;box-shadow:inset 0 0 0 4px #14141f}.url{font-size:30px}.small{font-size:15px}.credit{font-size:10px}</style></head><body><div class="q">${question.split('\n').join('<br>')}</div><img src="${base}/kamo-cup-title.png" style="width:312px" alt="KAMO CUP"><div class="url">kamocup.app</div><div class="small">ブラウザで無料・登録なし<br>毎日0時に新しい卵</div><div class="credit">${CREDIT}</div></body></html>`;
}

/** ショートの終わりの札（kamocup.app を上半分に。下 20% と右の端はショートのボタンが重なるのであける）。 */
function shortsEndHtml(base: string): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap" rel="stylesheet"><style>${CARD_CSS}body{justify-content:flex-start;padding-top:90px;box-sizing:border-box}</style></head><body><img src="${base}/kamo-cup-title.png" style="width:312px" alt="KAMO CUP"><div class="url">kamocup.app</div><div class="frame mid">ブラウザで無料<br>登録なし</div><div class="small">${CREDIT}</div></body></html>`;
}

/**
 * ショートを作る（D298）。場面ごとに短い動画を作ってつなぎ、BGM と効果音を重ねる。
 * レースの場面は、録画のレースの絵（rect。CSS の座標）の真ん中を切り出して2倍にする（ドット絵は整数倍のまま）。どの場面も上に字幕の帯。
 */
function makeShorts(
  frames: Frame[],
  rect: { x: number; y: number; width: number; height: number },
  captions: Map<string, string>,
  ends: Map<string, string>,
  out: string,
  build: (m: MarkAt) => ShortsPart[] = partsShorts,
  tag = 'shorts',
): void {
  const off = frames.reduce((a, f) => a + (f.t - f.w), 0) / frames.length;
  const at = (name: string, k = 0): number => {
    const mk = marks.filter((x) => x.name === name)[k];
    if (!mk) throw new Error(`印がありません: ${name}`);
    return mk.w + off;
  };
  const count = (name: string) => marks.filter((x) => x.name === name).length;
  const parts = build({ at, count });
  const scale = 3;
  const cropY = Math.round((rect.y + rect.height * SHORTS_CROP.topCut) * scale);
  const cropH = Math.floor((rect.height * SHORTS_CROP.keep * scale) / 2) * 2;
  const clips: string[] = [];
  const se: [string, number][] = [];
  let clock = 0;
  parts.forEach((part, k) => {
    const entries: { file: string; sec: number }[] = [];
    let sec: number;
    if (part.img) {
      sec = part.hold ?? 2;
      entries.push({ file: ends.get(part.img) ?? ends.get('end')!, sec });
    } else if (part.hold) {
      sec = part.hold;
      const f = frames.filter((x) => x.t <= part.from).at(-1) ?? frames[0]!;
      entries.push({ file: f.file, sec });
    } else {
      sec = part.to - part.from;
      const startIdx = Math.max(0, frames.findIndex((f) => f.t > part.from) - 1);
      const sel = frames.slice(startIdx).filter((f, j) => j === 0 || f.t < part.to);
      sel.forEach((f, j) => {
        const a = Math.max(f.t, part.from);
        const b = Math.min(sel[j + 1]?.t ?? part.to, part.to);
        if (b > a) entries.push({ file: f.file, sec: b - a });
      });
    }
    for (const c of part.cues ?? []) se.push([c.se, clock + Math.max(0, (c.at ?? part.from) - part.from)]);
    clock += sec;
    const seq = toSequence(entries, join(RAW, `${tag}-${k}`));
    const clip = join(RAW, `${tag}-${k}.mp4`);
    const cap = captions.get(part.caption);
    // レースの場面: 真ん中を切り出して2倍（1080×cropH*2）。下に夜の色の地。上に字幕の帯
    // アップ（4倍。D301）: 先頭のあたり（レースの絵の左から SHORTS_ZOOM.at の割合）を、横 270・縦 cropH/2 で切り出す
    const zx = Math.round((rect.x + rect.width * SHORTS_ZOOM.at) * scale - SHORTS_ZOOM.w / 2);
    const zh = Math.floor(cropH / 4) * 2;
    // 案3（D301）の2倍は、先頭のあたり（右寄り）を真ん中にする（真ん中を切ると、先頭と勝ったカモが外れていた）
    const leadX = Math.max(0, Math.min(1080 - SHORTS_CROP.w, Math.round((rect.x + rect.width * SHORTS_ZOOM.at) * scale - SHORTS_CROP.w / 2)));
    const crop =
      part.zoom === 4
        ? `crop=${SHORTS_ZOOM.w}:${zh}:${zx}:${cropY + Math.round(cropH / 4)},scale=1080:${zh * 4}`
        : `crop=${SHORTS_CROP.w}:${cropH}:${tag === 'shorts' ? SHORTS_CROP.x : leadX}:${cropY},scale=${SHORTS_CROP.w * 2}:${cropH * 2}`;
    const bgColor = tag === 'shorts' ? '0x1e2140' : '0x6fb2e6';
    const base = part.race
      ? `color=c=${bgColor}:s=1080x1920:d=${sec.toFixed(3)}[bg];[0:v]scale=1080:1920:flags=neighbor,${crop}:flags=neighbor[rc];[bg][rc]overlay=0:${SHORTS_BAND + 24}[m]`
      : '[0:v]scale=1080:1920:flags=neighbor[m]';
    const filter = cap ? `${base};[m][1:v]overlay=0:0,format=yuv420p[v]` : `${base};[m]format=yuv420p[v]`;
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
        ...(cap ? ['-i', cap] : []),
        '-filter_complex',
        filter,
        '-map',
        '[v]',
        '-t',
        sec.toFixed(3),
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '20',
        '-tune',
        'animation',
        clip,
      ],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) throw new Error(`ffmpeg でショートの場面（${k}）を作れませんでした`);
    clips.push(clip);
  });
  const list = join(RAW, `${tag}-list.txt`);
  writeFileSync(list, clips.map((c) => `file '${resolve(c).replace(/\\/g, '/')}'`).join('\n'));
  const total = clock;
  const snd = (f: string) => resolve('src/web/public/sound', f);
  const mix = se.map(([, t], i) => `[${i + 2}:a]adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)},volume=0.9[s${i}]`).join(';');
  const filter = `[1:a]volume=0.55,afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2[bgm];${mix};[bgm]${se.map((_, i) => `[s${i}]`).join('')}amix=inputs=${se.length + 1}:duration=first:dropout_transition=0,volume=${se.length + 1}[a]`;
  const r = spawnSync(
    FFMPEG,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      list,
      '-i',
      snd('bgm/race.mp3'),
      ...se.flatMap(([f]) => ['-i', snd(`se/${f}.mp3`)]),
      '-filter_complex',
      filter,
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
      '160k',
      '-movflags',
      '+faststart',
      out,
    ],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Error('ffmpeg でショートをつなげませんでした');
}

/**
 * 15秒の切り方（6場面。すべて等速）: つかみ → 卵がかえる → 勝ち上がり（G1 へ）→ 出場しますか？ → KAMO CUP のゴール前と優勝（見せ場を長めに）→ 引退カード → 終わり。
 * 前は11場面（平均1.3秒・短いものは0.6秒）で、字幕が読めなかった。1場面は2秒くらいから、見せ場は4秒。
 */
function parts15(m: MarkAt, cards: Cards): Part[] {
  const { at, count } = m;
  const lastUp = Math.max(0, count('up') - 1);
  return [
    { img: cards.title, sec: 1.4 },
    seg(at('hatched') - 0.8, at('hatched') + 1.0, [{ se: 'hatch', at: at('hatched') }]),
    seg(at('up', lastUp) + 0.1, at('up', lastUp) + 1.7, [{ se: 'levelup', at: at('up', lastUp) + 0.1 }]),
    seg(at('cupAsk') + 0.2, at('cupAsk') + 2.1),
    // ゴールの少し前からカットイン（KAMO CUP 優勝！）まで
    seg(at('cupGoal') - 3.0, at('cupGoal') + 1.0, [{ se: 'win', at: at('cupGoal') }]),
    // 引退カードは、実績の知らせ（2.6秒で消える）が消えてから
    seg(at('card') + 2.9, at('card') + 5.2, [{ se: 'card', at: at('card') + 2.9 }]),
  ];
}

/**
 * 30秒の切り方（すべて等速）: 15秒に、1戦目のスタート・2戦目の出走前（はじめの3.5秒だけ）・G1 のゴール・KAMO CUP のゴール前を長めに・引退の場面を足す。
 * 前は出走前の選び方（15秒ほど）を3.6秒に縮めていて、いちばんせわしなかった。
 */
function parts30(m: MarkAt, cards: Cards): Part[] {
  const { at, count } = m;
  const lastUp = Math.max(0, count('up') - 1);
  return [
    { img: cards.title, sec: 2.0 },
    seg(at('hatched') - 1.2, at('hatched') + 1.2, [{ se: 'hatch', at: at('hatched') }]),
    seg(at('race') + 0.2, at('race') + 3.0, [{ se: 'start', at: at('race') + 0.2 }]),
    seg(at('paddock2'), at('paddock2') + 3.5),
    seg(at('up', lastUp) + 0.1, at('up', lastUp) + 1.8, [{ se: 'levelup', at: at('up', lastUp) + 0.1 }]),
    seg(at('g1Goal') - 1.4, at('g1Goal') + 1.0, [{ se: 'win', at: at('g1Goal') }]),
    seg(at('cupAsk') + 0.2, at('cupAsk') + 2.6),
    seg(at('cupGoal') - 4.5, at('cupGoal') + 1.0, [{ se: 'win', at: at('cupGoal') }]),
    seg(at('farewell') + 0.2, at('farewell') + 2.0),
    seg(at('card') + 2.8, at('card') + 5.4, [{ se: 'card', at: at('card') + 2.8 }]),
  ];
}

/**
 * SNS 用の動画を作る（15秒・30秒）。録画のコマから見どころを切り出し（速さを変えて長さを合わせる）、はじめと終わりの札をつけ、BGM と効果音を重ねる。
 * @param build 切り方（parts15 / parts30）。終わりの札は、残りの秒数（1.2秒以上）
 */
function makeTeaser(
  frames: Frame[],
  cards: Cards,
  total: number,
  build: (m: MarkAt, c: Cards) => Part[],
  out: string,
  endImg: string = cards.end,
  wide = false,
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
  parts.push({ img: endImg, sec: Math.max(1.2, total - used) });
  // 切り出したコマを、決めた長さに合うよう速さを変えて並べる。効果音の時刻も、できあがりの時刻に直す
  const entries: { file: string; sec: number }[] = [];
  // トレーラー（wide）: 後ろの横長の絵（札か、左右の背景）と、録画を出す時間（札のあいだは出さない）
  const back: { file: string; sec: number }[] = [];
  const shows: [number, number][] = [];
  const blank = frames[0]!.file;
  const se: [string, number][] = [];
  let clock = 0;
  for (const part of parts) {
    if ('img' in part) {
      entries.push({ file: wide ? blank : part.img, sec: part.sec });
      back.push({ file: part.img, sec: part.sec });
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
      back.push({ file: cards.wideSide[part.side ?? 0]!, sec: part.sec });
      shows.push([clock, clock + part.sec]);
    }
    clock += part.sec;
  }
  const seq = toSequence(entries, join(RAW, `${wide ? 'trailer' : 'teaser'}${total}`));
  const backSeq = wide ? toSequence(back, join(RAW, `trailer-back${total}`)) : '';
  // 音: レースの BGM（はじめから、終わりで消える）と効果音
  const snd = (f: string) => resolve('src/web/public/sound', f);
  const inputs = [
    '-framerate',
    '30',
    '-i',
    seq,
    '-i',
    snd('bgm/race.mp3'),
    ...se.flatMap(([f]) => ['-i', snd(`se/${f}.mp3`)]),
    ...(wide ? ['-framerate', '30', '-i', backSeq] : []),
  ];
  const mix = se.map(([, t], i) => `[${i + 2}:a]adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)},volume=0.9[s${i}]`).join(';');
  // トレーラー: 横長の絵の真ん中に、縦の録画を縮めずに重ねる（札のあいだは重ねない）
  const on = shows.map(([a, b]) => `between(t,${a.toFixed(3)},${(b - 0.001).toFixed(3)})`).join('+');
  const video = wide
    ? `[${se.length + 2}:v]scale=3840:2160:flags=neighbor[bk];[0:v]scale=1080:1920:flags=neighbor[gm];[bk][gm]overlay=(W-w)/2:(H-h)/2:enable='${on}',format=yuv420p[v]`
    : '[0:v]scale=1080:1920:flags=neighbor,format=yuv420p[v]';
  // ffmpeg 4.2 の amix には normalize がないので、足したあとで入力の数だけ大きくする
  const filter = `${video};[1:a]volume=0.55,afade=t=out:st=${total - 1.2}:d=1.2[bgm];${mix};[bgm]${se.map((_, i) => `[s${i}]`).join('')}amix=inputs=${se.length + 1}:duration=first:dropout_transition=0,volume=${se.length + 1}[a]`;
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

/** 勝ち上がった先のクラスの呼び名。 */
const CLASS_LABEL: Partial<Record<string, string>> = { yosen: 'L', junkessho: '重賞', kessho: 'G1' };
/** いつもの字幕（勝ち上がりのあいだ）。 */
const CLIMB = 'その日のうちに\n未勝利 → L → 重賞 → G1';

try {
  // KAMO CUP で優勝する手順を、core で先に探す（新しいサーバーにはゴーストがいないので、結果は core と同じ）
  const plan = findPlan();
  say(`プレイヤー ${plan.pid.slice(0, 8)}…（${DAY}。${plan.stages.join('→')} → KAMO CUP ${plan.place}着の見込み。勝ち上がり ${plan.ups.join('・')}）`);
  server = startServer(PORT);
  await ready(BASE);

  // 広告のサーバーにはつながない（tests/e2e と同じ。読み込みの完了が遅れる）
  const browser = await chromium.launch({
    channel: 'msedge',
    args: ['--host-resolver-rules=MAP pagead2.googlesyndication.com 127.0.0.1, MAP *.googlesyndication.com 127.0.0.1'],
  });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: plan.pid, url: BASE }]);
  // 実況の見どころ（炎など）の印を、ページから残す（D301）
  await ctx.exposeFunction('kamoHap', (name: string) => {
    mark(name);
  });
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
  await cap(p, 'ドット絵のカモを育てて、レースに出す\n毎日0時に、新しい「今日の卵」');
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

  // 3. 1戦目（おすすめの調教とエサで、出走を押すだけ）
  await cap(p, 'はじめは「出走！」を押すだけ');
  await raceTurn(p, plan.turns[0]!, { slow: true, full: false });
  await cap(p, '');
  await wait(p, 2000);

  // 4. 続けて勝ち上がる（2戦目は出走前の選び方をゆっくり見せる。最後の1戦（G1 の優勝）は最後まで見せる）
  let k = 1;
  let cupDone = false;
  let upNo = 0;
  for (let guard = 0; guard < 120; guard++) {
    await wait(p, 200);
    if (await p.$('[data-qs]')) break;
    // KAMO CUP に出るかを聞くダイアログ（D257）→ 出る
    if (await p.$('[data-cup-ask]')) {
      mark('cupAsk');
      await cap(p, 'G1 を勝ったら、KAMO CUP の出走権\n走ったら引退の、最後の1戦');
      await wait(p, 2800);
      await tap(p, '[data-cup-go]', 300, 200);
      // KAMO CUP の出走前（10羽立て。人が足りない枠は名物のカモ）
      await cap(p, 'KAMO CUP は10羽立て\n名物のカモも出てくる');
      mark('cupPaddock');
      await raceTurn(p, plan.cup, { slow: false, full: true, goal: 'cupGoal', start: 'cupStart' });
      mark('cupEnd');
      cupDone = true;
      await cap(p, '');
      await wait(p, 2600);
      await tap(p, '[data-next]', 300, 200);
      continue;
    }
    // 引退の場面（D238）
    if (await p.$('[data-farewell-go]')) {
      mark('farewell');
      await cap(p, 'KAMO CUP を走ったら引退');
      await wait(p, 2600);
      await tap(p, '[data-farewell-go]', 300, 200);
      continue;
    }
    if (await p.$('[data-start]')) {
      const st = plan.turns[k];
      if (!st) throw new Error('手順より多く走ろうとしました');
      const last = k === plan.turns.length - 1;
      if (k === 1) {
        await cap(p, '2戦目から、レース・調教・エサ・作戦を選んで\n隠れた得意を読む');
        mark('paddock2');
      } else if (last) await cap(p, 'G1 を勝てば、KAMO CUP の出走権');
      await raceTurn(p, st, { slow: k === 1, full: last, ...(last ? { goal: 'g1Goal' } : {}) });
      if (last) {
        mark('g1End');
        await cap(p, 'G1 優勝！\nKAMO CUP の出走権を獲得');
        await wait(p, 2600);
      } else await wait(p, 1300);
      if (k === 1) await cap(p, CLIMB);
      k++;
      continue;
    }
    if (await p.$('[data-next]')) {
      await tap(p, '[data-next]', 300, 200);
      continue;
    }
    if (await p.$('[data-go]:not([disabled])')) {
      const h = ((await p.textContent('.res-head').catch(() => '')) ?? '').trim();
      const to = CLASS_LABEL[plan.ups[upNo++] ?? ''];
      await cap(p, to ? `勝ち上がり！ ${to} へ` : /[！!]$/.test(h) ? h : `${h}！`);
      mark('up');
      await wait(p, 1800);
      await tap(p, '[data-go]', 200, 200);
      await cap(p, CLIMB);
      continue;
    }
    if (await p.$('[data-quiz]')) {
      await tap(p, '[data-quiz]');
      continue;
    }
    if (await p.$('[data-run]')) {
      await wait(p, 700);
      await tap(p, '[data-run]', 300, 200);
    }
  }
  if (!cupDone) throw new Error('KAMO CUP を走れませんでした');

  // 5. 読み当て（いちばん得意な区間と天気）
  await p.waitForSelector('[data-qs]');
  await cap(p, '引退したら、隠れた得意を読み当て');
  await wait(p, 1800);
  await tap(p, `[data-qs="${plan.quiz.section}"]`, 500, 300);
  await tap(p, `[data-qw="${plan.quiz.weather}"]`, 500, 300);
  if (await p.$('[data-qt]')) await tap(p, '[data-qt]', 500, 300);
  await tap(p, '[data-answer]', 600, 0);
  await tap(p, '[data-end-skip]', 600, 0);
  await tap(p, '[data-end-next]', 600, 0);
  // 6. 引退カード
  await p.waitForSelector('.card-png', { timeout: 60000 });
  mark('card');
  await cap(p, '結果は「上位〇%」の引退カードに\n答えは載らないので、そのままシェア');
  await p.locator('.card-png').scrollIntoViewIfNeeded();
  await wait(p, 5500);
  await p.mouse.wheel(0, 500);
  await wait(p, 2200);
  await cap(p, 'KAMO CUP（カモカップ）\n毎日0時に新しい卵・G1 を勝ったら KAMO CUP');
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(p, 3500);

  const frames = await stopCapture();
  // SNS 用の札（字幕や印を重ねない、別の窓で撮る）
  const cardCtx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3 });
  const cp = await cardCtx.newPage();
  const cards: Cards = {
    title: join(RAW, 'card-title.jpg'),
    end: join(RAW, 'card-end.jpg'),
    endIntro: join(RAW, 'card-end-intro.jpg'),
    explain: EXPLAIN.map((_, k) => join(RAW, `card-explain-${k}.jpg`)),
    wideTitle: join(RAW, 'wide-title.jpg'),
    wideEnd: join(RAW, 'wide-end.jpg'),
    wideSide: TRAILER_TEXT.map((_, k) => join(RAW, `wide-side-${k}.jpg`)),
  };
  /** 札を1枚撮る。 */
  const shoot = async (html: string, path: string) => {
    await cp.setContent(html.replace('{W}', '312'), { waitUntil: 'networkidle' });
    await cp.evaluate(() => document.fonts.ready);
    await cp.screenshot({ path, type: 'jpeg', quality: 95 });
  };
  await shoot(cardHtml('title', BASE), cards.title);
  await shoot(cardHtml('end', BASE), cards.end);
  await shoot(cardHtml('endIntro', BASE), cards.endIntro);
  for (const [k, text] of EXPLAIN.entries()) await shoot(cardHtml('explain', BASE, text), cards.explain[k]!);
  await cardCtx.close();
  // トレーラーの横長の札と背景（D288。2倍で 3840×2160）
  const wideCtx = await browser.newContext({ viewport: WIDE, deviceScaleFactor: 2 });
  const wp = await wideCtx.newPage();
  /** 横長の札を1枚撮る。 */
  const shootWide = async (html: string, path: string) => {
    await wp.setContent(html, { waitUntil: 'networkidle' });
    await wp.evaluate(() => document.fonts.ready);
    await wp.screenshot({ path, type: 'jpeg', quality: 95 });
  };
  await shootWide(wideHtml('title', BASE), cards.wideTitle);
  await shootWide(wideHtml('end', BASE), cards.wideEnd);
  for (const [k, text] of TRAILER_TEXT.entries()) await shootWide(wideHtml('side', BASE, text), cards.wideSide[k]!);
  await wideCtx.close();
  // ショートの字幕の帯（CSS 360×96 を3倍）と終わりの札（D298）
  const capCtx = await browser.newContext({ viewport: { width: VIEW.width, height: SHORTS_BAND / 3 }, deviceScaleFactor: 3 });
  const capPage = await capCtx.newPage();
  const captions = new Map<string, string>();
  const captionsV3 = new Map<string, string>();
  const dummy: MarkAt = { at: () => 0, count: () => 1 };
  const capTexts = [...new Set(partsShorts(dummy).map((x) => x.caption))].filter(Boolean);
  // 案3-A は炎がないときの入り（ゴール前のアップ）の字幕も撮っておく
  const capTextsV3 = [...new Set([...partsShortsV3a(dummy), ...partsShortsV3b(dummy)].map((x) => x.caption).concat('ゴール前の\nカモのアップ'))].filter(
    Boolean,
  );
  for (const [k, text] of capTextsV3.entries()) {
    const path = join(RAW, `shorts3-cap-${k}.png`);
    await capPage.setContent(shortsCaptionHtml(text, true), { waitUntil: 'networkidle' });
    await capPage.evaluate(() => document.fonts.ready);
    await capPage.screenshot({ path });
    captionsV3.set(text, path);
  }
  for (const [k, text] of capTexts.entries()) {
    const path = join(RAW, `shorts-cap-${k}.png`);
    await capPage.setContent(shortsCaptionHtml(text), { waitUntil: 'networkidle' });
    await capPage.evaluate(() => document.fonts.ready);
    await capPage.screenshot({ path });
    captions.set(text, path);
  }
  await capCtx.close();
  const shortsEnd = join(RAW, 'shorts-end.jpg');
  const endCtx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3 });
  const endPage = await endCtx.newPage();
  await endPage.setContent(shortsEndHtml(BASE), { waitUntil: 'networkidle' });
  await endPage.evaluate(() => document.fonts.ready);
  await endPage.screenshot({ path: shortsEnd, type: 'jpeg', quality: 95 });
  // 案3の終わりの札（D301）
  const endsV3 = new Map<string, string>();
  for (const [key, q] of [
    ['endA', '勝ったのは何番？\n答えは固定コメントで'],
    ['endB', 'このカモに\n名前をつけるなら？'],
  ] as const) {
    const path = join(RAW, `shorts3-${key}.jpg`);
    await endPage.setContent(shortsEndHtmlV3(BASE, q), { waitUntil: 'networkidle' });
    await endPage.evaluate(() => document.fonts.ready);
    await endPage.screenshot({ path, type: 'jpeg', quality: 95 });
    endsV3.set(key, path);
  }
  await endCtx.close();
  await ctx.close();
  await browser.close();
  say(`録画 ${Math.round((Date.now() - started) / 1000)} 秒・${frames.length} コマ・印 ${marks.map((x) => x.name).join(',')}`);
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
  // 紹介動画（どういうゲームか。最初の投稿用）
  makeTeaser(frames, cards, INTRO_SEC, partsIntro, INTRO_OUT, cards.endIntro);
  say(`紹介動画（${INTRO_SEC}秒）: ${INTRO_OUT}${existsSync(INTRO_OUT) ? '' : '（見つかりません）'}`);
  // YouTube 用のトレーラー（D288。横 3840×2160）
  makeTeaser(frames, cards, TRAILER_SEC, partsTrailer, TRAILER_OUT, cards.wideEnd, true);
  say(`トレーラー（${TRAILER_SEC}秒）: ${TRAILER_OUT}${existsSync(TRAILER_OUT) ? '' : '（見つかりません）'}`);
  // YouTube ショート（D298）
  const rect = recordedRect();
  if (!rect) throw new Error('KAMO CUP のレースの絵の場所がとれませんでした');
  makeShorts(frames, rect, captions, new Map([['end', shortsEnd]]), SHORTS_OUT);
  // 案3（D301）
  makeShorts(frames, rect, captionsV3, endsV3, SHORTS_V3_OUT.a, partsShortsV3a, 'shorts3a');
  makeShorts(frames, rect, captionsV3, endsV3, SHORTS_V3_OUT.b, partsShortsV3b, 'shorts3b');
  say(`ショート案3: ${SHORTS_V3_OUT.a}・${SHORTS_V3_OUT.b}`);

  say(`ショート: ${SHORTS_OUT}${existsSync(SHORTS_OUT) ? '' : '（見つかりません）'}`);
  if (!process.env.KEEP_RAW) rmSync(RAW, { recursive: true, force: true });
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server?.kill();
  process.exit();
}
