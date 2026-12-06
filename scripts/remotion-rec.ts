/**
 * Remotion で組み立てる説明のショート（D347）の材料を撮る（開発用）。本物の画面を、字幕を重ねずに遊んで録る
 * （前の録画は、ほかの動画の字幕が上のほうに焼きこまれていた。D346）。押した場所にだけ、ドット絵らしい四角の印を出す。
 * - s1「どこが得意？」: 卵 → 名前 → 1戦目（おまかせ）→ 2戦目の出走前（読みメモ・調教の手ごたえ）→ 陸・水・空のレース → 引退させる → 読み当て → 答え合わせ → 引退カード（答えも載る）
 * - s3「毎時0分の予想レース」: 予想する → だれも予想していないカモを選ぶ → 0分に発走 → 結果（もらえた pt）→ 結果のレース
 * コマと見どころの印を <出力>/<ショート>/session.json に残す（scripts/rec-marks.ts で読む）。
 * 使い方: npm run build してから npm run video:rec -- [出力のフォルダ（初期は docs/sample/video/raw。git に入れない）] [s1|s3]
 */
import type { Browser, Page } from 'playwright';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { HOURLY_SIZE } from '../src/core/duckcup.ts';
import { BASE_FOODS, FOOD_SECTION, SECTIONS, bestSection, newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { trainAdvice } from '../src/core/duckpreptip.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { VIEW } from '../video/kit.ts';
import { S3_WINNER_LANE } from '../video/s3.ts';
import { SHORTS } from '../video/shorts.ts';
import { say, startCapture } from './shorts-kit.ts';
import type { RecMark } from './rec-marks.ts';
import { TAP_MARK, addClock, launchRecBrowser, ready, startServer, tap as tapSlow } from './rec-server.ts';

const OUT = path.resolve(process.argv[2] ?? 'docs/sample/video/raw');
const ONLY = process.argv[3];
/** 撮影のサーバー（ほかの道具の 8791・8796・e2e の 8798 と分ける）。下見のサーバーは +1。 */
const PORT = 8800;
const SALT = 'remotion';
const NAME = 'ガー子';
/** 遊ぶ日（版10。はじめの数戦が勝ちやすい日。D344）。 */
const DAY = process.env.VIDEO_DAY ?? '2026-11-30';
/** s1 を始める時刻（日本時間。日は playerFor で探す）。 */
const S1_TIME = 'T10:00:00+09:00';
/** 1日（ミリ秒）。 */
const DAY_MS = 86_400_000;
/** s3 の下見を始める時刻（日本時間）と、下見で探す毎時のレースの数（11時から。1着が台本の枠 S3_WINNER_LANE になる回を探す）。 */
const S3_SCOUT_AT = `${DAY}T10:58:00+09:00`;
const S3_SCOUT_HOURS = 12;
/** s3 を、発走の何分前から撮るか（ミリ秒）。 */
const S3_LEAD_MS = 2 * 60_000;
/** 発走のあと、結果が出るまで時計を進める（ミリ秒）。 */
const AFTER_START_MS = 60_000;
/** 発走の何ミリ秒前まで時計を進めて、残りを本当の時間で見せるか（数字が0に向かうところ）。 */
const COUNTDOWN_LIVE_MS = 6000;
/** ほかの人の予想の人数（1着になるカモのほかの9羽へ、人気の順に。1着のカモはだれも予想していない形にして、当てた人が少ないほど多くもらえるところを見せる）。 */
const OTHER_PICKS = [7, 5, 4, 3, 2, 2, 1, 1, 1];
/** ゆっくり見せる待ち時間（ミリ秒）。 */
const BEAT_MS = 700;
const LOOK_MS = 2600;
/** 卵を押す間（ミリ秒）。 */
const EGG_TAP_MS = 420;
/** 要素を動かす先の、画面の上からの高さ（CSS の画素）。 */
const TOP_GAP = 100;
/** s1 の日とカモを探す数（日は DAY から先へ。カモは日ごとに。1戦目の勝ち負けで2戦目のクラスが変わる）。 */
const S1_DAYS = 60;
const S1_PIDS = 8;
/** 調教の絵（カモが走る・泳ぐ・飛ぶ）が終わって、手ごたえの字が出るまで（ミリ秒）。 */
const TRAIN_ANIM_MS = 2400;

/** 録画1本分（コマを撮り始めたページと、印）。 */
class Session {
  readonly marks: RecMark[] = [];
  constructor(
    readonly page: Page,
    private readonly folder: string,
    private readonly stop: () => Promise<{ file: string; w: number; at: number }[]>,
  ) {}
  /** 見どころの印を、いまの時刻で残す。 */
  mark(name: string): void {
    this.marks.push({ name, w: Date.now() / 1000 });
  }
  /** 撮り終えて、コマと印を session.json に書く。台本（video/s1.ts・s3.ts）の場面の印がそろっていなければ止める（切り出すときでなく、撮ったときに分かるように）。 */
  async save(): Promise<void> {
    const frames = (await this.stop()).map((f) => ({ file: f.file, t: f.w, w: f.at }));
    writeFileSync(path.join(this.folder, 'session.json'), JSON.stringify({ frames, marks: this.marks }));
    const id = path.basename(this.folder);
    say(`${id}: ${String(frames.length)}コマ・印 ${this.marks.map((m) => m.name).join(' ')}`);
    const scenes = SHORTS.find((x) => x.id === id)?.scenes ?? [];
    const missing = scenes.map((x) => x.mark).filter((m) => !this.marks.some((x) => x.name === m));
    if (missing.length > 0) throw new Error(`台本の印がとれていません: ${missing.join('・')}`);
  }
}

/** ページを開いて、読み込みが終わってから撮り始める（コマは <出力>/<id>/ に置く）。 */
async function begin(browser: Browser, base: string, id: string, pid: string): Promise<Session> {
  const folder = path.join(OUT, id);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: pid, url: base }]);
  await ctx.addInitScript(TAP_MARK);
  const page = await ctx.newPage();
  page.on('pageerror', (error) => say(`画面のエラー: ${error.message}`));
  await page.goto(`${base}/duck.html`);
  await page.waitForSelector('[data-egg], [data-predict]');
  await page.evaluate(() => document.fonts.ready);
  return new Session(page, folder, await startCapture(await ctx.newCDPSession(page), folder, 'f'));
}

