/**
 * KAMO CUP の画面の通しテスト（Playwright + Windows の Edge）。R11。
 * 今日の卵を割る → 名前 → 1戦目 → 今日のカモの画面（開き直して続き）→ その日のうちに続けて走る（D147）
 * → 読み当て → 引退カード（サーバーに記録）→ シェアの着地ページ → 遊び始める
 * → 今夜の予想レースに予想 → 締切のあとに結果のレース → 次の日の卵で血統、を本物の画面で通す。
 * G1 に上がったら、毎晩21時の KAMO CUP（調教・エサ・作戦を決める → 時計を21時5分へ → 結果を見る）も通す（D125）。
 * 版2の日は KAMO CUP（SG）（D215）: G1 を勝ったカモが申し込む → 10羽そろうと15分後に発走／足りなければ21時に、名物のカモで埋めて発走。
 * 着せ替え（D214）: 引退のあと、お店の「着せ替え（かぶりもの）」で、pt が足りればかぶりものを買ってかぶる（足りなければ買うボタンが押せない）。
 * PWA（D148）: manifest とアイコン、Service Worker が画面を受け持つこと、通知のボタン、つながらないときも画面が開き「つながっていません」が出ること（D207）。
 * 390px と 320px の両方で、どの画面も横にはみ出さないこと、画面のエラーが出ないことを確かめる。
 *
 * 使い方: npm run build してから npm run test:e2e
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { kamoKey } from '../../src/server/kamo.ts';
import { encodeBase64urlNoPadding as toB64url } from '@oslojs/encoding';
import { careerV2, countsForRank, hasKamoCupTicket, kamoCupOnly, maidenLimit, newCareer, raceOptions, type Career } from '../../src/core/duckrace.ts';
import { SG_SIZE, SG_START_DELAY_MIN, nightless, sgDay, sgQualified } from '../../src/core/duckcup.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';

const PORT = Number(process.env.E2E_PORT ?? 8798);
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'e2e-token';
// 試験の「今」を 2026-11-13（金）10:00 にそろえる（今夜の予想レースの締切 21時より前）
const offset = Date.parse('2026-11-13T10:00:00+09:00') - Date.now();

// 発走の通知（D261）の試験用の鍵（その場で作る。外の通知サーバーへは送らない）
const vapidPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const VAPID_PUB = toB64url(new Uint8Array(await crypto.subtle.exportKey('raw', vapidPair.publicKey)));
const VAPID_PRIV = (await crypto.subtle.exportKey('jwk', vapidPair.privateKey)).d ?? '';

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
    VAPID_PUBLIC_KEY: VAPID_PUB,
    VAPID_PRIVATE_KEY: VAPID_PRIV,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);
/** アプリの中のブラウザ（X・LINE など）で、はじめに見える縦の高さ（px。上下の帯をのぞいた、スマホのおおよそ）。 */
const IN_APP_HEIGHT = 600;
/** 実績解除の知らせを押して、シートを確かめた回数（D219）。 */
let achSheets = 0;
/** 区切りの広告が出たときの、直前の画面の見出し（D223）。 */
const adBreaks: string[] = [];

/** サーバーの時計を進める（進めたあとの時刻を返す）。 */
async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}
/**
 * ブラウザを開く。広告（AdSense）のサーバーにはつながない（D249。テストのパソコンから広告の script を読みに行くと、ページの読み込みの完了が遅れて、待ちきれずに落ちる）。
 */
const launchBrowser = () =>
  chromium.launch({
    channel: 'msedge',
    // 自動操作の目印（navigator.webdriver）を消す（D303。画面は自動操作のブラウザを数えないが、e2e では人数の数えを確かめる）
    args: [
      '--host-resolver-rules=MAP pagead2.googlesyndication.com 127.0.0.1, MAP *.googlesyndication.com 127.0.0.1',
      '--disable-blink-features=AutomationControlled',
    ],
  });
