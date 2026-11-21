/**
 * KAMO CUP の画面の通しテスト（Playwright + Windows の Edge）。R11。
 * 今日の卵を割る → 名前 → 1戦目 → 今日のカモの画面（開き直して続き）→ その日のうちに続けて走る（D147）
 * → 読み当て → 引退カード（サーバーに記録）→ シェアの着地ページ → 遊び始める → おかわりの卵
 * → 今夜の予想レースに予想 → 締切のあとに結果のレース → 次の日の卵で血統、を本物の画面で通す。
 * G1 に上がったら、毎晩21時の KAMO CUP（調教・エサ・作戦を決める → 時計を21時5分へ → 結果を見る）も通す（D125）。
 * PWA（D148）: manifest とアイコン、Service Worker が画面を受け持つこと、通知のボタン、つながらないときも画面が開くこと。
 * 390px と 320px の両方で、どの画面も横にはみ出さないこと、画面のエラーが出ないことを確かめる。
 *
 * 使い方: npm run build してから npm run test:e2e
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { kamoKey } from '../../src/server/kamo.ts';
import { careerV2, newCareer, raceOptions, type Career } from '../../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { toB64url } from '../../src/server/kamopush.ts';

const PORT = Number(process.env.E2E_PORT ?? 8798);
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'e2e-token';
// 試験の「今」を 2026-11-13（金）10:00 にそろえる（今夜の予想レースの締切 21時より前）
const offset = Date.parse('2026-11-13T10:00:00+09:00') - Date.now();

// 毎晩の通知（D148）の鍵（試験のたびに作る。外には送らない）
const vapidPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const VAPID_PUBLIC_KEY = toB64url(new Uint8Array(await crypto.subtle.exportKey('raw', vapidPair.publicKey)));
const VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey('jwk', vapidPair.privateKey)).d ?? '';

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: {
    ...process.env,
    PORT: String(PORT),
    DB_PATH: ':memory:',
    ADMIN_TOKEN: TOKEN,
    HASH_SALT: 'e2e',
    ALLOW_CLOCK: '1',
    PUBLIC_ORIGIN: BASE,
    CLOCK_OFFSET_MS: String(offset),
    RATE_LIMIT_PER_MIN: '1000',
    GOOGLE_CLIENT_ID: 'e2e-client',
    GOOGLE_CLIENT_SECRET: 'e2e-secret',
    LINE_CHANNEL_ID: '',
    LINE_CHANNEL_SECRET: '',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: 'mailto:e2e@example.com',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);

/** サーバーの時計を進める（進めたあとの時刻を返す）。 */
async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}
/** 日本時間の日付。 */
const jstDay = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
/** 次の日の10時へ（毎日の卵。D147）。 */
async function toNextMorning(): Promise<void> {
  const now = await addClock(0);
  const d = new Date(`${jstDay(now)}T00:00:00Z`);
  await addClock(Date.parse(`${new Date(d.getTime() + 86400e3).toISOString().slice(0, 10)}T10:00:00+09:00`) - now);
}
/** 今日のその時刻（日本時間の "HH:MM"）へ。過ぎていれば動かさない。 */
async function toTime(hm: string): Promise<void> {
  const now = await addClock(0);
  await addClock(Date.parse(`${jstDay(now)}T${hm}:00+09:00`) - now);
}
/** 今日の21時5分へ（21時の KAMO CUP の発走のあと）。 */
async function toTonight(): Promise<void> {
  await toTime('21:05');
}

/** 画面が横にはみ出していないか（スマホで左右に揺れないか）。 */
async function noOverflow(page: Page, where: string): Promise<void> {
  const w = await page.evaluate<[number, number]>('[document.documentElement.scrollWidth, window.innerWidth]');
  assert.ok(w[0] <= w[1], `${where}: 横にはみ出しています（${w[0]} > ${w[1]}）`);
}

/** 出走前の手順（レースを選ぶ → 調教 → エサ → 作戦）をして、出走する。 */
async function runOneRace(page: Page, k: number, width: number): Promise<void> {
  await page.waitForSelector('[data-start]');
  await noOverflow(page, `出走前 ${k + 1}（${width}px）`);
  // はじめての人の1戦目（D183）: 選ぶ欄はしまってあり、おすすめで決まっている。出走を押すだけ
  if (await page.$('[data-easy]')) {
    assert.equal(await page.locator('[data-t]:visible').count(), 0, 'はじめての1戦目なのに調教の欄が出ている');
    assert.equal(await page.locator('.pd-tag:visible, details.paddock:visible').count(), 0, 'はじめての1戦目なのに気配の札かパドックが出ている（D187）');
    await page.waitForSelector('[data-start]:not([disabled])', { timeout: 15000 });
  } else if (k === 2 && (await page.$('[data-auto]'))) {
    // 3戦目は「おすすめで決める」の1回で出走できるか（D137）
    await page.click('[data-auto]');
    await page.waitForSelector('[data-start]:not([disabled])', { timeout: 15000 });
    assert.equal(await page.locator('[data-t][aria-pressed="true"]').count(), 1, 'おすすめで調教が選ばれていない');
    assert.equal(await page.locator('[data-f][aria-pressed="true"]').count(), 1, 'おすすめでエサが選ばれていない');
  } else {
    if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
    // 2戦目は調教「ふれあう」で信頼を上げる（D196）。読みメモの信頼は 0 → 次の出走前に 1
    const bond = k === 1;
    if (bond) assert.ok(await page.$('.memo-trust[data-trust="0"]'), '2戦目の読みメモに信頼 0 の行がない');
    if (k === 3) assert.ok(await page.$('.memo-trust[data-trust="1"]'), 'ふれあったのに、信頼が 1 にならない');
    await page.click(`[data-t="${bond ? 'fureai' : ['run', 'swim', 'fly', 'rest'][k % 4]}"]`);
    await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
    if (bond) assert.match((await page.textContent('[data-feel-train]')) ?? '', /信頼が上がった/, 'ふれあったあとに、信頼が上がったと出ない');
    await page.click(`[data-f="${['pan', 'sakana', 'aona'][k % 3]}"]`);
    await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
    if (await page.$('[data-tac="sashi"]')) await page.click('[data-tac="sashi"]');
  }
  if (await page.$('[data-b="1"]')) await page.click('[data-b="1"]');
  await page.click('[data-start]');
  // レースの画面（結果へのボタン）を待つ。調教の画面にも canvas があるので canvas では待たない。出ないときは、画面に出たエラーの文を見せる
  await page.waitForSelector('[data-skip]', { timeout: 15000 }).catch(async () => {
    throw new Error(`レースが始まらない: ${(await page.textContent('[data-go-err]').catch(() => null)) ?? '（エラーの文なし）'}`);
  });
  await noOverflow(page, `レース（${width}px）`);
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await noOverflow(page, `結果（${width}px）`);
}