/** 見えるところまで寄せて、少し待ってから押す（rec-server.ts の tap。待ちの初期値はこの道具のもの）。 */
const tap = (p: Page, sel: string, before = BEAT_MS, after = BEAT_MS / 2): Promise<void> => tapSlow(p, sel, before, after);

/** 要素を画面の上から TOP_GAP の高さへ動かす（なめらかに。切り出すところに、大事なところが来るように）。 */
async function toTop(p: Page, sel: string): Promise<void> {
  await p
    .locator(sel)
    .first()
    .evaluate((element, gap) => window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - gap, behavior: 'smooth' }), TOP_GAP);
  await p.waitForTimeout(BEAT_MS);
}

/** 結果の画面から、次の出走前の画面まで進む（勝ち上がりの画面や今日のカモの画面をはさむことがある）。 */
async function toPaddock(p: Page): Promise<void> {
  for (let guard = 0; guard < 20 && !(await p.$('[data-start]')); guard++) {
    if (await p.$('[data-go]:not([disabled])')) await tap(p, '[data-go]');
    else if (await p.$('[data-run]')) await tap(p, '[data-run]');
    else await p.waitForTimeout(BEAT_MS / 2);
  }
  await p.waitForSelector('[data-start]', { state: 'attached' });
}

/** レースの絵で、1着がゴールした時刻に印を残す（実況に1着のゴールが出たとき）。 */
async function markGoal(s: Session, name: string): Promise<void> {
  await s.page
    .waitForFunction(() => /1着|ゴールイン/.test(document.querySelector('[data-talk]')?.textContent ?? ''), undefined, { timeout: 120_000, polling: 50 })
    .then(() => s.mark(name))
    .catch(() => say(`ゴールの印（${name}）がとれませんでした`));
}

/** ショートごとに決まったプレイヤーの番号（撮りなおしても同じカモ・同じ結果になる）。 */
const pidFor = (short: string): string => createHash('sha256').update(`kamo-remotion:${short}`).digest('hex').slice(0, 32);