/** 日本時間の日付。 */
const jstDay = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
/** 次の日の10時へ（毎日の卵。D147）。 */
async function toNextMorning(): Promise<void> {
  const now = await addClock(0);
  const d = new Date(`${jstDay(now)}T00:00:00Z`);
  await addClock(Date.parse(`${new Date(d.getTime() + 86_400e3).toISOString().slice(0, 10)}T10:00:00+09:00`) - now);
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

/** 出走前で「自分で選ぶ」を押して、レース・調教・エサの欄を開く（D314。もう開いていれば何もしない）。 */
async function openManual(page: Page): Promise<void> {
  const b = await page.$('[data-manual]:visible');
  if (!b) return;
  await b.click();
  // レースが選べるときはレースの札が、1つだけのときは調教の札が出る
  await page.waitForSelector('[data-o]:visible, [data-t]:visible');
}

/**
 * 出走前の手順（レースを選ぶ → 調教 → エサ → 作戦）をして、出走する。
 * shot を渡すと、置き場所（E2E_SHOTS）があるときだけ、出走前とレースの画面を残す（見本。リポジトリの中には書かない）。
 */
async function runOneRace(page: Page, k: number, width: number, shot?: string): Promise<void> {
  await page.waitForSelector('[data-start]', { state: 'attached' });
  let auto = false;
  await noOverflow(page, `出走前 ${k + 1}（${width}px）`);
  // はじめての人の1戦目（D183）: 選ぶ欄はしまってあり、おすすめで決まっている。出走を押すだけ
  if (await page.$('[data-easy]')) {
    assert.equal(await page.locator('[data-t]:visible').count(), 0, 'はじめての1戦目なのに調教の欄が出ている');
    assert.equal(await page.locator('details.paddock:visible').count(), 0, 'はじめての1戦目なのに出走表の「見かた」が出ている（D187）');
    await page.waitForSelector('[data-start]:not([disabled])', { timeout: 15_000 });
  } else if (k === 2 && (await page.$('[data-auto]'))) {
    // 3戦目は「おまかせで出走」の1回で、選ぶのも出走もぜんぶ（D208: 2戦目からも1タップで走れる）
    await page.click('[data-auto]');
    auto = true;
  } else {
    // 2戦目からも、はじめは「おまかせで出走」とカモだけ。レース・調教・エサは「自分で選ぶ」で開く（D314。辛口レビューの「字の壁」）
    if (k === 1) {
      assert.equal(await page.locator('[data-t]:visible').count(), 0, '2戦目なのに、はじめから調教の札が出ている');
      assert.equal(await page.locator('[data-o]:visible').count(), 0, '2戦目なのに、はじめからレースの札が並んでいる');
      assert.equal(await page.locator('[data-manual]:visible').count(), 1, '2戦目の出走前に「自分で選ぶ」がない');
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/paddock-simple-${width}.png`, fullPage: true });
      assert.equal(await page.locator('.fx-legend:visible').count(), 0, '2戦目なのに、はじめから「速・伸・気」の説明が出ている');
    }
    await openManual(page);
    if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
    // 2戦目は調教「ふれあう」で信頼を上げる（D196）。読みメモの信頼は 0 → 次の出走前に 1
    const bond = k === 1;
    // どの画面でも、上の pt の帯からお店を開ける（いまの画面のまま。D219）
    if (bond && (await page.$('[data-pt-bar]:visible'))) {
      await page.click('[data-pt-bar]');
      await page.waitForSelector('dialog.sheet [data-hat-shop]');
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/shop-sheet-${width}.png` });
      await page.click('dialog.sheet [data-close]');
      assert.ok(await page.$('[data-start]'), 'お店のシートを閉じたら、出走前の画面でなくなった');
    }
    if (bond) assert.ok(await page.$('[data-t="fureai"] [data-trust="0"]'), '2戦目の「ふれあう」の札に信頼 0 のハートがない');
    if (k === 3) assert.ok(await page.$('[data-t="fureai"] [data-trust="1"]'), 'ふれあったのに、信頼が 1 にならない');
    await page.click(`[data-t="${bond ? 'fureai' : ['run', 'swim', 'fly', 'rest'][k % 4]}"]`);
    // 押しただけでは決まらない（間違えても選び直せる。D219）。「〇〇で決める」で決まる
    assert.equal(await page.locator('[data-feel-train] .feel-mark').count(), 0, '調教の札を押しただけで決まってしまう');
    if (k === 1 && process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/paddock-pick-${width}.png`, fullPage: true });
    await page.click('[data-t-ok]');
    await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
    if (bond) assert.match((await page.textContent('[data-feel-train]')) ?? '', /信頼が上がった/, 'ふれあったあとに、信頼が上がったと出ない');
    await page.click(`[data-f="${['pan', 'sakana', 'aona'][k % 3]}"]`);
    await page.click('[data-f-ok]');
    // レースは、調教とエサのあとでも、出走を押すまで選び直せる（D219）
    if (k === 3 && (await page.$('[data-o-change]:visible'))) {
      await page.click('[data-o-change]');
      await page.click('[data-o="1"]');
      assert.equal(await page.getAttribute('[data-o="1"]', 'aria-pressed'), 'true', 'レースを選び直せない');
    }
    await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
    if (await page.$('[data-tac="sashi"]')) await page.click('[data-tac="sashi"]');
  }
  if (!auto) {
    if (await page.$('[data-b="1"]')) await page.click('[data-b="1"]');
    if (shot && process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${shot}-paddock-${width}.png`, fullPage: true });
    await page.click('[data-start]');
  }
  // レースの画面（結果へのボタン）を待つ。調教の画面にも canvas があるので canvas では待たない。出ないときは、画面に出たエラーの文を見せる
  await page.waitForSelector('[data-skip]', { timeout: 15_000 }).catch(async () => {
    throw new Error(`レースが始まらない: ${(await page.textContent('[data-go-err]').catch(() => null)) ?? '（エラーの文なし）'}`);
  });
  await noOverflow(page, `レース（${width}px）`);
  if (shot && process.env.E2E_SHOTS) {
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${process.env.E2E_SHOTS}/${shot}-race-${width}.png` });
  }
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
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  // 区切りの広告（D223）: 出た回数と、出た直前の画面の見出しを数える（開き直しても数えられるよう、ページの外の関数で）
  await page.exposeFunction('kamoAdSeen', (head: string) => {
    adBreaks.push(head);
  });
  await page.addInitScript(() => {
    const w = window as unknown as { kamoAdSeen?: (head: string) => void };
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes)
          if (n instanceof HTMLElement && n.matches('[data-ad-break]'))
            w.kamoAdSeen?.(document.querySelector('[role="heading"][aria-level="1"]')?.textContent ?? '');
    }).observe(document, { childList: true, subtree: true });
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('response', async (r) => {
    if (r.url().includes('/api/kamo/run') && r.request().method() === 'POST' && !r.ok())
      process.stdout.write(`  記録の返事: ${r.status()} ${await r.text().catch(() => '')}
`);
  });

  // 卵を割る（次の日の朝。毎日の卵）
  await toNextMorning();
  // 投稿サイトのリンク（?via=itch。D320）から来た人として開く。卵を割ると、しるしごとの数に入る
  await page.goto(`${BASE}/duck.html?via=itch`);
  await page.waitForSelector('[data-egg]');
  await noOverflow(page, `卵（${width}px）`);
  await a11yBasics(page, `卵（${width}px）`);
  // アプリの中のブラウザ（X・LINE。縦が600pxほど）でも、卵と「卵をタップして割ろう」がはじめから見える（D279）
  const eggBottom = await page.evaluate<number>("document.querySelector('[data-hint]').getBoundingClientRect().bottom + window.scrollY");
  assert.ok(eggBottom <= IN_APP_HEIGHT, `卵の画面（${width}px）: 「卵をタップして割ろう」が縦${IN_APP_HEIGHT}pxに入らない（${Math.round(eggBottom)}px）`);
  // 言葉の切りかえは、上の帯の1つだけ（D279。タイトルの下の「日本語｜English」と重なっていた）。English を押すと英語、日本語を押すと戻る
  assert.equal(await page.locator('[data-lang-set]').count(), 0, '卵の画面に言葉の切りかえが2つある');
  await page.click('[data-lang-top]');
  await page.waitForSelector('[data-egg]');
  await page.waitForFunction("document.documentElement.lang === 'en' && document.body.textContent.includes('Tap the egg')");
  await page.click('[data-lang-top]');
  await page.waitForSelector('[data-egg]');
  await page.waitForFunction("document.documentElement.lang === 'ja' && document.body.textContent.includes('卵をタップ')");
  // 画面の説明（D230）: はじめは ON で、画面ごとに「ここで何をするか」を1行。上の帯のボタンで OFF にでき、開き直しても覚えている
  assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'true', '画面の説明のボタンが ON でない');
  assert.ok(await page.locator('[data-guide]').first().isVisible(), '卵の画面に説明がない');
  await page.click('[data-guide-toggle]');
  assert.equal(await page.locator('[data-guide]:visible').count(), 0, '説明を OFF にしても消えない');
  await page.reload();
  await page.waitForSelector('[data-egg]');
  assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'false', '説明の OFF を、開き直すと忘れる');
  await page.click('[data-guide-toggle]');
  assert.ok(await page.locator('[data-guide]').first().isVisible(), '説明を ON に戻しても出ない');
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
  // 着順と区間タイムに、合計の列（D233）
  assert.match((await page.textContent('table.splits')) ?? '', /合計/, '着順と区間タイムに合計がない');
  await page.click('[data-next]');
  // 結果の「次へ」は、今日のカモの画面を通さず、そのまま次の出走前へ（D208。勝ち上がったときは、合間の画面から）
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  await page.waitForSelector('[data-start]', { state: 'attached', timeout: 15_000 });
  assert.ok(await page.$('[data-home]'), '出走前の画面から、今日のカモへ戻るリンクがない');
  await page.click('[data-home]');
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
  // KAMO CUP（SG）に申し込むのは1回だけ（21時のあとに申し込むと、10羽そろわないので発走しない。D215）
  let sgEntered = false;
  let restShot = false;
  for (let k = 0; k < 80; k++) {
    await page.waitForTimeout(150);
    // 区切りの広告（D223）のあいだは待つ（数秒で次の出走前へ）
    // ひとやすみ（D254。区切りの広告の場所）は、撮ってから「次のレースへ」で進む
    if (await page.$('[data-ad-break]')) {
      if (process.env.E2E_SHOTS && !restShot) {
        restShot = true;
        await page.screenshot({ path: `${process.env.E2E_SHOTS}/rest-break-${width}.png` });
      }
      await page.click('[data-ad-skip]').catch(() => undefined);
      continue;
    }
    if (await page.$('[data-qs]')) break;
    // 引退の場面（D238）: 戦績が出て、読み当てへ
    if (await page.$('[data-farewell-go]')) {
      assert.match((await page.textContent('.farewell-record')) ?? '', /^\d+戦\d+勝/, '引退の場面に戦績（〇戦〇勝）がない');
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/farewell-${width}.png` });
      await page.click('[data-farewell-go]');
      continue;
    }
    if (await page.$('[data-quiz]')) {
      await page.click('[data-quiz]');
      continue;
    }
    // 結果のあとは、そのまま次の出走前（D208）
    if (await page.$('[data-start]')) {
      await runOneRace(page, races++, width);
      await page.click('[data-next]');
      continue;
    }
    // 押したあとの「次へ」は押せなくなる（画面が入れかわる途中）。押せるものだけ押す
    if (await page.$('[data-go]:not([disabled])')) {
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
    // 版2の日は KAMO CUP（SG）に申し込む（G1 を勝ったカモだけ。ひとりなので21時の組で、名物のカモと走る。D215）
    if (!sgEntered && (await page.$('[data-cup-go]'))) {
      await noOverflow(page, `今夜の KAMO CUP（${width}px）`);
      await page.click('[data-ct="run"]');
      await page.click('[data-cf="pan"]');
      await page.click('[data-cc="senko"]');
      await page.click('[data-cup-go]');
      await page.waitForFunction("document.body.textContent.includes('決めました') || !!document.querySelector('[data-sg-wait], [data-sg-seated]')");
      if (await page.$('[data-sg-wait], [data-sg-seated]')) sgEntered = true;
      await toTonight();
      await page.reload();
      // 止まったときの画面を残す（D205 の見張り）
      await page.waitForSelector('.season-box').catch(async (e: unknown) => {
        if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/stuck-${width}.png`, fullPage: true });
        throw e;
      });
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
  // 版2（D204）は1日の上限がなく、成長の型の戦数（15戦まで）で衰えきって引退する
  assert.ok(races <= 16, `1日に${races}戦も走れてしまう`);
  say(`${width}px: その日のうちに ${races} 戦＋21時の G1 ${cups} 回`);
  await page.waitForSelector('[data-qs]');
  await noOverflow(page, `読み当て（${width}px）`);
  await page.click('[data-qs="swim"]');
  await page.click('[data-qw="ame"]');
  await page.click('[data-qt]');
  await page.click('[data-answer]');
  // 引退のエンディング（D212）: スポットライトのカモと「おつかれさま」。とばすと、答え合わせと肩書きまで一気に出て「引退カードへ」
  await page.waitForSelector('[data-ending]');
  await noOverflow(page, `エンディング（${width}px）`);
  await page.click('[data-end-skip]');
  assert.match((await page.textContent('[data-e-thanks]')) ?? '', /おつかれさま/, 'エンディングに「おつかれさま」がない');
  assert.ok((await page.textContent('[data-e-stamp]'))?.includes('肩書き'), 'エンディングに肩書きのハンコがない');
  await page.click('[data-end-next]');
  await page.waitForSelector('.card-png', { timeout: 60_000 });
  await noOverflow(page, `引退カード（${width}px）`);
  const saved = (await page.textContent('[data-saved]')) ?? '';
  const no = /No\.(\d+)/.exec(saved)?.[1];
  assert.ok(no, `サーバーに記録されていない: ${saved}`);
  say(`${width}px: 引退してサーバーに記録（No.${no}）`);
  // 実績解除の知らせは押せる。押すと、その実績のくわしいシート（D219）。解除されるかはカモの成績しだい（勝てずに引退すると出ない）なので、
  // 出たときに確かめて数え、通しの終わりで少なくとも1回は確かめたことを見る
  const toast = await page.waitForSelector('[data-ach-toast]', { timeout: 15_000 }).catch(() => null);
  if (toast) {
    await toast.click();
    await page.waitForSelector('dialog.sheet [data-ach-detail]');
    await noOverflow(page, `実績のシート（${width}px）`);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/ach-sheet-${width}.png` });
    await page.click('dialog.sheet [data-close]');
    achSheets++;
    say(`${width}px: 実績解除の知らせを押すと、くわしいシート`);
  }
  // 記録を守る知らせ（D121）: 初めての引退で1回だけ出て、「あとで」で消える
  assert.equal(await page.locator('[data-guard] a.btn').getAttribute('href'), '/auth/google/start', '記録を守る知らせが出ない');
  // 見本の画像は、置き場所（E2E_SHOTS）を渡したときだけ（リポジトリの中に書かない）
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/guard-${width}.png`, fullPage: true }).catch(() => undefined);
  await page.click('[data-guard-later]');
  assert.equal(await page.locator('[data-guard]').count(), 0, '「あとで」で知らせが消えない');
  // 1日に何羽でも（D213）: 版2の日は、引退カードから次の卵を割れる（版1の日は出ない）
  const v2day = careerV2({ date: jstDay(await addClock(0)), eggNo: 0 });
  assert.equal(
    await page.locator('[data-next-egg]').count(),
    v2day ? 1 : 0,
    v2day ? '引退カードに「次の卵を割る」がない' : '版1の日なのに「次の卵を割る」がある',
  );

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
  // 自分のカモのカードなら、自分の引退カードをすべて見られる（D297）
  await p2.click('[data-my-cards]');
  await p2.waitForSelector(`.my-card[href="/k/${no}"]`);
  await noOverflow(p2, `自分の引退カード（${width}px）`);
  await p2.goto(`${BASE}/k/${no}`);
  await p2.waitForSelector('[data-play]');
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
  assert.equal(await p3.locator('[data-my-cards]').count(), 0, 'ほかの人のカードに「自分の引退カード」が出ている');
  await noOverflow(p3, `着地ページ・はじめての人（${width}px）`);
  if (process.env.E2E_SHOTS) await p3.screenshot({ path: `${process.env.E2E_SHOTS}/invite-${width}.png`, fullPage: true }).catch(() => undefined);
  await vctx.close();
  say(`${width}px: はじめての人には、リンクから来たお礼の案内が出る`);

  // 引退したあとに開き直すと、今日の卵ではなく、引退したカモ（引退カードへのリンク）。おかわりの卵は D207 で外した
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.season-box');
  assert.ok(await page.$(`a[href="/k/${no}"]`), '終わったシーズンから引退カードへ行けない');
  assert.ok(!(await page.$('[data-run]')), '今日の卵をもう一度遊べてしまう');
  assert.ok(!(await page.$('[data-again]')), 'おかわりの卵のボタンが残っている');
  say(`${width}px: 引退のあとは、引退カードへのリンク`);
  // 最近引退したカモ（D329）: 育てたことのある人には、殿堂の下に入口。押すと、みんなの引退カード（新しい順）
  await page.waitForSelector('[data-recent-cards]', { timeout: 10_000 });
  await page.click('[data-recent-cards]');
  await page.waitForSelector(`.recent-card[href="/k/${no}"]`);
  assert.match((await page.textContent('main')) ?? '', /最近引退したカモ/);
  await noOverflow(page, `最近引退したカモ（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/recent-cards-${width}.png`, fullPage: true });
  await page.click('[data-back]');
  await page.waitForSelector('.season-box');
  say(`${width}px: 最近引退したカモ（みんなの引退カード。D329）`);
  // 着せ替え（D214）: お店の「着せ替え（かぶりもの）」の欄に16（10番からはお店だけ。D222）。pt が足りればシルクハットを買ってかぶる。足りなければ買うボタンが押せない
  await page.click('[data-shop]');
  await page.waitForSelector('[data-hat-shop]');
  assert.equal(await page.locator('[data-hat-shop] .hat-row').count(), 16, '着せ替えのかぶりものが16ない');
  await noOverflow(page, `お店の着せ替え（${width}px）`);
  const shopPt = Number(((await page.textContent('.shop-pt')) ?? '').replace(/\D/g, ''));
  const silk = page.locator('[data-hat-shop] [data-buy="hat3"]');
  let dressed = false;
  if (shopPt >= 300) {
    // 1回目は確かめだけ（間違えて買わないように。D219）。「やめる」で戻せる。もう一度押すと買う
    await silk.click();
    assert.equal(await page.locator('[data-hat="hat3"] .tag.yellow').count(), 0, '1回押しただけで買えてしまう');
    await page.click('[data-buy-no]');
    assert.equal(await page.locator('[data-buy-no]').count(), 0, '「やめる」で確かめが消えない');
    await silk.click();
    await silk.click();
    await page.waitForSelector('[data-hat="hat3"] .tag.yellow');
    assert.equal(await page.locator('[data-hat-shop] [data-unequip="hat"]').count(), 1, 'かぶったのに「生まれつきにもどす」がない');
    dressed = true;
  } else assert.ok(await silk.isDisabled(), 'pt が足りないのに、かぶりものを買える');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/dressup-shop-${width}.png`, fullPage: true });
  await page.click('[data-back]');
  await page.waitForSelector('.season-box');
  // 今日のカモの画面から着せ替え（D258）: かぶりものを持っていれば「着せ替え」。生まれつきにもどして、またかぶる
  if (dressed) {
    await page.click('[data-dress]');
    await page.waitForSelector('dialog.sheet [data-hat-shop]');
    await noOverflow(page, `今日のカモの画面からの着せ替え（${width}px）`);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/dressup-home-${width}.png` });
    await page.click('dialog.sheet [data-unequip="hat"]');
    await page.waitForFunction(() => !document.querySelector('dialog.sheet [data-hat="hat3"] .tag.yellow'));
    assert.equal(await page.locator('dialog.sheet [data-unequip="hat"]').count(), 0, '生まれつきにもどしたのに「生まれつきにもどす」が残る');
    await page.click('dialog.sheet [data-equip="hat3"]');
    await page.waitForSelector('dialog.sheet [data-hat="hat3"] .tag.yellow');
    await page.click('dialog.sheet [data-close]');
  } else assert.equal(await page.locator('[data-dress]').count(), 0, 'かぶりものを持っていないのに「着せ替え」がある');
  say(
    `${width}px: お店の着せ替え（${dressed ? 'シルクハットを買ってかぶった → 今日のカモの画面から、生まれつきにもどして、またかぶった' : 'pt が足りず、買うボタンは押せない'}。${shopPt} pt）`,
  );
  // 記録（D226）: 連続・図鑑・実績は、ホームの1つの欄から。実績の一覧は記録の画面から（ホームに「0/47」の欄を別に出さない）
  assert.equal(await page.locator('.season-box ~ [data-titlebar], [data-titlebar]').count(), 0, 'ホームに実績の欄が別にある');
  await page.click('[data-album]');
  await page.waitForSelector('[data-titles]');
  await page.click('[data-titles]');
  await page.waitForSelector('.titles');
  await page.click('[data-back]');
  await page.waitForSelector('.season-box');
  // 友だちと勝負（D226）: 挑戦状と対戦は1つの入口。ホームに挑戦状の欄を別に出さない（引退したあとも）
  assert.equal(await page.locator('.rest-box').count(), 0, '引退したあとのホームに、挑戦状の欄が別にある');
  assert.equal(await page.locator('[data-versus]').count(), 1, 'ホームに「友だちと勝負」がない');
  say(`${width}px: 記録（連続・図鑑・実績）と、友だちと勝負の入口`);
  // 1日に何羽でも（D213）: 版2の日は、今日のカモの画面の大きなボタンで次の卵 → 割る → 名前 → 1戦目 → 結果。今日の2羽目
  if (v2day) {
    await page.click('[data-next-egg]');
    await page.waitForSelector('[data-egg]');
    assert.match((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', /2羽目/, '次の卵の画面に「2羽目」と出ない');
    assert.equal(await page.locator('.parents-box').count(), 0, '2羽目の卵に、親を選ぶ欄が出ている');
    // 2羽目からはおかわり（D221）: 今日の順位に入らず、賞金の pt は3分の1と知らせる
    const extraDay = !countsForRank(jstDay(await addClock(0)), 1);
    assert.equal(
      await page.locator('[data-extra-egg]').count(),
      extraDay ? 1 : 0,
      extraDay ? '2羽目の卵に、おかわりの知らせがない' : '前の日なのに、おかわりの知らせがある',
    );
    await noOverflow(page, `2羽目の卵（${width}px）`);
    for (let i = 0; i < 10 && !(await page.$('.intro')); i++) {
      await page.click('[data-egg]').catch(() => undefined);
      await page.waitForTimeout(150);
    }
    await page.waitForSelector('[data-name]');
    await page.fill('[data-name]', 'ニワガモ');
    await page.click('[data-go]');
    await runOneRace(page, 0, width, 'dressup');
    await page.click('[data-next]');
    await toHome(page);
    assert.match((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', /2羽目/, '今日のカモの画面に「2羽目」と出ない');
    assert.equal((await page.$$('.season-box .strip .cell')).length, 1, '2羽目の1戦目が残っていない');
    // 開き直しても、2羽目の続きから
    await page.reload();
    await page.waitForSelector('.season-box');
    assert.match((await page.textContent('.season-duck b')) ?? '', /ニワガモ/, '開き直したら2羽目の続きにならない');
    say(`${width}px: 引退のあと、次の卵（今日の2羽目）を割って1戦目`);
    // 2羽目も自分で引退させる（次の日に、前の日のカモが残らないように）
    await page.click('[data-retire]');
    await page.click('[data-yes]');
    await page.waitForSelector('[data-qs]');
    await page.click('[data-qs="run"]');
    await page.click('[data-qw="hare"]');
    await page.click('[data-qt]');
    await page.click('[data-answer]');
    await page.waitForSelector('[data-ending]');
    await page.click('[data-end-skip]');
    await page.click('[data-end-next]');
    await page.waitForSelector('.card-png', { timeout: 60_000 });
    assert.match((await page.textContent('[data-saved]')) ?? '', /No\.\d+/, '2羽目の引退がサーバーに記録されていない');
    assert.equal(await page.locator('[data-next-egg]').count(), 1, '2羽目の引退カードに「次の卵を割る」がない');
  }

  // 今夜の予想レースに予想（受け付けは出走表が決まる20時30分から。D147）
  await toTime('20:35');
  await page.reload();
  await page.waitForSelector('.season-box');
  // ホームの「予想する」→ 予想の画面の21時の欄から（D217）
  await page.click('[data-predict]');
  await page.waitForSelector('[data-pk]');
  if (await page.$('[data-final]')) {
    await page.click('[data-final]');
    await page.waitForSelector('[data-b]');
    await noOverflow(page, `今夜の予想レース（${width}px）`);
    if (!(await page.$('[data-see]'))) {
      await page.click('[data-b="3"]');
      await page.waitForSelector('text=3番を予想中');
    }
    say(`${width}px: 今夜の予想レースに予想`);
  } else say(`${width}px: 21時の回がない日（D227）なので、今夜の予想レースはない`);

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
  // 小窓で開いても、URL は変わらない（下の案内は URL へのリンクだが、ゲームの中では移らない。D312）
  assert.ok(!new URL(page.url()).pathname.startsWith('/terms'), '利用規約を押したら、ゲームの外のページに移った');
  // 読みもののページは、それぞれの URL でも開ける（D312。AdSense の審査と検索のため）
  for (const path of ['/guide', '/about']) {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('h1');
    await noOverflow(page, `${path}（${width}px）`);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/page${path.replace('/', '-')}-${width}.png`, fullPage: true });
  }
  say(`${width}px: 遊び方・運営者情報のページを URL で開ける`);

  // 次の日: 卵の画面で、育てたカモを親に選べる（血統。D128）
  await toNextMorning();
  await page.goto(`${BASE}/duck.html`);
  // 親は1行にまとめて出し、一覧は「変える」で開く（D308。持ち主の「たくさんつくるとめんどくさい」）
  await page.waitForSelector('[data-par-now]');
  assert.match((await page.textContent('[data-par-now]')) ?? '', /父.*母/, '選んでいる親が1行で出ない');
  // 戻ってきた人の卵の画面（D325。14羽遊んだ人が、次の日の0時すぎに開いて割らずに帰った）: 大きなロゴは出さず、今日のお知らせを親の上に、割ると連続が続くことと、だれの子かを出す
  assert.equal(await page.locator('.kc-title').count(), 0, '戻ってきた人の卵の画面に、大きなロゴが出ている');
  const eggHint = (await page.textContent('[data-hint]')) ?? '';
  assert.match(eggHint, /割ると連続\d+日/, `卵の下に「割ると連続〇日」がない（${eggHint}）`);
  assert.ok(
    await page.evaluate(() => {
      const bar = document.querySelector('.today-bar');
      const par = document.querySelector('[data-parents]');
      return !!bar && !!par && (bar.compareDocumentPosition(par) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    }),
    '今日のお知らせが、親を選ぶ欄より下にある',
  );
  assert.match((await page.textContent('[data-par-now]')) ?? '', /の子/, '親の行に「〇〇の子」と出ない');
  assert.equal(await page.locator('.parents-box .chip.par').first().isVisible(), false, '親の一覧が、はじめから開いている');
  await page.click('[data-par-open]');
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
  // 結果のあとは次の出走前（D208）。今日のカモへ戻る
  await page.waitForSelector('[data-start]', { state: 'attached', timeout: 15_000 });
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
  assert.match((await page.textContent('.season-duck .lineage')) ?? '', /2代目/, '今日のカモの画面に血統が出ない');
  say(`${width}px: 次の日、前の日のカモを親にして2代目`);

  assert.deepEqual(errors, [], '画面のエラー');
  await browser.close();
}