/** 画面のつくりのアクセシビリティ（D190。Modern Web Guidance の accessibility）: main がひとつ、いちばん上の見出しがあり、キーボードで選んだところに見える枠が出る。 */
async function a11yBasics(page: Page, where: string): Promise<void> {
  assert.equal(await page.locator('main').count(), 1, `${where}: main がない`);
  assert.ok((await page.locator('h1, [role="heading"][aria-level="1"]').count()) >= 1, `${where}: いちばん上の見出しがない`);
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => (document.activeElement ? getComputedStyle(document.activeElement).outlineStyle : 'none'));
  assert.equal(outline, 'solid', `${where}: キーボードで選んだところに枠が出ない`);
}

/** 画面の幅 width で、本物の画面をはじめから終わりまで遊ぶ。 */
async function play(width: number): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('response', async (r) => {
    if (r.url().includes('/api/kamo/run') && r.request().method() === 'POST' && !r.ok())
      process.stdout.write(`  記録の返事: ${r.status()} ${await r.text().catch(() => '')}
`);
  });

  // 卵を割る（次の日の朝。毎日の卵）
  await toNextMorning();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await noOverflow(page, `卵（${width}px）`);
  await a11yBasics(page, `卵（${width}px）`);
  // BGM と効果音は、べつべつのボタンで入れたり切ったりする。はじめは両方切ってあり、押すと入り、開き直しても覚えている（D195）
  if ((await page.getAttribute('[data-bgm]', 'aria-pressed')) !== 'false' || (await page.getAttribute('[data-se]', 'aria-pressed')) !== 'false')
    throw new Error('音のボタンが、はじめから入っている');
  await page.click('[data-se]');
  if ((await page.getAttribute('[data-se]', 'aria-pressed')) !== 'true') throw new Error('効果音のボタンを押しても入らない');
  if ((await page.getAttribute('[data-bgm]', 'aria-pressed')) !== 'false') throw new Error('効果音を押したら BGM まで入った');
  await page.reload();
  await page.waitForSelector('[data-egg]');
  if ((await page.getAttribute('[data-se]', 'aria-pressed')) !== 'true') throw new Error('効果音を入れたことを、開き直すと忘れる');
  await page.click('[data-se]');
  for (let i = 0; i < 10 && !(await page.$('.intro')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('[data-name]');
  await noOverflow(page, `名前（${width}px）`);
  // 名前の NG（数字や記号）ははねる（英字だけの名前は D097 から使える）
  await page.fill('[data-name]', 'abc123');
  await page.click('[data-go]');
  await page.waitForSelector('[data-err]:not(:empty)', { timeout: 5000 }).catch(() => assert.fail('数字の入った名前がはねられない'));
  // はねた名前は、入れる欄に「まちがい」の印と、エラーの文へのつながり（D190。Modern Web Guidance の forms）
  assert.equal(await page.getAttribute('[data-name]', 'aria-invalid'), 'true', 'はねた名前の欄に aria-invalid がない');
  assert.ok(await page.getAttribute('[data-name]', 'aria-describedby'), '名前の欄がエラーの文とつながっていない');
  // 名前を入れて Enter（スマホのキーボードの「進む」）でも、1戦目へ進める
  await page.fill('[data-name]', 'テスト丸');
  await page.press('[data-name]', 'Enter');

  // 1戦目。走ったら今日のカモの画面
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  await page.waitForSelector('.season-box');
  await noOverflow(page, `今日のカモ（${width}px）`);
  // 開き直しても、サーバーに残った手順から続き（1戦走ったところ）
  await page.reload();
  await page.waitForSelector('.season-box');
  assert.equal((await page.$$('.season-box .strip .cell')).length, 1, '開き直したら続きから遊べない');
  say(`${width}px: 1戦目のあと、開き直して続きから`);

  // その日のうちに続けて走る（最大10戦。D147）。G1 に上がったら、今夜21時の KAMO CUP
  let races = 1;
  let cups = 0;
  let waits = 0;
  for (let k = 0; k < 80; k++) {
    await page.waitForTimeout(150);
    if (await page.$('[data-qs]')) break;
    if (await page.$('[data-quiz]')) {
      await page.click('[data-quiz]');
      continue;
    }
    if (await page.$('[data-go]')) {
      await page.click('[data-go]');
      continue;
    }
    if (await page.$('[data-next]')) {
      await page.click('[data-next]');
      continue;
    }
    if (!(await page.$('.season-box'))) continue;
    // 今夜の KAMO CUP の欄を読み込んでいるあいだは待つ
    if (await page.$('[data-cup] .boot')) continue;
    // 21時の G1 の結果（いつもの1戦と同じ流れで見る）
    if (await page.$('[data-cup-watch]')) {
      await page.click('[data-cup-watch]');
      await page.waitForSelector('canvas');
      await noOverflow(page, `KAMO CUP のレース（${width}px）`);
      await page.click('[data-skip]');
      await page.waitForSelector('[data-next]');
      await noOverflow(page, `KAMO CUP の結果（${width}px）`);
      await page.click('[data-next]');
      cups++;
      continue;
    }
    // 今夜の KAMO CUP（20時30分の前）: 調教・エサ・作戦を決めて、時計を21時5分へ
    if (await page.$('[data-cup-go]')) {
      await noOverflow(page, `今夜の KAMO CUP（${width}px）`);
      await page.click('[data-ct="run"]');
      await page.click('[data-cf="pan"]');
      await page.click('[data-cc="senko"]');
      await page.click('[data-cup-go]');
      await page.waitForSelector('text=決めました');
      await toTonight();
      await page.reload();
      await page.waitForSelector('.season-box');
      continue;
    }
    if (await page.$('[data-run]')) {
      await page.click('[data-run]');
      await runOneRace(page, races++, width);
      await page.click('[data-next]');
      continue;
    }
    // 今夜のレースを待っている: 21時5分へ進めて開き直す（日はまたがない）
    assert.ok(waits < 2, '走れる1戦がないのに、今日のカモが終わらない');
    await toTonight();
    waits++;
    await page.reload();
    await page.waitForSelector('.season-box');
  }
  assert.ok(races <= 10, `1日に${races}戦も走れてしまう`);
  say(`${width}px: その日のうちに ${races} 戦＋21時の G1 ${cups} 回`);
  await page.waitForSelector('[data-qs]');
  await noOverflow(page, `読み当て（${width}px）`);
  await page.click('[data-qs="swim"]');
  await page.click('[data-qw="ame"]');
  await page.click('[data-qt]');
  await page.click('[data-answer]');
  await page.waitForSelector('.card-png', { timeout: 60000 });
  await noOverflow(page, `引退カード（${width}px）`);
  const saved = (await page.textContent('[data-saved]')) ?? '';
  const no = /No\.(\d+)/.exec(saved)?.[1];
  assert.ok(no, `サーバーに記録されていない: ${saved}`);
  say(`${width}px: 引退してサーバーに記録（No.${no}）`);
  // 記録を守る知らせ（D121）: 初めての引退で1回だけ出て、「あとで」で消える
  assert.equal(await page.locator('[data-guard] a.btn').getAttribute('href'), '/auth/google/start', '記録を守る知らせが出ない');
  // 見本の画像は、置き場所（E2E_SHOTS）を渡したときだけ（リポジトリの中に書かない）
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/guard-${width}.png`, fullPage: true }).catch(() => undefined);
  await page.click('[data-guard-later]');
  assert.equal(await page.locator('[data-guard]').count(), 0, '「あとで」で知らせが消えない');

  // シェアの着地ページ（OGP と、サーバーで描いた絵）
  const html = await (await fetch(`${BASE}/k/${no}`)).text();
  assert.match(html, new RegExp(`og:image" content="${BASE}/og/k/${no}\\.png`));
  const png = await fetch(`${BASE}/og/k/${no}.png`);
  assert.equal(png.headers.get('content-type'), 'image/png');
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await p2.goto(`${BASE}/k/${no}`);
  await p2.waitForSelector('[data-play]');
  await noOverflow(p2, `着地ページ（${width}px）`);
  await p2.click('[data-play]');
  await p2.waitForSelector('.season-box, [data-egg]');
  await p2.close();
  say(`${width}px: シェアの着地ページから遊び始められる`);
  // はじめての人がリンクから来ると、1戦走れば両方に pt の案内が出る（D152）
  const vctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const p3 = await vctx.newPage();
  p3.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await p3.goto(`${BASE}/k/${no}`);
  await p3.waitForSelector('.invite-line');
  await noOverflow(p3, `着地ページ・はじめての人（${width}px）`);
  if (process.env.E2E_SHOTS) await p3.screenshot({ path: `${process.env.E2E_SHOTS}/invite-${width}.png`, fullPage: true }).catch(() => undefined);
  await vctx.close();
  say(`${width}px: はじめての人には、リンクから来たお礼の案内が出る`);

  // 引退したあとに開き直すと、今日の卵ではなく、引退したカモ（引退カードへのリンク）とおかわり
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.season-box');
  assert.ok(await page.$(`a.go[href="/k/${no}"]`), '終わったシーズンから引退カードへ行けない');
  assert.ok(!(await page.$('[data-run]')), '今日の卵をもう一度遊べてしまう');
  await page.click('[data-again]');
  await page.waitForSelector('[data-egg]');
  assert.match((await page.textContent('.res-head')) ?? '', /おかわり/, 'おかわりの卵にならない');
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
  say(`${width}px: 引退のあとは、引退カードへのリンクとおかわりの卵`);

  // 今夜の予想レースに予想（受け付けは出走表が決まる20時30分から。D147）
  await toTime('20:35');
  await page.reload();
  await page.waitForSelector('.season-box');
  await page.click('[data-final]');
  await page.waitForSelector('[data-b]');
  await noOverflow(page, `今夜の予想レース（${width}px）`);
  if (!(await page.$('[data-see]'))) {
    await page.click('[data-b="3"]');
    await page.waitForSelector('text=3番を予想中');
  }
  say(`${width}px: 今夜の予想レースに予想`);

  // 読みもののページ
  await page.click('[data-page="terms"]');
  await page.waitForSelector('.sheet');
  await noOverflow(page, `利用規約（${width}px）`);
  await page.click('[data-close]');
  // 重ねるシートは <dialog>（D190）: Esc と、外を押すことでも閉じる
  await page.click('[data-page="terms"]');
  await page.waitForSelector('dialog.sheet[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.sheet', { state: 'detached', timeout: 3000 });
  await page.click('[data-page="terms"]');
  await page.waitForSelector('dialog.sheet[open]');
  await page.mouse.click(4, 4);
  await page.waitForSelector('dialog.sheet', { state: 'detached', timeout: 3000 });

  // 次の日: 卵の画面で、育てたカモを親に選べる（血統。D128）
  await toNextMorning();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.parents-box .chip.par');
  assert.equal(await page.locator('.parents-box .chip.par[aria-pressed="true"]').count(), 1, '前回のカモが親になっていない');
  await noOverflow(page, `親を選ぶ（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/parents-${width}.png`, fullPage: true });
  for (let i = 0; i < 10 && !(await page.$('.intro')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('[data-name]');
  await page.fill('[data-name]', 'コガモ');
  await page.click('[data-go]');
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  await page.waitForSelector('.season-box');
  assert.match((await page.textContent('.season-duck .lineage')) ?? '', /2代目/, '今日のカモの画面に血統が出ない');
  say(`${width}px: 次の日、前の日のカモを親にして2代目`);

  assert.deepEqual(errors, [], '画面のエラー');
  await browser.close();
}

/** 今週の画面から、対戦のメニューを開く（D118。対戦のボタンはメニューにまとめた）。 */
async function openVs(page: Page): Promise<void> {
  await page.waitForSelector('[data-versus], [data-live]');
  if (await page.$('[data-versus]')) await page.click('[data-versus]');
  await page.waitForSelector('[data-live]');
}

/** 卵を割って名前をつけ、今日の1戦を走って、今週の画面まで（対戦の試験の下ごしらえ）。 */
async function hatchAndRun(page: Page, name: string): Promise<void> {
  await page.waitForSelector('[data-egg]');
  for (let i = 0; i < 10 && !(await page.$('[data-name]')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.fill('[data-name]', name);
  await page.click('[data-go]');
}

/** 人と人の対戦（D107）: 挑戦状を作って別の人が受ける、2人でいっせいレース。 */
async function versus(width: number): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  const errors: string[] = [];
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    return page;
  };
  const a = await open();
  const b = await open();
  // A: 卵を割って今日の1戦を走り、挑戦状を作る
  await a.goto(`${BASE}/duck.html`);
  await hatchAndRun(a, 'カモエー');
  await runOneRace(a, 0, width);
  await a.click('[data-next]');
  if (await a.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await a.click('[data-go]');
  await openVs(a);
  await a.click('[data-duel-new]');
  await a.waitForSelector('[data-vt]');
  await noOverflow(a, `挑戦状を作る（${width}px）`);
  await a.click('[data-vt="swim"]');
  await a.click('[data-vc="sashi"]');
  await a.click('[data-go]');
  await a.waitForSelector('.duel-link');
  await noOverflow(a, `挑戦状を送る（${width}px）`);
  const link = ((await a.textContent('.duel-link')) ?? '').trim();
  assert.match(link, /\/c\/[0-9A-Z]{6}$/, `挑戦状のリンクが出ない: ${link}`);
  say(`${width}px: 挑戦状を作った（${link.replace(BASE, '')}）`);
  // B: リンクから来て、卵を割って受けて立つ
  await b.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await b.waitForSelector('[data-hatch]');
  await noOverflow(b, `挑戦状の着地（${width}px）`);
  await b.click('[data-hatch]');
  await hatchAndRun(b, 'カモビー');
  await b.waitForSelector('[data-vt]');
  await b.click('[data-vf="sakana"]');
  await b.click('[data-go]');
  await b.waitForSelector('canvas');
  await b.click('[data-skip]');
  await b.waitForSelector('.res-head');
  assert.match((await b.textContent('.res-head')) ?? '', /挑戦状に(勝った|負けた)/, '挑戦状の結果が出ない');
  await noOverflow(b, `挑戦状の結果（${width}px）`);
  // そのまま今日の1戦へ
  await b.click('[data-back]');
  await runOneRace(b, 0, width);
  await b.click('[data-next]');
  if (await b.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await b.click('[data-go]');
  await b.waitForSelector('[data-versus]');
  say(`${width}px: リンクから卵を割って挑戦状を受け、そのまま今日の1戦へ`);
  // A の画面に、挑戦状の結果
  await a.click('[data-back]');
  await a.waitForSelector('.duel-row');
  // 2人でいっせいレース（人を待つ30秒は、サーバーの時計を進めて飛ばす）
  await openVs(a);
  await a.click('[data-live]');
  await a.waitForSelector('[data-ready]');
  await openVs(b);
  await b.click('[data-live]');
  await b.waitForSelector('[data-ready]');
  await a.waitForFunction(() => document.querySelectorAll('.live-members tr').length === 2, undefined, { timeout: 5000 });
  await noOverflow(a, `いっせいレースの部屋（${width}px）`);
  await a.click('[data-vt="run"]');
  await a.click('[data-ready]');
  await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: 31_000 }),
  });
  await b.waitForSelector('text=手順を決める時間', { timeout: 5000 });
  await b.click('[data-ready]');
  for (const p of [a, b]) {
    await p.waitForSelector('canvas', { timeout: 10000 });
    await p.click('[data-skip]');
    await p.waitForSelector('.res-head');
    assert.match((await p.textContent('.res-head')) ?? '', /いっせいレース/, 'いっせいレースの結果が出ない');
  }
  await noOverflow(a, `いっせいレースの結果（${width}px）`);
  say(`${width}px: 2人でいっせいレース`);
  // 招待レース（D111）: A が作り、B が招待リンクから入る。主の A がスタート
  await a.click('[data-back]');
  await openVs(a);
  await a.click('[data-room-new]');
  await a.waitForSelector('.room-code');
  const code = ((await a.textContent('.room-code')) ?? '').trim();
  assert.match(code, /^[0-9A-Z]{6}$/, `部屋の合言葉が出ない: ${code}`);
  await noOverflow(a, `招待レース（${width}px）`);
  await b.click('[data-back]');
  await b.goto(`${BASE}/duck.html?room=${code}`);
  await b.waitForSelector('.room-code');
  await a.waitForSelector('[data-start-room]:not([disabled])', { timeout: 5000 });
  await a.click('[data-psec="40"]');
  await a.click('[data-start-room]');
  for (const p of [a, b]) {
    await p.waitForSelector('text=手順を決める時間', { timeout: 5000 });
    await p.click('[data-ready]');
  }
  for (const p of [a, b]) {
    await p.waitForSelector('canvas', { timeout: 10000 });
    await p.click('[data-skip]');
    await p.waitForSelector('.res-head');
  }
  // 主は同じ部屋の次のレースを作れる
  await a.click('[data-again]');
  await a.waitForSelector('[data-start-room]');
  assert.equal(((await a.textContent('.room-code')) ?? '').trim(), code, '次のレースの合言葉が変わった');
  say(`${width}px: 招待レース（招待リンク・主がスタート・次のレース）`);
  assert.deepEqual(errors, [], '画面のエラー（対戦）');
  await browser.close();
}

/** 記録を守る（Google でログイン。D120）: 図鑑にボタンが出る。ログインから戻ったときの知らせが出て、URL が片づく（Google の画面へは行かない）。 */
async function loginUi(width: number): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/duck.html?account=error`);
  await page.locator('.login-box').waitFor();
  assert.equal(new URL(page.url()).search, '', 'ログインの結果の URL が片づかない');
  assert.match(await page.locator('[data-amsg]').innerText(), /ログインできませんでした/);
  const a = page.locator('.login-box a.btn');
  assert.equal(await a.count(), 1, 'キーのある Google のボタンだけ出る');
  assert.equal(await a.getAttribute('href'), '/auth/google/start');
  await noOverflow(page, `記録を守る ${width}px`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/login-${width}.png`, fullPage: true }).catch(() => undefined);
  // ボタンの行き先は Google のログインの画面（PKCE つき）
  const res = await fetch(`${BASE}/auth/google/start`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location') ?? '', /^https:\/\/accounts\.google\.com\/.*code_challenge_method=S256/);
  say(`記録を守る（${width}px）: ボタンと、戻ったときの知らせ`);
  assert.deepEqual(errors, [], '画面のエラー（記録を守る）');
  await browser.close();
}

/** 読みきった選び方（本当の能力から）。KAMO CUP の試験で、その日のうちに G1 へ上がるカモを探すのに使う。 */
function oraclePick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) =>
    opts[k]!.course.segments.reduce((a, g) => a + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

/**
 * 毎晩21時の KAMO CUP（D125・D147）: その日の昼に G1 へ上がる n 人を用意し、その夜の本戦を、1人目の画面で通す。
 * 今日のカモの画面の今夜の欄（20時30分の前に調教・エサ・作戦を決める）→ 20時35分に出走表 → 予想 → 21時5分 → 結果を見る。
 */
async function cupFlow(width: number, n: number): Promise<void> {
  await toNextMorning();
  const week = jstDay(await addClock(0));
  // その日のうちに G1 に上がるプレイヤー（cookie の番号を決める）
  const ps: { pid: string; turns: TurnChoice[] }[] = [];
  for (let i = 1; ps.length < n && i < 9000; i++) {
    const pid = (0xc0000 + i + width * 10000).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let c: Career = { ...newCareer(week, key), name: 'カップ丸' };
    const turns: TurnChoice[] = [];
    while (c.stage !== 'kessho' && c.stage !== 'retired' && turns.length < 10) {
      const t = oraclePick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho') ps.push({ pid, turns });
  }
  assert.equal(ps.length, n, 'KAMO CUP の試験のカモが見つからない');
  const api = (pid: string, path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  for (const p of ps) {
    await api(p.pid, '/api/kamo/season');
    for (const t of p.turns) {
      assert.equal((await api(p.pid, '/api/kamo/season/slot', { kind: 'free' })).status, 200);
      assert.equal((await api(p.pid, '/api/kamo/season/turn', { week, name: 'カップ丸', turn: t })).status, 200);
    }
  }
  // 昼（20時30分の前）: 1人目の画面で、今夜の調教・エサ・作戦を決める
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: ps[0]!.pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-cup-go]');
  await noOverflow(page, `今夜の KAMO CUP（${width}px）`);
  assert.match((await page.textContent('.cup-box')) ?? '', /20:30/, '出走表が決まる時刻が出ない');
  // 版2（D204）: G1 で夜を待つあいだも、G2・G3 は走れる（次の1戦のボタンがある）。G1 の札だけが待ちになる
  if (careerV2({ date: week, eggNo: 0 })) {
    assert.equal(await page.locator('[data-run]').count(), 1, 'G1 で夜を待つあいだに、G2・G3 を走るボタンがない');
    assert.equal(await page.locator('[data-retire]').count(), 1, '版2なのに「引退させる」がない');
  } else assert.equal(await page.locator('[data-run]').count(), 0, 'G1 で夜を待つのに、次の1戦のボタンが出ている');
  await page.click('[data-ct="swim"]');
  await page.click('[data-cf="sakana"]');
  await page.click('[data-cc="sashi"]');
  await page.click('[data-cup-go]');
  await page.waitForSelector('text=決めました');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup-${width}.png`, fullPage: true });
  // 20時35分: 出走表が決まる
  await toTime('20:35');
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.cup-box .cup-field');
  assert.match((await page.textContent('.cup-box h2')) ?? '', /KAMO CUP 本戦/, '本戦と出ない');
  assert.equal(await page.locator('.cup-field tr').count(), 10, `出走表が10羽立てでない（人のカモ ${n}羽）`);
  await noOverflow(page, `今夜の KAMO CUP の出走表（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup-field-${width}.png`, fullPage: true });
  // 今夜の予想レース（メインレース = 本戦。出走表はサーバーから）
  await page.click('[data-final]');
  await page.waitForSelector('[data-b]');
  await noOverflow(page, `KAMO CUP 本戦の予想（${width}px）`);
  assert.equal(await page.locator('[data-b]').count(), 10, '本戦の予想が10羽でない');
  assert.match((await page.textContent('.res-head')) ?? '', /メインレース/);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup-final-${width}.png`, fullPage: true });
  await page.click('[data-b="2"]');
  await page.waitForSelector('text=2番を予想中');
  // 21時5分: 結果を見る
  await toTonight();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-cup-watch]');
  await page.click('[data-cup-watch]');
  await page.waitForSelector('canvas');
  await noOverflow(page, `KAMO CUP のレース（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup-race-${width}.png` });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await noOverflow(page, `KAMO CUP の結果（${width}px）`);
  assert.match((await page.textContent('.res-head')) ?? '', /KAMO CUP 本戦/);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup-result-${width}.png`, fullPage: true });
  await page.click('[data-next]');
  await page.waitForSelector('.season-box, [data-qs]');
  say(`${width}px: 毎晩21時の KAMO CUP（人のカモ ${n}羽の10羽立ての本戦。昼に決める → 20時30分に出走表 → 21時 → 結果）`);
  assert.deepEqual(errors, [], '画面のエラー（KAMO CUP）');
  await browser.close();
}