/** 1戦目の「おまかせ」と同じ選び方（画面の autoPick: いちばん長い区間の調教と、その区間のエサ。scripts/duck-video.ts の videoPick と同じ）。 */
function autoFirst(c: Career, key: string): TurnChoice {
  const opt = raceOptions(c, key)[0]!;
  let longest = opt.course.segments[0]!;
  for (const g of opt.course.segments) if (g.len > longest.len) longest = g;
  // 調教は画面の「おすすめ」と同じ（D362・D364）
  return { option: 0, training: trainAdvice(opt, null, c.motivation).pick, food: BASE_FOODS.find((food) => FOOD_SECTION[food] === longest.kind)! };
}

/** その日から d 日あとの日付（YYYY-MM-DD）。 */
const dayAfter = (day: string, d: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + d * DAY_MS).toISOString().slice(0, 10);

/**
 * s1 の日とプレイヤーの番号と、2戦目に選ぶレースの札と、読み当ての答え（鍵はサーバーと同じ kamoKey で作る）。
 * 2戦目の出走前に「陸・水・空がまざった晴れのレース」が出る日とカモを、core で1戦目を走らせて探す（雨は雨すじと雨つぶで背景がうるさく、カモが見づらい。D353）。
 * レース表は、その日・クラス・戦目で全員おなじ（D116）なので、カモより日を変えて探す。
 */
async function playerFor(): Promise<{ day: string; pid: string; option: number; section: string; weather: string; trait: string }> {
  for (let d = 0; d < S1_DAYS; d++) {
    const day = dayAfter(DAY, d);
    for (let n = 0; n < S1_PIDS; n++) {
      const pid = pidFor(n === 0 ? 's1' : `s1-${String(n)}`);
      const key = await kamoKey(SALT, pid);
      const born = newCareer(day, key, 0);
      const second = playTurn(born, key, autoFirst(born, key)).career;
      const option = raceOptions(second, key).findIndex((o) => new Set(o.course.segments.map((g) => g.kind)).size === SECTIONS.length && o.weather === 'hare');
      if (option !== -1) return { day, pid, option, section: bestSection(born.ability), weather: born.ability.weather, trait: born.ability.quirk };
    }
  }
  throw new Error('2戦目に、陸・水・空がまざった晴れのレースが出る日とカモが見つかりませんでした');
}

/** s1 の前半: 卵 → 名前 → 1戦目（おまかせ。少し見て結果へ）→ 2戦目の出走前。 */
async function s1Debut(s: Session): Promise<void> {
  const p = s.page;
  await p.waitForTimeout(LOOK_MS);
  s.mark('egg');
  for (let i = 0; i < 12 && !(await p.$('[data-name]')); i++) {
    // 割れる途中は押せないことがある（次の回でまた押す）
    await p.click('[data-egg]').catch((error: unknown) => error);
    await p.waitForTimeout(EGG_TAP_MS);
  }
  await p.waitForSelector('[data-name]');
  s.mark('hatched');
  await p.waitForTimeout(LOOK_MS);
  await p.fill('[data-name]', '');
  await p.locator('[data-name]').pressSequentially(NAME, { delay: 200 });
  await tap(p, '[data-go]');
  // デビュー戦は「おまかせで出走」の1回で走る（D364）
  await p.waitForSelector('[data-auto]', { timeout: 20_000 });
  await tap(p, '[data-auto]', BEAT_MS, 0);
  await p.waitForSelector('[data-skip]');
  s.mark('race1');
  await p.waitForTimeout(LOOK_MS * 2);
  await p.click('[data-skip]');
  await p.waitForSelector('[data-next]');
  await tap(p, '[data-next]');
  await toPaddock(p);
}