/** 今週の画面から、対戦のメニューを開く（D118。対戦のボタンはメニューにまとめた）。 */
async function openVs(page: Page): Promise<void> {
  await page.waitForSelector('[data-versus], [data-duel-new]');
  if (await page.$('[data-versus]')) await page.click('[data-versus]');
  await page.waitForSelector('[data-duel-new]');
}

/** 結果の「次へ」のあと、今日のカモの画面へ（D208: 次へは次の出走前へ進むので、出走前の「今日のカモへ」で戻る。勝ち上がりの合間の画面もはさむ）。 */
async function toHome(page: Page): Promise<void> {
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  await page.waitForSelector('[data-start]', { state: 'attached', timeout: 15_000 });
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
}

/** 卵を割って名前をつけ、1戦目の出走前へ。 */
async function hatchAndRun(page: Page, name: string): Promise<void> {
  await page.waitForSelector('[data-egg]');
  for (let i = 0; i < 10 && !(await page.$('[data-name]')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.fill('[data-name]', name);
  await page.click('[data-go]');
}

/**
 * 広い画面で大きく（D229。配信者が実況しやすいように）: パソコンの広い画面では、切りかえのボタンなしで、
 * 画面の幅を広げ、レースの絵を3倍に。スマホの幅では前のまま。
 */
async function wideFlow(): Promise<void> {
  await toNextMorning();
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await hatchAndRun(page, 'ハイシン');
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 20_000 });
  const appW = await page.evaluate(() => document.querySelector('#app')!.getBoundingClientRect().width);
  assert.ok(appW >= 700, `広い画面なのに、画面の幅が広がらない（${appW}px）`);
  await page.click('[data-start]');
  await page.waitForSelector('[data-skip]');
  const canvasW = await page.evaluate(() => Math.max(...[...document.querySelectorAll('canvas')].map((c) => c.getBoundingClientRect().width)));
  assert.ok(canvasW >= 700, `広い画面なのに、レースの絵が大きくならない（${canvasW}px）`);
  await noOverflow(page, '広い画面（1280px）');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/wide-race-1280.png` });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`広い画面（1280px）: 画面 ${Math.round(appW)}px・レースの絵 ${Math.round(canvasW)}px（D229）`);
}

/** 人と人の対戦（D107）: 挑戦状を作って別の人が受ける。 */
async function versus(width: number): Promise<void> {
  const browser = await launchBrowser();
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
  await toHome(a);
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
  await toHome(b);
  await b.waitForSelector('[data-versus]');
  say(`${width}px: リンクから卵を割って挑戦状を受け、そのまま今日の1戦へ`);
  // A の対戦のメニューに、挑戦状の結果（D209: 日中のホームの対戦の欄はやめて、下の「対戦」から見る）
  await a.click('[data-back]');
  await openVs(a);
  await a.waitForSelector('.duel-row');
  // 対戦のメニューは挑戦状だけ（いっせいレース・招待レースは D207 で外した）
  assert.equal(await a.locator('[data-live], [data-room-new]').count(), 0, 'いっせいレース・招待レースのボタンが残っている');
  await noOverflow(a, `対戦のメニュー（${width}px）`);
  assert.deepEqual(errors, [], '画面のエラー（対戦）');
  await browser.close();
}

/** 記録を守る（Google でログイン。D120）: 図鑑にボタンが出る。ログインから戻ったときの知らせが出て、URL が片づく（Google の画面へは行かない）。 */
async function loginUi(width: number): Promise<void> {
  const browser = await launchBrowser();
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

/** G1 クラスでは G1 の札を選ぶ、読みきった選び方（KAMO CUP（SG）に出られる、G1 を勝つカモを探す。D215）。 */
function g1Pick(c: Career, key: string): TurnChoice {
  if (c.stage !== 'kessho') return oraclePick(c, key);
  const opts = raceOptions(c, key);
  const k = Math.max(
    0,
    opts.findIndex((o) => o.grade === 'kessho'),
  );
  const longest = opts[k]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: k, training: longest, food: c.ability.fav ?? 'aona', tactic: 'senko' };
}

/**
 * KAMO CUP（SG）（D215）: その日の昼に G1 を勝つ n 人を用意し、1人目の画面で申し込む。
 * n が10なら、のこりの9人が申し込んだところで組が決まり、15分後に発走 → 結果を見る。
 * n が10より少なければ、組待ちのまま（取り消し → 申し込み直しも通す）→ 20時35分に21時の組（名物のカモで10羽）→ 予想 → 21時5分 → 結果を見る。
 */
async function cupFlow(width: number, n: number): Promise<void> {
  await toNextMorning();
  // KAMO CUP（SG）は版2の日から（E2E_ONLY=cup で前の通しをとばしたときは、版2の日まで進める）
  while (!careerV2({ date: jstDay(await addClock(0)), eggNo: 0 })) await toNextMorning();
  // 版3の日（11-23 から）は、10羽そろうのを待つ KAMO CUP（SG）はない（D227。KAMO CUP は出走権をとったカモの最後の1戦。kamoCupFlow）
  if (!sgDay(jstDay(await addClock(0)))) {
    say(`${width}px: 版3の日なので、KAMO CUP（SG）の流れはとばす`);
    return;
  }
  const week = jstDay(await addClock(0));
  // その日のうちに G1 を勝つプレイヤー（cookie の番号を決める）
  const ps: { pid: string; turns: TurnChoice[] }[] = [];
  for (let i = 1; ps.length < n && i < 9000; i++) {
    const pid = (0xc0000 + i + width * 10_000).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let c: Career = { ...newCareer(week, key), name: 'カップ丸' };
    const turns: TurnChoice[] = [];
    while (!sgQualified(c) && c.stage !== 'retired' && turns.length < 16) {
      const t = g1Pick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho' && sgQualified(c)) ps.push({ pid, turns });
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
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: ps[0]!.pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  const shot = async (name: string) => {
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${width}.png`, fullPage: true });
  };
  // 昼: 1人目の画面に、KAMO CUP（SG）の申し込みの欄。G1 クラスなので、G1・G2・G3 も走れる
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-sg-entry]');
  await noOverflow(page, `KAMO CUP（SG）の申し込み（${width}px）`);
  const entryText = (await page.textContent('[data-sg-entry]')) ?? '';
  assert.match(entryText, /KAMO CUP（SG）に申し込む/);
  assert.match(entryText, /申し込み 0羽／10羽そろうと15分後に発走。今夜21時には必ず開催/, '申し込みの数と開催の決まりが出ない');
  assert.equal(await page.locator('[data-run]').count(), 1, 'G1 クラスなのに、次の1戦のボタンがない');
  await shot('sg-entry');
  const enter = async () => {
    await page.click('[data-ct="swim"]');
    await page.click('[data-cf="sakana"]');
    await page.click('[data-cc="sashi"]');
    await page.click('[data-cup-go]');
    await page.waitForSelector('[data-sg-wait]');
  };
  await enter();
  assert.match((await page.textContent('[data-sg-wait]')) ?? '', /申し込み 1羽／10羽/);
  assert.equal(await page.locator('[data-run]').count(), 0, '申し込んだのに、ほかのレースを走れる');
  await noOverflow(page, `KAMO CUP（SG）の組待ち（${width}px）`);
  await shot('sg-wait');
  if (n < SG_SIZE) {
    // 組が決まる前なら取り消せる（取り消すと、また走れる）→ 申し込み直す
    await page.click('[data-sg-cancel]');
    await page.waitForSelector('[data-sg-entry]');
    assert.equal(await page.locator('[data-run]').count(), 1, '取り消したのに、次の1戦のボタンがない');
    await enter();
  }
  const prep = { training: 'run', food: 'pan', tactic: 'senko' };
  for (const p of ps.slice(1)) assert.equal((await api(p.pid, '/api/kamo/cup/enter', prep)).status, 200);
  if (n >= SG_SIZE) {
    // 10羽そろった: 組が決まり、15分後に発走
    await page.goto(`${BASE}/duck.html`);
    await page.waitForSelector('[data-sg-seated]');
    assert.equal(await page.locator('[data-sg-seated] .cup-field tr').count(), SG_SIZE, '組が10羽立てでない');
    assert.match((await page.textContent('[data-sg-seated]')) ?? '', /10羽そろいました。\d+:\d\dに発走します/);
    await noOverflow(page, `KAMO CUP（SG）の組（${width}px）`);
    await shot('sg-seated');
    // 組が決まった昼の KAMO CUP（SG）は、発走まで予想できる（D217）
    await page.click('[data-predict]');
    await page.waitForSelector('[data-pk-race^="sg:"]');
    assert.equal(await page.locator('[data-pk-race^="sg:"] [data-pk]').count(), SG_SIZE, '昼の KAMO CUP の予想が10羽でない');
    await page.click('[data-pk-race^="sg:"] [data-pk$="|4"]');
    await page.waitForSelector('text=4番を予想中');
    await noOverflow(page, `昼の KAMO CUP（SG）の予想（${width}px）`);
    await shot('predict-sg');
    await addClock((SG_START_DELAY_MIN + 1) * 60_000);
  } else {
    // 20時35分: 21時の組が決まる（名物のカモで10羽）。予想は21時のレースだけ
    await toTime('20:35');
    await page.goto(`${BASE}/duck.html`);
    await page.waitForSelector('[data-sg-seated]');
    assert.equal(await page.locator('[data-sg-seated] .cup-field tr').count(), SG_SIZE, `21時の組が10羽立てでない（人のカモ ${n}羽）`);
    assert.match((await page.textContent('[data-sg-seated] h2')) ?? '', /21:00/);
    await noOverflow(page, `KAMO CUP（SG）の21時の組（${width}px）`);
    await shot('sg-night');
    await page.click('[data-predict]');
    await page.click('[data-final]');
    await page.waitForSelector('[data-b]');
    await noOverflow(page, `KAMO CUP（SG）の予想（${width}px）`);
    assert.equal(await page.locator('[data-b]').count(), SG_SIZE, '21時の予想が10羽でない');
    assert.match((await page.textContent('.res-head')) ?? '', /メインレース/);
    await page.click('[data-b="2"]');
    await page.waitForSelector('text=2番を予想中');
    await toTonight();
  }
  // 発走のあと: 結果を見る
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-cup-watch]');
  await page.click('[data-cup-watch]');
  await page.waitForSelector('canvas');
  await noOverflow(page, `KAMO CUP のレース（${width}px）`);
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await noOverflow(page, `KAMO CUP の結果（${width}px）`);
  assert.match((await page.textContent('.res-head')) ?? '', /KAMO CUP/);
  await shot('sg-result');
  await page.click('[data-next]');
  // KAMO CUP（SG）のあとも走れるので、そのまま次の出走前に進むこともある（D204・D208）
  await page.waitForSelector('.season-box, [data-qs], [data-start], [data-auto]');
  say(
    `${width}px: KAMO CUP（SG）（G1 を勝った ${n}羽が申し込む → ${n >= SG_SIZE ? '10羽そろって15分後に発走' : '取り消し・申し込み直し → 21時に名物のカモと10羽立て・予想'} → 結果）`,
  );
  assert.deepEqual(errors, [], '画面のエラー（KAMO CUP）');
  await browser.close();
}