/** 毎晩21時15分のファイナルレース（D130）: 未勝利のカモで申し込む → 締切で出走表 → 21時15分のあと結果を見る。 */
async function lastFlow(width: number): Promise<void> {
  await toNextMorning();
  const week = jstDay(await addClock(0));
  const first: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
  // 1戦目に負けて未勝利のままのプレイヤー（cookie の番号を決める）
  let pid = '';
  for (let i = 1; !pid && i < 400; i++) {
    const p = (0xf1000 + i + width * 10000).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', p);
    if (playTurn({ ...newCareer(week, key), name: 'ビリ丸' }, key, first).career.stage === 'maiden') pid = p;
  }
  assert.ok(pid, 'ファイナルレースの試験のカモが見つからない');
  const api = (path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await api('/api/kamo/season');
  assert.equal((await api('/api/kamo/season/slot', { kind: 'free' })).status, 200);
  assert.equal((await api('/api/kamo/season/turn', { week, name: 'ビリ丸', turn: first })).status, 200);
  // 同じ日の昼: 誘いの欄から申し込む
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-last-open]');
  await noOverflow(page, `ファイナルレースの誘い（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/last-invite-${width}.png`, fullPage: true });
  await page.click('[data-last-open]');
  await page.click('[data-lt="run"]');
  await page.click('[data-lf="aona"]');
  await page.click('[data-last-go]');
  await page.waitForSelector('[data-last-cancel]');
  assert.equal(await page.locator('[data-run]').count(), 0, '申し込んだのに、次の1戦のボタンが出ている');
  await noOverflow(page, `ファイナルレースに申し込んだ（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/last-entered-${width}.png`, fullPage: true });
  // 20時35分: 締切（20時30分）のあと、出走表（6羽）
  await toTime('20:35');
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.last-box .cup-field');
  assert.equal(await page.locator('.last-box .cup-field tr').count(), 6, 'ファイナルレースの出走表が6羽でない');
  await noOverflow(page, `ファイナルレースの出走表（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/last-field-${width}.png`, fullPage: true });
  // 今夜の予想レース → ファイナルレースの切りかえで予想する（D131）
  await page.click('[data-final]');
  await page.waitForSelector('[data-tab="last"]');
  await page.click('[data-tab="last"]');
  await page.waitForSelector('.bet-list [data-b]');
  assert.equal(await page.locator('.bet-list [data-b]').count(), 6, 'ファイナルレースの予想が6羽でない');
  await page.click('[data-b="2"]');
  await page.waitForSelector('text=2番を予想中');
  await noOverflow(page, `ファイナルレースの予想（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/last-bet-${width}.png`, fullPage: true });
  await page.click('[data-tab="main"]');
  await page.waitForSelector('.res-head');
  // 21時20分: 結果を見る
  await toTime('21:20');
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-cup-watch]');
  assert.match((await page.textContent('[data-cup-watch]')) ?? '', /ファイナルレース/);
  await page.click('[data-cup-watch]');
  await page.waitForSelector('canvas');
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await noOverflow(page, `ファイナルレースの結果（${width}px）`);
  assert.match((await page.textContent('.res-head')) ?? '', /ファイナルレース/);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/last-result-${width}.png`, fullPage: true });
  await page.click('[data-next]');
  await page.waitForSelector('.season-box');
  assert.equal(await page.locator('.season-box .strip .cell').count(), 2, '戦績にファイナルレースが入っていない');
  assert.match((await page.locator('.season-box .strip .cell').last().getAttribute('title')) ?? '', /ファイナルレース/, '戦績の2戦目がファイナルレースでない');
  say(`${width}px: 毎晩21時15分のファイナルレース（申し込む → 締切 → 結果）`);
  // 一緒に見る部屋（D143）: 予想の画面から部屋を作る → 別の人がリンクで入る → 配信者のスタートで、見る人にもレースが始まる
  await page.click('[data-final]');
  await page.waitForSelector('[data-tab="last"]');
  await page.click('[data-tab="last"]');
  await page.waitForSelector('[data-watch-new]');
  await page.click('[data-watch-new]');
  await page.waitForSelector('.share-url');
  await noOverflow(page, `一緒に見る部屋（${width}px）`);
  const link = ((await page.textContent('.share-url')) ?? '').trim();
  assert.match(link, /\?watch=[A-Z0-9]{6}$/, '部屋のリンクがない');
  const viewerCtx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const viewer = await viewerCtx.newPage();
  viewer.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await viewer.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await viewer.waitForSelector('text=スタートを待っています');
  assert.equal(await viewer.locator('canvas').count(), 0, 'スタートの前に、見る人にレースが出ている');
  if (process.env.E2E_SHOTS) {
    await page.screenshot({ path: `${process.env.E2E_SHOTS}/watch-host-${width}.png`, fullPage: true });
    await viewer.screenshot({ path: `${process.env.E2E_SHOTS}/watch-viewer-${width}.png`, fullPage: true });
  }
  await page.click('[data-watch-start]');
  await viewer.waitForSelector('canvas', { timeout: 15000 });
  say(`${width}px: 一緒に見る部屋（作る → リンクで入る → スタートで、見る人にもレース）`);
  assert.deepEqual(errors, [], '画面のエラー（ファイナルレース・一緒に見る部屋）');
  await browser.close();
}

/**
 * おかわりの組（D145）: G1 に上がったおかわりのカモ（続きを端末に置いておく）で、出走前の上の欄から今夜の G1 に申し込む →
 * 待つ画面 → 21時5分に開き直すと、続きから結果を見る。
 */
async function extraFlow(width: number): Promise<void> {
  await toNextMorning();
  // おかわりの卵（1個目）が、5戦以内に G1 に上がるプレイヤー
  let found: { pid: string; key: string; turns: TurnChoice[] } | null = null;
  const today = jstDay(await addClock(0));
  for (let i = 1; !found && i < 4000; i++) {
    const pid = (0xab000 + i + width * 10000).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let c: Career = { ...newCareer(today, key, 1), name: 'レンシュウ' };
    const turns: TurnChoice[] = [];
    while (c.stage !== 'kessho' && c.stage !== 'retired' && turns.length < 5) {
      const t = oraclePick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho') found = { pid, key, turns };
  }
  assert.ok(found, 'おかわりの組の試験のカモが見つからない');
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: found.pid, url: BASE }]);
  const progress = JSON.stringify({ date: today, eggNo: 1, key: found.key, name: 'レンシュウ', turns: found.turns, rivals: {}, items: [] });
  await ctx.addInitScript((p) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kamo_progress', p);
      sessionStorage.setItem('seeded', '1');
    }
  }, progress);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-extra-open]');
  await noOverflow(page, `おかわりの組の誘い（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/extra-offer-${width}.png`, fullPage: true });
  await page.click('[data-extra-open]');
  await page.click('[data-xt="swim"]');
  await page.click('[data-xf="sakana"]');
  await page.click('[data-xc="sashi"]');
  await page.click('[data-x-go]');
  await page.waitForSelector('[data-x-cancel]');
  await noOverflow(page, `おかわりの組に申し込んだ（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/extra-wait-${width}.png`, fullPage: true });
  // 21時5分: 開き直すと、続きから結果を見る
  await toTonight();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-x-watch]');
  await page.click('[data-x-watch]');
  await page.waitForSelector('canvas');
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  assert.match((await page.textContent('.res-head')) ?? '', /おかわりの組/);
  await noOverflow(page, `おかわりの組の結果（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/extra-result-${width}.png`, fullPage: true });
  say(`${width}px: おかわりの組（G1 のおかわりのカモが、今夜21時の G1 に申し込む → 待つ → 結果）`);
  assert.deepEqual(errors, [], '画面のエラー（おかわりの組）');
  await browser.close();
}

/** PWA（D148）: manifest・アイコン・Service Worker・通知のボタン・つながらないときに開く画面。 */
async function pwaFlow(width: number): Promise<void> {
  const mf = await fetch(`${BASE}/manifest.webmanifest`);
  assert.equal(mf.headers.get('content-type'), 'application/manifest+json', 'manifest の種類が違う');
  const m = (await mf.json()) as { display: string; start_url: string; icons: { src: string; sizes: string; purpose: string }[] };
  assert.equal(m.display, 'standalone');
  assert.ok(
    m.icons.some((i) => i.purpose === 'maskable'),
    'maskable のアイコンがない',
  );
  for (const i of m.icons) assert.equal((await fetch(`${BASE}${i.src}`)).headers.get('content-type'), 'image/png', `アイコンがない: ${i.src}`);
  assert.equal((await fetch(`${BASE}/kamo-apple-touch-icon.png`)).status, 200);
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  assert.equal(await page.locator('link[rel="manifest"]').count(), 1, 'manifest のリンクがない');
  // Service Worker が入り、開き直すと画面を受け持つ
  await page.evaluate('navigator.serviceWorker.ready.then(() => true)');
  await page.reload();
  await page.waitForSelector('[data-egg]');
  assert.equal(await page.evaluate('!!navigator.serviceWorker.controller'), true, 'Service Worker が画面を受け持っていない');
  // 壊れにくさ（R9）: つながりが切れたら帯で知らせ、戻ったら消す。はじめて入ったときは「新しい版」と言わない
  await ctx.setOffline(true);
  await page.waitForSelector('.net-bar.offline', { timeout: 3000 });
  await ctx.setOffline(false);
  await page.waitForSelector('.net-bar.offline', { state: 'detached', timeout: 3000 });
  assert.equal(await page.locator('.net-bar.update').count(), 0, 'はじめて入っただけなのに「新しい版」の帯が出た');
  // 卵を割って1戦: 今夜の番組に、通知のボタン
  await hatchAndRun(page, 'ツウチ');
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  await page.waitForSelector('.season-box');
  await page.waitForSelector('[data-push-on]', { timeout: 10000 });
  await noOverflow(page, `通知のボタン（${width}px）`);
  if (process.env.E2E_SHOTS) {
    await page.locator('.tonight').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.E2E_SHOTS}/pwa-push-${width}.png` });
  }
  // つながらなくても、しまっておいた画面が開く（端末だけで遊べる）
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-egg], .intro, [data-t], .season-box, .res-head', { timeout: 15000 });
  await noOverflow(page, `つながらないとき（${width}px）`);
  await ctx.setOffline(false);
  say(`${width}px: PWA（manifest・アイコン・Service Worker・通知のボタン・つながらなくても開く）`);
  assert.deepEqual(errors, [], '画面のエラー（PWA）');
  await browser.close();
}