/** s1「どこが得意？」を撮る。 */
async function shootS1(browser: Browser): Promise<void> {
  const base = `http://localhost:${String(PORT)}`;
  const me = await playerFor();
  say(`s1: ${me.day} のカモで撮る（2戦目は ${String(me.option)} 番目の札。晴れの陸・水・空のレース）`);
  const server = startServer({ port: PORT, at: `${me.day}${S1_TIME}`, salt: SALT });
  try {
    await ready(base, server);
    const s = await begin(browser, base, 's1', me.pid);
    const p = s.page;
    await s1Debut(s);
    // 2戦目の出走前: 自分で選ぶ → 読みメモ（陸？水？空？）→ 陸・水・空のまざったレース → 得意な区間の調教 → 手ごたえ
    await tap(p, '[data-manual]');
    if (!(await p.$('[data-memo][open]'))) await tap(p, '[data-memo] summary');
    await toTop(p, '[data-memo]');
    s.mark('memo');
    await p.waitForTimeout(LOOK_MS);
    await tap(p, `[data-o="${String(me.option)}"]`);
    await toTop(p, '[data-t]');
    s.mark('train');
    await tap(p, `[data-t="${me.section}"]`);
    await tap(p, '[data-t-ok]');
    await p.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
    await p.waitForTimeout(TRAIN_ANIM_MS);
    await toTop(p, '[data-feel-train]');
    s.mark('feel');
    await p.waitForTimeout(LOOK_MS * 2);
    await tap(p, '[data-f]');
    await tap(p, '[data-f-ok]');
    await p.waitForSelector('[data-start]:not([disabled])', { timeout: 15_000 });
    await tap(p, '[data-start]', BEAT_MS, 0);
    await p.waitForSelector('[data-skip]');
    s.mark('race2');
    await markGoal(s, 'goal2');
    await p.waitForSelector('[data-next]', { timeout: 120_000 });
    await p.waitForTimeout(LOOK_MS);
    // 引退させる → 読み当て → 答え合わせ（読み当て 3/3 まで）
    await p.goto(`${base}/duck.html`);
    await p.waitForSelector('[data-retire]');
    await tap(p, '[data-retire]');
    await tap(p, '[data-yes]');
    await p.waitForSelector('[data-qs]');
    await toTop(p, 'section:has([data-qs])');
    s.mark('quiz');
    await p.waitForTimeout(LOOK_MS);
    await tap(p, `[data-qs="${me.section}"]`);
    await tap(p, `[data-qw="${me.weather}"]`);
    await tap(p, `[data-qt="${me.trait}"]`);
    await tap(p, '[data-answer]', BEAT_MS, 0);
    s.mark('answer');
    await p.waitForSelector('.end-hits', { timeout: 30_000 });
    await toTop(p, '[data-e-ans]');
    s.mark('hits');
    await p.waitForTimeout(LOOK_MS * 2);
    // 引退カード（隠れていた得意と性格も載る。D355）
    await p.waitForSelector('[data-end-next]:not([hidden])', { timeout: 30_000 });
    await tap(p, '[data-end-next]');
    await p.waitForSelector('.card-png', { timeout: 60_000 });
    await toTop(p, '.card-png');
    s.mark('card');
    await p.waitForTimeout(LOOK_MS * 2);
    await s.save();
  } finally {
    server.kill();
  }
}

/** 下見: 同じ塩のサーバーで、毎時のレースを11時から順に走らせ、台本の枠（S3_WINNER_LANE）のカモが勝つ回を探す（結果は塩とレースの番号で決まる）。 */
async function scoutHourly(): Promise<{ race: string; start: number }> {
  const base = `http://localhost:${String(PORT + 1)}`;
  const server = startServer({ port: PORT + 1, at: S3_SCOUT_AT, salt: SALT });
  try {
    await ready(base, server);
    for (let k = 0; k < S3_SCOUT_HOURS; k++) {
      // 次のレースを作ってから（出走表が決まる）、その発走のあとへ
      const next = ((await (await fetch(`${base}/api/kamo/predict`)).json()) as { next: { race: string; startAt: string } }).next;
      const start = Date.parse(next.startAt);
      await addClock(base, start + AFTER_START_MS - (await addClock(base, 0)));
      const hub = (await (await fetch(`${base}/api/kamo/predict`)).json()) as { last: { race: string; result: { winnerLane: number } | null } | null };
      if (hub.last?.race === next.race && hub.last.result?.winnerLane === S3_WINNER_LANE) return { race: next.race, start };
    }
    throw new Error(`下見で、${String(S3_WINNER_LANE)}番が勝つ回が見つかりませんでした`);
  } finally {
    server.kill();
  }
}