/**
 * KAMO CUP は、出走権をとったカモの最後の1戦（D227）: 版3の日に、G1 を勝つ手順をサーバーに送っておき（手順は core で探す）、
 * 画面で「次のレースへ」→ 出るかを聞くダイアログ（D257）→「まだ走る」ならいつもの札（出走権は残る）→ もどって「KAMO CUP に出る」
 * → 出走前の見出し「KAMO CUP（最後の1戦）」と10羽の出走表 → 出走 → 結果 → 引退（読み当て）。
 */
async function kamoCupFlow(width: number): Promise<void> {
  await toNextMorning();
  while (!nightless(jstDay(await addClock(0)))) await toNextMorning();
  const week = jstDay(await addClock(0));
  let found: { pid: string; turns: TurnChoice[] } | null = null;
  for (let i = 1; !found && i < 9000; i++) {
    const pid = (0xd0000 + i + width * 10_000).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let c: Career = { ...newCareer(week, key), name: 'カップ丸' };
    const turns: TurnChoice[] = [];
    while (!hasKamoCupTicket(c) && c.stage !== 'retired' && turns.length < 16) {
      const t = g1Pick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    // 衰えきる最後の1戦で出走権をとったカモ（D265。KAMO CUP だけが残る）ではなく、「まだ走る」も選べるカモを探す
    if (hasKamoCupTicket(c) && !kamoCupOnly(c)) found = { pid, turns };
  }
  assert.ok(found, 'KAMO CUP の出走権をとるカモが見つからない');
  const api = (path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${found.pid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await api('/api/kamo/season');
  for (const t of found.turns) {
    assert.equal((await api('/api/kamo/season/slot', { kind: 'free' })).status, 200);
    assert.equal((await api('/api/kamo/season/turn', { week, name: 'カップ丸', turn: t })).status, 200);
  }
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: found.pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.season-box');
  assert.match((await page.textContent('[data-run]')) ?? '', /KAMO\sCUP に出られます/, '出走権をとったのに「KAMO CUP に出られます」がない');
  assert.match((await page.textContent('.season-box')) ?? '', /KAMO CUP の出走権を獲得しました/);
  assert.equal(await page.locator('[data-sg-entry]').count(), 0, '版3の日なのに、10羽を待つ KAMO CUP（SG）の申し込みの欄がある');
  await noOverflow(page, `KAMO CUP の出走権（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/kamocup-home-${width}.png`, fullPage: true });
  // 出るかを聞く（D257）: まだ走る → いつもの札（KAMO CUP の見出しではない）。今日のカモへもどっても、出走権は残る
  await page.click('[data-run]');
  await page.waitForSelector('[data-cup-ask]');
  await noOverflow(page, `KAMO CUP に出るか（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/kamocup-ask-${width}.png` });
  await page.click('[data-cup-later]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  assert.doesNotMatch((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', /KAMO CUP/, '「まだ走る」なのに KAMO CUP の出走前になった');
  assert.ok((await page.locator('[data-o]').count()) > 1, '「まだ走る」なのに、いつもの札が選べない');
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
  assert.match((await page.textContent('.season-box')) ?? '', /KAMO CUP の出走権を獲得しました/, '「まだ走る」で出走権がなくなった');
  await page.click('[data-run]');
  await page.waitForSelector('[data-cup-ask]');
  await page.click('[data-cup-go]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  assert.match((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', /KAMO CUP（最後の1戦）/);
  assert.equal(await page.locator('[data-o]').count(), 1, 'KAMO CUP に出るのに、ほかの札もある');
  // KAMO CUP は SG（D264）: レースの札の格は「SG」
  assert.equal((await page.textContent('.race-opt .tag.grade'))?.trim(), 'SG', 'KAMO CUP のレースの札が SG でない');
  await page.click('[data-auto]');
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  assert.match((await page.textContent('[data-next]')) ?? '', /読み当てと引退カードへ/, 'KAMO CUP のあとに引退にならない');
  assert.match((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', /^KAMO CUP 結果/, 'KAMO CUP の結果の見出しに格がついている');
  await noOverflow(page, `KAMO CUP の結果（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/kamocup-result-${width}.png`, fullPage: true });
  await page.click('[data-next]');
  // 引退の場面（D238）: 名前と「引退」、戦績（〇戦〇勝・主な勝ち）。そのあと読み当て
  await page.waitForSelector('[data-farewell]');
  assert.match((await page.textContent('[data-farewell]')) ?? '', /カップ丸 引退/);
  assert.match((await page.textContent('.farewell-record')) ?? '', /^\d+戦\d+勝・主な勝ち /, '引退の場面に主な勝ちがない');
  await noOverflow(page, `引退の場面（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/kamocup-farewell-${width}.png` });
  await page.click('[data-farewell-go]');
  await page.waitForSelector('[data-qs]');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: KAMO CUP の出走権 → 出るかを聞く（まだ走る → もどって出る。D257）→ KAMO CUP（最後の1戦）→ 引退（D227）`);
}

/**
 * リスナー参戦（D243）: 配信者が「友だちと勝負」で部屋を作る → リスナーが参加のリンク（?join=合言葉）で開いて入る → 配信者の欄でリスナーが1人に。
 */
async function roomFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const open = async (pid: string) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
    await ctx.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
    return ctx.newPage();
  };
  // 配信者は今日のカモで1戦走っておく（ホームに「友だちと勝負」が出る）
  const hostPid = (0xb0000 + width).toString(16).padStart(32, '0');
  const week = jstDay(await addClock(0));
  const hapi = (path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${hostPid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await hapi('/api/kamo/season');
  assert.equal((await hapi('/api/kamo/season/slot', { kind: 'free' })).status, 200);
  assert.equal((await hapi('/api/kamo/season/turn', { week, name: 'ハイシン', turn: { option: 0, training: 'run', food: 'pan' } })).status, 200);
  const host = await open(hostPid);
  const errors: string[] = [];
  host.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await host.goto(`${BASE}/duck.html`);
  await host.waitForSelector('[data-versus]');
  await host.click('[data-versus]');
  await host.waitForSelector('[data-room-open]');
  await host.click('[data-room-open]');
  await host.waitForSelector('[data-room-code]');
  const code = ((await host.textContent('[data-room-code]')) ?? '').trim();
  assert.match(code, /^[0-9A-Z]{6}$/, '合言葉が出ない');
  await noOverflow(host, `リスナー参戦の部屋（${width}px）`);
  if (process.env.E2E_SHOTS) await host.locator('[data-room]').screenshot({ path: `${process.env.E2E_SHOTS}/room-host-${width}.png` });
  const fan = await open((0xb1000 + width).toString(16).padStart(32, '0'));
  fan.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await fan.goto(`${BASE}/duck.html?join=${code}`);
  await fan.waitForSelector('[data-room-joined]');
  assert.match((await fan.textContent('main')) ?? '', /さんの部屋に入りました/, 'リスナーが部屋に入れない');
  // みんなで予想（D244）: 入ってすぐ、配信者のカモの次のレース（2戦目）を「勝つ」と予想できる
  await fan.waitForSelector('[data-rp="win"]');
  assert.match((await fan.textContent('[data-room-predict]')) ?? '', /2戦目/, 'みんなで予想に、配信者の次のレースが出ない');
  await fan.click('[data-rp="win"]');
  await fan.waitForSelector('[data-rp="win"][aria-pressed="true"]');
  await noOverflow(fan, `みんなで予想（${width}px）`);
  if (process.env.E2E_SHOTS) await fan.locator('[data-room-predict]').screenshot({ path: `${process.env.E2E_SHOTS}/room-predict-${width}.png` });
  await fan.click('[data-to-home]');
  await fan.waitForSelector('[data-egg], .season-box, [data-run]');
  await host.reload();
  await host.waitForSelector('[data-versus]');
  await host.click('[data-versus]');
  await host.waitForSelector('[data-room-code]');
  assert.match((await host.textContent('[data-room-info]')) ?? '', /入ったリスナー\s*1\s*人/, '配信者の欄でリスナーが1人にならない');
  // 配信者の出走前の画面に、みんなの予想の人数（実況で読み上げる）
  await host.goto(`${BASE}/duck.html`);
  await host.waitForSelector('[data-run]');
  await host.click('[data-run]');
  await host.waitForSelector('.room-votes');
  assert.match((await host.textContent('.room-votes')) ?? '', /勝つ\s*1\s*人/, '配信者の出走前に、みんなの予想の人数が出ない');
  if (process.env.E2E_SHOTS) await host.locator('.room-votes').screenshot({ path: `${process.env.E2E_SHOTS}/room-votes-${width}.png` });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: リスナー参戦（部屋を作る → リンクで入る → リスナー1人。D243）`);
}