let failed = false;
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const pwaOnly = process.env.E2E_ONLY === 'pwa';
  await pwaFlow(390);
  await pwaFlow(320);
  if (!pwaOnly && process.env.E2E_ONLY !== 'cup' && process.env.E2E_ONLY !== 'last') {
    await play(390);
    await play(320);
    await versus(390);
    await versus(320);
    await loginUi(390);
    await loginUi(320);
  }
  if (!pwaOnly && process.env.E2E_ONLY !== 'last') {
    await cupFlow(390, 10);
    await cupFlow(320, 6);
  }
  if (!pwaOnly && process.env.E2E_ONLY !== 'last') {
    // どこでやめているかの人数（D099）: 2人が卵を割り、2戦目に出て、引退し、着地ページから遊んだ
    {
      const rep = (await (await fetch(`${BASE}/api/admin/kamo/counts?days=30`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as {
        counts: Record<string, number>;
      }[];
      // 時計を何日も進めるので、日ごとの人数を足し合わせる
      const n: Record<string, number> = {};
      for (const d of rep) for (const [k, v] of Object.entries(d.counts)) n[k] = (n[k] ?? 0) + v;
      for (const k of ['open', 'hatch', 'race1', 'race2', 'retire', 'land', 'land_play']) assert.ok((n[k] ?? 0) >= 1, `人数が数えられていない: ${k}`);
      say(`人数: ${JSON.stringify(n)}`);
    }
    // 締切のあと: 全員で同じ結果のレースを見る
    const f = (await (await fetch(`${BASE}/api/kamo/final`)).json()) as { closeAt: string };
    await addClock(Date.parse(f.closeAt) + 60_000 - (await addClock(0)));
    const after = (await (await fetch(`${BASE}/api/kamo/final`)).json()) as { closed: boolean; seed: number | null; winnerLane: number | null };
    assert.equal(after.closed, true);
    assert.ok(after.seed !== null && after.winnerLane !== null, '締切のあとに種と結果が出ない');
    say('締切のあと、今夜の予想レースの結果が出る');
  }
  // ファイナルレース（D130）とおかわりの組は時計を日ごとに進めるので、日ごとの人数を数えたあとに
  if (!pwaOnly) {
    await lastFlow(390);
    await lastFlow(320);
    await extraFlow(390);
    await extraFlow(320);
  }
  say('完了');
} catch (e) {
  failed = true;
  process.stderr.write(`${(e as Error).stack}\n`);
} finally {
  server.kill();
  process.exit(failed ? 1 : 0);
}