/** ほかの人の予想を入れる（人ごとに別の回線に見えるよう、ブラウザの名前を変える）。1着になるカモ（winner）は、だれも予想しない。 */
async function otherPicks(base: string, race: string, winner: number): Promise<void> {
  if (OTHER_PICKS.length !== HOURLY_SIZE - 1) throw new Error(`ほかの人の予想（OTHER_PICKS）は、1着のほかの ${String(HOURLY_SIZE - 1)}羽ぶん`);
  const lanes = OTHER_PICKS.flatMap((n, k) => Array.from({ length: n }, () => (k + 1 < winner ? k + 1 : k + 2)));
  for (const [i, lane] of lanes.entries()) {
    const r = await fetch(`${base}/api/kamo/predict/pick`, {
      method: 'POST',
      headers: { cookie: `kc_pid=${randomBytes(16).toString('hex')}`, 'content-type': 'application/json', 'user-agent': `kamo-rec-${String(i)}` },
      body: JSON.stringify({ race, lane }),
    });
    if (!r.ok) throw new Error(`ほかの人の予想を入れられませんでした（${String(r.status)}）`);
  }
}

/** s3「毎時0分の予想レース」を撮る。 */
async function shootS3(browser: Browser): Promise<void> {
  const { race, start } = await scoutHourly();
  const lane = S3_WINNER_LANE;
  say(`${race}（${new Date(start).toISOString()}）の1着は ${String(lane)}番（下見）`);
  const base = `http://localhost:${String(PORT)}`;
  const server = startServer({ port: PORT, at: start - S3_LEAD_MS, salt: SALT });
  try {
    await ready(base, server);
    const hub = (await (await fetch(`${base}/api/kamo/predict`)).json()) as { next: { race: string } };
    if (hub.next.race !== race) throw new Error(`下見のレース（${race}）と、撮るレース（${hub.next.race}）がちがいます`);
    await otherPicks(base, race, lane);
    const s = await begin(browser, base, 's3', pidFor('s3'));
    const p = s.page;
    await p.waitForTimeout(BEAT_MS);
    s.mark('home');
    // はじめての人の画面に予想の入口はない（D349）ので、発走の通知と同じ道で開く
    await p.goto(`${base}/duck.html?from=push`);
    await p.waitForSelector('[data-pk]');
    await toTop(p, '.pick-race');
    s.mark('list');
    await p.waitForTimeout(LOOK_MS);
    // 1着になるカモ（だれも予想していない・もらえる pt が多い）の札を上へ
    const row = `.pick-race [data-pk$="|${String(lane)}"]`;
    await toTop(p, row);
    s.mark('row');
    await p.waitForTimeout(BEAT_MS);
    await tap(p, row);
    await p.waitForSelector(`text=${String(lane)}番を予想中`);
    s.mark('picked');
    await p.waitForTimeout(LOOK_MS);
    // 発走の少し前まで時計を進め、残りの数字が0に向かうところを見せる
    await addClock(base, start - COUNTDOWN_LIVE_MS - (await addClock(base, 0)));
    await p.goto(`${base}/duck.html?from=push`);
    await p.waitForSelector('[data-pk]');
    await toTop(p, '.pick-race');
    s.mark('countdown');
    await p.waitForTimeout(COUNTDOWN_LIVE_MS + BEAT_MS);
    await p.goto(`${base}/duck.html?from=push`);
    await p.waitForSelector('[data-pk-done]');
    await toTop(p, '[data-pk-done]');
    s.mark('result');
    await p.waitForTimeout(LOOK_MS * 2);
    await tap(p, '[data-pk-see]');
    await p.waitForSelector('[data-skip]');
    s.mark('race');
    await markGoal(s, 'goal');
    await p.waitForSelector('[data-next]', { timeout: 120_000 });
    await p.waitForTimeout(LOOK_MS);
    await s.save();
  } finally {
    server.kill();
  }
}

const browser = await launchRecBrowser();
try {
  if (ONLY !== 's3') await shootS1(browser);
  if (ONLY !== 's1') await shootS3(browser);
} finally {
  await browser.close();
}