/**
 * 初めて来た人の最初の画面（D335。開いた人の6〜8割が卵を割らずに帰っていた）: 卵の上で、カモが走るレースの見本が流れる。
 * 1画面目に、レースの見本と卵がどちらも入る。G1・KAMO CUP・今日のお知らせ（コースの状態）など、初めての人に分からない話は出さない。
 */
async function firstScreenFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const height = 740;
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await page.waitForSelector('[data-demo-race]');
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const demo = await box('[data-demo-race]');
  const egg = await box('[data-egg]');
  assert.ok(demo.y + demo.height <= egg.y, 'レースの見本が卵の上にない');
  assert.ok(egg.y + egg.height <= height, `卵が1画面目に入っていない（${Math.round(egg.y + egg.height)}px）`);
  // 見本は動いている（少し待つと絵が変わる）
  const shot1 = await page.locator('[data-demo-race]').screenshot();
  await page.waitForTimeout(800);
  const shot2 = await page.locator('[data-demo-race]').screenshot();
  assert.ok(!shot1.equals(shot2), 'レースの見本が動いていない');
  // 見えている字だけ（閉じた「遊び方とコツ」の中は数えない）
  const main = await page.innerText('main');
  assert.ok(!/G1|KAMO CUP へ|今日のお知らせ/.test(main), '初めての人の卵の画面に、G1・KAMO CUP・今日のお知らせが出ている');
  await noOverflow(page, `初めての人の卵の画面（${width}px）`);
  // 5組のレビュー（D336）: 割る前は、0 の並ぶ帯（連続・実績・図鑑）と、今日の順位・お店のボタンを出さない。予想は小さな文字のリンクで残す
  assert.equal(await page.locator('[data-album]').count(), 0, '初めての人の卵の画面に「連続・実績・図鑑」の帯がある');
  assert.equal(await page.locator('[data-shop], [data-week]').count(), 0, '初めての人の卵の画面に、お店・今日の順位のボタンがある');
  assert.equal(await page.locator('[data-predict]').count(), 1, '初めての人の卵の画面から、予想レースへ行けない');
  // 見本のゴールで「1着は〇番！」を見せる（ただの動く背景にしない）
  await page.waitForSelector('[data-demo-goal]:not([hidden])', { timeout: 60_000 });
  assert.match((await page.textContent('[data-demo-goal]')) ?? '', /1着は \d+番！/, '見本のゴールに1着が出ない');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/first-goal-${width}.png` });
  // 卵を割ると、見本は止まって名前の画面へ
  for (let k = 0; k < 8 && (await page.$('[data-egg]')); k++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('[data-demo-race]', { state: 'detached', timeout: 10_000 });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 初めての人の卵の画面に、レースの見本と卵が1画面に入る（D335）`);
}

/**
 * 引退の予告（D238）: 未勝利戦の最後の1戦の前に、ホームと出走前の画面に「勝てなければ、このレースで引退」が出る。
 */
async function retireRiskFlow(width: number): Promise<void> {
  while (!nightless(jstDay(await addClock(0)))) await toNextMorning();
  const week = jstDay(await addClock(0));
  const turn: TurnChoice = { option: 0, training: 'run', food: 'pan', tactic: 'jizai' };
  let found: { pid: string; n: number } | null = null;
  for (let i = 1; !found && i < 3000; i++) {
    const pid = (0xa0000 + i + width * 10_000).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let c: Career = { ...newCareer(week, key), name: 'ヨコク丸' };
    const n = maidenLimit(c) - 1;
    for (let k = 0; k < n && c.stage === 'maiden'; k++) c = playTurn(c, key, { ...turn, food: k % 2 ? 'sakana' : 'pan' }).career;
    if (c.stage === 'maiden' && c.races.length === n) found = { pid, n };
  }
  assert.ok(found, '未勝利戦の最後の1戦まで負けつづけるカモが見つからない');
  const api = (path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${found.pid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await api('/api/kamo/season');
  for (let k = 0; k < found.n; k++) {
    assert.equal((await api('/api/kamo/season/slot', { kind: 'free' })).status, 200);
    assert.equal((await api('/api/kamo/season/turn', { week, name: 'ヨコク丸', turn: { ...turn, food: k % 2 ? 'sakana' : 'pan' } })).status, 200);
  }
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: found.pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.season-box');
  assert.match((await page.textContent('[data-retire-risk]')) ?? '', /勝てなければ、このレースで引退/, 'ホームに引退の予告がない');
  await page.click('[data-run]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  assert.match((await page.textContent('[data-retire-risk]')) ?? '', /勝てなければ、このレースで引退/, '出走前の画面に引退の予告がない');
  await noOverflow(page, `引退の予告（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/retire-risk-${width}.png` });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 未勝利戦の最後の1戦の前に「勝てなければ、このレースで引退」（D238）`);
}

/**
 * レースのペース（D327）: 版8の日（11/27 から）の2戦目の出走前に、作戦の欄の「予想ペース」。作戦を変えると予想ペースも変わりうる。走ったあとのふりかえりに「ペースは」。
 */
async function paceFlow(width: number): Promise<void> {
  if (jstDay(await addClock(0)) < '2026-11-27') await addClock(Date.parse('2026-11-27T10:00:00+09:00') - (await addClock(0)));
  const week = jstDay(await addClock(0));
  const pid = (0xe7000 + width).toString(16).padStart(32, '0');
  const api = (path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await api('/api/kamo/season');
  assert.equal((await api('/api/kamo/season/slot', { kind: 'free' })).status, 200);
  const first = await api('/api/kamo/season/turn', { week, name: 'ペース丸', turn: { option: 0, training: 'run', food: 'pan', tactic: 'jizai' } });
  assert.equal(first.status, 200, '版8の日の1戦目を走れない');
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-run]');
  await page.click('[data-run]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  await openManual(page);
  if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
  await page.click('[data-t="run"]');
  await page.click('[data-t-ok]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  // エサの効き目を見せる（D333。持ち主の「餌の効能が見えないよね」）: 走りこみを選ぶと、青菜の札に「伸↑」と、合うエサの1行が出る
  assert.match((await page.textContent('[data-f="aona"] .fx')) ?? '', /伸↑/, '走りこみのあと、青菜の札に「伸↑」がない');
  assert.match((await page.textContent('[data-food-fit]')) ?? '', /走りこみに合うエサ：青菜（調教の伸び 1\.4倍）/, '調教に合うエサの1行がない');
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/food-fit-${width}.png` });
  await page.click('[data-f="aona"]');
  await page.click('[data-f-ok]');
  // あげたあとに、エサ → 調教の伸びのつながりを1行で
  await page.waitForSelector('[data-feel-food] .feel-mark', { timeout: 10_000 });
  assert.match((await page.textContent('[data-feel-food]')) ?? '', /青菜と走りこみがそろって、調教の伸び 1\.4倍/, 'エサをあげたあとに、伸びの1行がない');
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/food-fed-${width}.png` });
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
  assert.match((await page.textContent('[data-pace]')) ?? '', /予想ペース：(スロー|平均|ハイ)（前に行くカモ \d+羽）/, '版8の日の作戦の欄に予想ペースがない');
  // コースの長さと最後の区間のひとこと（D327。「最後が空のコースは、逆転しづらい」など）
  assert.match((await page.textContent('[data-course-tip]')) ?? '', /最後が(陸|空|水)のコース/, '作戦の欄に、最後の区間のひとことがない');
  // 作戦の答え（「『逃げ』にする」とクマのすすめ）は出さない。予想ペースを見て自分で決める（D330。辛口レビュー第5回）
  assert.equal(await page.locator('[data-tac-advice]').count(), 0, '版8の日に、作戦の答え（「〇〇」にする）が出ている');
  // 自在から大逃げにかえると、前に行くカモが1羽ふえる
  await page.click('[data-tac="jizai"]');
  await page.waitForSelector('[data-tac="jizai"][aria-pressed="true"]');
  const before = Number(/前に行くカモ (\d+)羽/.exec((await page.textContent('[data-pace]')) ?? '')?.[1]);
  await page.click('[data-tac="oonige"]');
  await page.waitForFunction((n) => new RegExp(`前に行くカモ ${n}羽`).test(document.querySelector('[data-pace]')?.textContent ?? ''), before + 1);
  await noOverflow(page, `予想ペース（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/pace-${width}.png`, fullPage: true });
  await page.click('[data-start]');
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  // 実況は3行で消さず、全部残す（D332。持ち主の「3行しか表示されていないのがまずい」）。欄は高さが決まっていて、中でさかのぼれる
  await page.waitForFunction(() => document.querySelectorAll('[data-talk] .line').length > 3, null, { timeout: 30_000 });
  const talkBox = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-talk]')!;
    return { overflow: getComputedStyle(el).overflowY, log: el.getAttribute('role') };
  });
  assert.equal(talkBox.overflow, 'auto', '実況の欄が、中でさかのぼれない');
  assert.equal(talkBox.log, 'log', '実況の欄が log の役割でない');
  await noOverflow(page, `実況の欄（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/talk-${width}.png` });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  assert.match((await page.textContent('main')) ?? '', /ペースは「(スロー|平均|ハイ)」/, '走ったあとのふりかえりにペースがない');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 版8の日は、作戦の欄に予想ペース・走ったあとにペースのふりかえり（D327）`);
}

/**
 * 作戦を6つに（D234）: 版3の日の2戦目の出走前に、作戦のボタンが6つ（大逃げ〜追い込み）並び、選べて、はみ出さない。
 */
async function tactics6Flow(width: number): Promise<void> {
  while (!nightless(jstDay(await addClock(0)))) await toNextMorning();
  const week = jstDay(await addClock(0));
  const pid = (0xe6000 + width).toString(16).padStart(32, '0');
  const api = (path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await api('/api/kamo/season');
  assert.equal((await api('/api/kamo/season/slot', { kind: 'free' })).status, 200);
  const first = await api('/api/kamo/season/turn', { week, name: 'サクセン丸', turn: { option: 0, training: 'run', food: 'pan', tactic: 'jizai' } });
  assert.equal(first.status, 200, '1戦目を走れない');
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-run]');
  await page.click('[data-run]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  // 出走前からも引退させられる（D318。結果のあとはそのまま出走前に進むので、今日のカモの画面にしかないと見つからない。自分で引退は版2から）
  assert.equal(await page.locator('[data-retire]:visible').count(), 1, '出走前に「このカモを引退させる」がない');
  await openManual(page);
  if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
  await page.click('[data-t="swim"]');
  await page.click('[data-t-ok]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  // 版3の日は新しいエサ（D242）: どんぐり・木の実はいつでも押せる。はちみつ湯・氷のかけらは札がある（天気しだいで押せる）
  for (const f of ['donguri', 'kinomi']) assert.equal(await page.isEnabled(`[data-f="${f}"]`), true, `${f} の札が押せない`);
  for (const f of ['hachimitsu', 'koori']) assert.ok(await page.$(`[data-f="${f}"]`), `${f} の札がない`);
  assert.ok(
    (await page.isEnabled('[data-f="hachimitsu"]')) !== (await page.isEnabled('[data-f="koori"]')) || !(await page.isEnabled('[data-f="hachimitsu"]')),
    'はちみつ湯と氷のかけらが両方押せる',
  );
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/food4-${width}.png` });
  await page.click('[data-f="donguri"]');
  await page.click('[data-f-ok]');
  if (process.env.E2E_SHOTS) {
    await page.waitForTimeout(600);
    await page.locator('[data-mini-food]').screenshot({ path: `${process.env.E2E_SHOTS}/food4-eat-${width}.png` });
  }
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
  const labels = await page.$$eval('[data-tac]', (bs) => bs.map((b) => b.getAttribute('data-tac')));
  assert.deepEqual(labels, ['oonige', 'nige', 'senko', 'jizai', 'sashi', 'oikomi'], '版3の日の作戦のボタンが6つでない');
  // 出走表のどのカモにも戦績（〇戦〇勝。D240）
  const recs = await page.$$eval('table.entries tr', (rows) => rows.map((r) => r.querySelector('[data-rec]')?.textContent ?? ''));
  assert.ok(recs.length >= 6 && recs.every((t) => /^\d+戦\d+勝$/.test(t)), `出走表に戦績がない: ${recs.join(',')}`);
  // 自分のカモの行に近走（D253。1戦走ったので1つ）
  assert.match((await page.textContent('table.entries tr.me [data-recent]')) ?? '', /近走\s*\d+着/, '出走表の自分の行に近走がない');
  await page.click('[data-tac="oikomi"]');
  assert.equal(await page.getAttribute('[data-tac="oikomi"]', 'aria-pressed'), 'true', '追い込みを選べない');
  assert.match(
    (await page
      .locator('section', { has: page.locator('[data-tac]') })
      .last()
      .textContent()) ?? '',
    /最後方で待って/,
    '追い込みの説明が出ない',
  );
  await noOverflow(page, `作戦6つ（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tactics6-${width}.png`, fullPage: true });
  // 6つの作戦のレースを走れる（追い込みで後ろから。途中の絵も撮る）
  await page.click('[data-start]');
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  for (let k = 0; k < 4 && process.env.E2E_SHOTS; k++) {
    await page.waitForTimeout(2500);
    await page.locator('.race-wrap').screenshot({ path: `${process.env.E2E_SHOTS}/tactics6-race${k}-${width}.png` });
  }
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  // 左上の KAMO CUP を押すと、トップ（今日のカモ）へ戻る（D237）
  await page.click('[data-logo-home]');
  await page.waitForSelector('[data-run]');
  assert.equal(await page.locator('[data-start]').count(), 0, 'ロゴを押しても出走前の画面のまま');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 版3の日は作戦が6つ（大逃げ・逃げ・先行・自在・差し・追い込み。D234）`);
}

/**
 * 毎時の予想レース（D217）: ホームの「予想する」→ 次の毎時のレースで1羽を予想 → 時計を次の0分のあとへ → 結果（当たり・はずれ）→ 結果のレースを見る。
 */
async function hourlyFlow(width: number): Promise<void> {
  await toNextMorning();
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-predict]');
  await page.waitForSelector('[data-pk]');
  // 10時に開いたので、次は11時のレース（10羽）
  assert.match((await page.textContent('.pick-race h2')) ?? '', /11:00 毎時の予想レース/);
  assert.equal(await page.locator('.pick-race').first().locator('[data-pk]').count(), 10, '毎時の予想レースが10羽でない');
  // 21時の欄は、21時の回がある日だけ（版3＝11-23 からはない。D227）
  const night = !nightless(jstDay(await addClock(0)));
  assert.equal(await page.locator('[data-final]').count(), night ? 1 : 0, night ? '予想の画面に21時の欄がない' : '21時の回がない日なのに、21時の欄がある');
  await page.locator('.pick-race').first().locator('[data-pk$="|3"]').click();
  await page.waitForSelector('text=3番を予想中');
  // 予想したら、発走の通知を受け取るボタン（D261。押すとブラウザの許可を聞くので、ここでは押さない）
  await page.waitForSelector('[data-push-on]', { timeout: 10_000 });
  assert.match((await page.textContent('[data-push-row]')) ?? '', /発走したら通知で知らせる/);
  await noOverflow(page, `毎時の予想レース（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/predict-hourly-${width}.png`, fullPage: true });
  // 11時1分: 結果が出る（当たりなら pt が入る）。発走の通知を押したときと同じ道（?from=push）で、予想の画面がすぐ開く（D261）
  await toTime('11:01');
  await page.goto(`${BASE}/duck.html?from=push`);
  await page.waitForSelector('[data-pk-done]');
  assert.equal(new URL(page.url()).search, '', '通知から来たときの URL が片づかない');
  const done = (await page.textContent('[data-pk-done]')) ?? '';
  assert.match(done, /11:00 毎時の予想レースの結果/);
  assert.match(done, /的中！ 3番 \+\d+pt|はずれ（3番）/, '毎時の予想レースの結果が出ない');
  assert.match((await page.textContent('.pick-race h2')) ?? '', /12:00 毎時の予想レース/, '次のレースが12時になっていない');
  await noOverflow(page, `毎時の予想レースの結果（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/predict-result-${width}.png`, fullPage: true });
  await page.click('[data-pk-see]');
  await page.waitForSelector('canvas');
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  assert.match((await page.textContent('main')) ?? '', /予想の結果/);
  await noOverflow(page, `毎時の予想レースの結果のレース（${width}px）`);
  say(`${width}px: 毎時の予想レース（予想する → 11時のレースで3番 → 11時1分に結果 → 結果のレース）`);
  // 自分の予想の結果（D329）: 12時の回を予想して閉じ、13時すぎに開くと、卵の画面に結果の知らせ → 押すと「あなたの予想」に11時と12時の結果
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-predict]');
  await page.waitForSelector('[data-pk]');
  await page.locator('.pick-race').first().locator('[data-pk$="|5"]').click();
  await page.waitForSelector('text=5番を予想中');
  await toTime('13:10');
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-pick-news]', { timeout: 10_000 });
  const news = (await page.textContent('[data-pick-news]')) ?? '';
  assert.match(news, /12:00 毎時の予想レース/, '卵の画面に、予想した回の結果の知らせがない');
  assert.match(news, /的中！|はずれ/);
  assert.doesNotMatch(news, /11:00/, 'もう見た11時の結果まで知らせている');
  await noOverflow(page, `予想の結果の知らせ（${width}px）`);
  await page.click('[data-pick-news]');
  await page.waitForSelector('[data-my-picks]');
  const mine = (await page.textContent('[data-my-picks]')) ?? '';
  assert.match(mine, /あなたの予想/);
  assert.match(mine, /12:00 毎時の予想レースの結果[\s\S]*11:00 毎時の予想レースの結果/, '「あなたの予想」に、予想した回が新しい順に並ばない');
  await noOverflow(page, `あなたの予想（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/predict-mine-${width}.png`, fullPage: true });
  await page.locator('[data-my-picks] [data-pk-see]').first().click();
  await page.waitForSelector('canvas');
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  // 見たあとは、知らせは出ない
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-predict]');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('[data-pick-news]').count(), 0, '見た結果の知らせが、また出る');
  say(`${width}px: 予想して閉じても、あとで卵の画面に結果の知らせ → あなたの予想 → 結果のレース（D329）`);
  assert.deepEqual(errors, [], '画面のエラー（毎時の予想レース）');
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
  const browser = await launchBrowser();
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
  // 卵を割って1戦（今夜の番組と通知のボタンは D227 で外した）
  await hatchAndRun(page, 'ツウチ');
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  // 結果のあとは次の出走前（D208）。今日のカモへ戻る
  await page.waitForSelector('[data-start]', { state: 'attached', timeout: 15_000 });
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
  // つながらなくても、しまっておいた画面が開き、「つながっていません」と再読み込みのボタンが出る（D207。おかわりの卵はやめた）
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-offline]', { timeout: 15_000 });
  assert.match((await page.textContent('[data-offline]')) ?? '', /つながっていません/, 'つながらないときの知らせが出ない');
  assert.equal(await page.locator('[data-reload]').count(), 1, '再読み込みのボタンがない');
  await noOverflow(page, `つながらないとき（${width}px）`);
  await ctx.setOffline(false);
  say(`${width}px: PWA（manifest・アイコン・Service Worker・通知のボタン・つながらなくても開いて知らせる）`);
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
  // E2E_ONLY=hourly は、毎時の予想レース（D217）だけ
  // E2E_ONLY=tactics は、作戦6つ（D234）だけ
  const tacticsOnly = process.env.E2E_ONLY === 'tactics';
  // E2E_ONLY=kamocup は、KAMO CUP の出走権とダイアログ（D227・D257）だけ
  const kamocupOnly = process.env.E2E_ONLY === 'kamocup';
  const hourlyOnly = process.env.E2E_ONLY === 'hourly' || tacticsOnly || kamocupOnly;
  if (!hourlyOnly) {
    await wideFlow();
    await pwaFlow(390);
    await pwaFlow(320);
  }
  if (!pwaOnly && !hourlyOnly && process.env.E2E_ONLY !== 'cup' && process.env.E2E_ONLY !== 'watch') {
    await play(390);
    await play(320);
    // 実績が解除されるかはカモの成績しだい（2羽とも勝てずに引退すると出ない）。出なかった回は、確かめられなかったことを書いておく
    if (achSheets === 0) say('（この回は実績が解除されず、実績解除の知らせのシートは確かめられなかった）');
    // 区切りの広告は、未勝利を脱出したあとの「次のレースへ」でだけ出る（1羽に1回まで）。出るかはカモの成績しだいなので、通しで1回は見る
    if (adBreaks.length === 0) say('（この回は2羽とも未勝利を脱出せず、区切りの広告は確かめられなかった）');
    for (const h of adBreaks) assert.match(h, /勝ち上がり|デビュー勝ち/, `勝ち上がりのあと以外で広告が出た: ${h}`);
    say(`区切りの広告: ${adBreaks.length} 回（${[...new Set(adBreaks)].join('・')}のあと）`);
    await versus(390);
    await versus(320);
    await loginUi(390);
    await loginUi(320);
  }
  if (!pwaOnly && !hourlyOnly && process.env.E2E_ONLY !== 'watch') {
    await cupFlow(390, 10);
    await cupFlow(320, 6);
  }
  if (!pwaOnly && !hourlyOnly && process.env.E2E_ONLY !== 'watch') {
    // どこでやめているかの人数（D099）: 2人が卵を割り、2戦目に出て、引退し、着地ページから遊んだ
    {
      const rep = (await (await fetch(`${BASE}/api/admin/kamo/counts?days=30`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as {
        counts: Record<string, number>;
        bySource: Record<string, { open: number; hatch: number }>;
      }[];
      // 来た元のしるし（D320）: ?via=itch で開いた人が卵を割った
      const itch = rep.reduce((a, d) => a + (d.bySource.via_itch?.hatch ?? 0), 0);
      assert.ok(itch >= 1, '?via=itch から来て卵を割った人が数えられていない');
      say(`来た元のしるし: itch から卵を割った ${itch} 人`);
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
  // 毎時の予想レースと、新しい KAMO CUP（D227）は時計を日ごとに進めるので、日ごとの人数を数えたあとに
  if (!pwaOnly) {
    if (!tacticsOnly && !kamocupOnly) {
      await hourlyFlow(390);
      await hourlyFlow(320);
    }
    if (!hourlyOnly || kamocupOnly) {
      await kamoCupFlow(390);
      await kamoCupFlow(320);
    }
    if (!hourlyOnly || tacticsOnly) {
      await tactics6Flow(390);
      await tactics6Flow(320);
      await firstScreenFlow(390);
      await firstScreenFlow(320);
      await paceFlow(390);
      await paceFlow(320);
      await retireRiskFlow(390);
      await retireRiskFlow(320);
      await roomFlow(390);
      await roomFlow(320);
    }
  }
  say('完了');
} catch (e) {
  failed = true;
  process.stderr.write(`${(e as Error).stack}\n`);
} finally {
  server.kill();
  process.exit(failed ? 1 : 0);
}
