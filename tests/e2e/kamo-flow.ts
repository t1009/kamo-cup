/**
 * KAMO CUP の画面の通しテスト（Playwright + Windows の Edge）。R11。
 * 今日の卵を割る → 名前 → 1戦目 → 今日のカモの画面（開き直して続き）→ その日のうちに続けて走る（D147）
 * → 読み当て → 引退カード（サーバーに記録）→ シェアの着地ページ → 遊び始める
 * → 次の日の卵、を本物の画面で通す。
 * 着せ替え（D214）: 引退のあと、お店の「着せ替え（かぶりもの）」で、pt が足りればかぶりものを買ってかぶる（足りなければ買うボタンが押せない）。
 * PWA（D148）: manifest とアイコン、Service Worker が画面を受け持つこと、つながらないときも画面が開き「つながっていません」が出ること（D207）。
 * 390px と 320px の両方で、どの画面も横にはみ出さないこと、画面のエラーが出ないことを確かめる。
 *
 * 使い方: npm run build してから npm run test:e2e
 */
import type { Page } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { kamoKey } from '../../src/server/kamo.ts';
import { side31Flows } from './side31.ts';
import { reloadOnceFlow } from './reload-once.ts';
import { assertPortFree, offlineAndBack, waitServerUp } from './back-online.ts';
import { BASE, PORT, TOKEN, addClock, jstDay, launchBrowser, menuClick, noOverflow, say, toNextMorning } from './kit.ts';
import { countsFlow } from './counts.ts';
import { answerQuiz, sayGoodbye } from './farewell.ts';
import { firstRaceMineFlow, firstScreenFlow } from './first-visit.ts';
import { openManual } from './manual.ts';
import { CUP14, cupNameOf, DERBY14, ticketShown, USUAL_DAY, type CupDay } from './cup14.ts';
import { g1Pick } from './picks.ts';
import { gapMatchesTable } from './race-clock.ts';
import { plan19Flows, toPlanDay } from './plan19.ts';
import { lifeFlows } from './life.ts';
import { checkRaceBands } from './race-bands.ts';
import { checkRetiredList } from './retired-list.ts';
import { guideToggle, quitMorningFlow } from './tomorrow.ts';
import {
  KAMO_CUP_RULES,
  careerV2,
  countsForRank,
  hasKamoCupTicket,
  kamoCupOnly,
  maidenLimit,
  newCareer,
  rulesFor,
  type Career,
} from '../../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';

// 試験の「今」を 2026-11-13（金）10:00 にそろえる
const offset = Date.parse('2026-11-13T10:00:00+09:00') - Date.now();

await assertPortFree(); // ほかの e2e が同じポートで動いていたら止める（D380）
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
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
/** アプリの中のブラウザ（X・LINE など）で、はじめに見える縦の高さ（px。上下の帯をのぞいた、スマホのおおよそ）。 */
const IN_APP_HEIGHT = 600;
/** 実績解除の知らせを押して、シートを確かめた回数（D219）。 */
let achSheets = 0;
/** 区切りの広告が出たときの、直前の画面の見出し（D223）。 */
const adBreaks: string[] = [];

/**
 * 出走前の手順（レースを選ぶ → 調教 → エサ → 作戦）をして、出走する。
 * shot を渡すと、置き場所（E2E_SHOTS）があるときだけ、出走前とレースの画面を残す（見本。リポジトリの中には書かない）。
 */
async function runOneRace(page: Page, k: number, width: number, shot?: string): Promise<void> {
  await page.waitForSelector('[data-start]', { state: 'attached' });
  let auto = false;
  await noOverflow(page, `出走前 ${k + 1}（${width}px）`);
  if (k === 0 && !shot) {
    assert.ok(await page.$('[data-status]:visible [data-mot]'), 'デビュー戦（おまかせの3タップ。2羽目は自分で選ぶ）に、いつも見える1行がない（D364）');
    await page.click('[data-auto]');
    auto = true;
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
    const bond = k === 1; // 2戦目は「ふれあう」で信頼を上げる（D196。読みメモの信頼は 0 → 次の出走前に 1）
    // どの画面でも、上の pt の帯からお店を開ける（いまの画面のまま。D219）
    if (bond && (await page.$('[data-pt-bar]:visible'))) {
      await page.click('[data-pt-bar]');
      await page.waitForSelector('dialog.sheet [data-hat-shop]');
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/shop-sheet-${width}.png` });
      await page.click('dialog.sheet [data-close]');
      assert.ok(await page.$('[data-start]'), 'お店のシートを閉じたら、出走前の画面でなくなった');
    }
    const fu = '[data-t="fureai"]';
    const lowOrUp = bond && ((await page.textContent('[data-train-hint]'))!.includes('やる気が下がっている') || !!(await page.$('[data-o="0"] .up-tag'))); // おすすめがふれあうでないのは、やる気が下がっているときと格上挑戦の札のとき（D363。通しのカモは毎回ちがう）
    if (bond) assert.ok(await page.$(`${fu}${lowOrUp ? '' : '[data-tag="おすすめ"]'} [data-trust="0"]`), 'ふれあうのおすすめ・ハートがない（D363）');
    if (k === 3) assert.ok(await page.$(`body:has(${fu} [data-trust="1"]) [data-status] [aria-label="信頼 1/3"]`), 'ふれあったのに信頼が 1 にならない');
    await page.click(`[data-t="${bond ? 'fureai' : ['run', 'swim', 'fly', 'rest'][k % 4]}"]`);
    // 押しただけでは決まらない（間違えても選び直せる。D219）。「〇〇で決める」で決まる
    assert.equal(await page.locator('[data-feel-train] .feel-mark').count(), 0, '調教の札を押しただけで決まってしまう');
    assert.match((await page.textContent('[data-train-tip]')) ?? '', /：./, '調教の札を押したのに、効き目の1行が出ない（D360）');
    assert.match(await page.innerHTML('[data-train-hint]'), /<b>おすすめ<\/b>/, 'レースを選んだのに、調教のおすすめと理由が出ない（D362）');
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
    if (k === 0) assert.equal(await page.locator('details.paddock:visible').count(), 0, 'デビュー戦に出走表の「見かた」が出ている（D187）');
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
            w.kamoAdSeen?.((document.querySelector('.hero-line') ?? document.querySelector('[role="heading"][aria-level="1"]'))?.textContent ?? '');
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
  // アプリの中のブラウザ（X・LINE。縦が600pxほど）でも、卵と「卵を割る」のボタンがはじめから見える（D279・D386）
  const eggBottom = await page.evaluate<number>("document.querySelector('[data-crack]').getBoundingClientRect().bottom + window.scrollY");
  assert.ok(eggBottom <= IN_APP_HEIGHT, `卵の画面（${width}px）: 「卵を割る」が縦${IN_APP_HEIGHT}pxに入らない（${Math.round(eggBottom)}px）`);
  // 言葉の切りかえは、上の帯の1つだけ（D279。タイトルの下の「日本語｜English」と重なっていた）。English を押すと英語、日本語を押すと戻る
  assert.equal(await page.locator('[data-lang-set]').count(), 0, '卵の画面に言葉の切りかえが2つある');
  await page.click('[data-lang-top]');
  await page.waitForSelector('[data-egg]');
  await page.waitForFunction("document.documentElement.lang === 'en' && document.body.textContent.includes('Crack the egg')");
  await page.click('[data-lang-top]');
  await page.waitForSelector('[data-egg]');
  await page.waitForFunction("document.documentElement.lang === 'ja' && document.body.textContent.includes('卵を割る')");
  // BGM と効果音は、べつべつのボタンで入れたり切ったりする。はじめは両方切ってあり、押すと入り、開き直しても覚えている（D195）
  if ((await page.getAttribute('[data-bgm]', 'aria-pressed')) !== 'false' || (await page.getAttribute('[data-se]', 'aria-pressed')) !== 'false')
    throw new Error('音のボタンが、はじめから入っている');
  await menuClick(page, '[data-se]');
  if ((await page.getAttribute('[data-se]', 'aria-pressed')) !== 'true') throw new Error('効果音のボタンを押しても入らない');
  if ((await page.getAttribute('[data-bgm]', 'aria-pressed')) !== 'false') throw new Error('効果音を押したら BGM まで入った');
  await page.reload();
  await page.waitForSelector('[data-egg]');
  if ((await page.getAttribute('[data-se]', 'aria-pressed')) !== 'true') throw new Error('効果音を入れたことを、開き直すと忘れる');
  await menuClick(page, '[data-se]');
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
  await gapMatchesTable(page);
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

  // その日のうちに続けて走る（D147）
  let races = 1;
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
    // お別れの場面（D459）。戦績・肩書き・思い出が出て、読み当てへ
    if (await page.$('[data-ending]')) {
      await sayGoodbye(page, width);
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
    if (await page.$('[data-run]')) {
      await page.click('[data-run]');
      await runOneRace(page, races++, width);
      await page.click('[data-next]');
      continue;
    }
    assert.fail('走れる1戦がないのに、今日のカモが終わらない');
  }
  // 版2（D204）は1日の上限がなく、成長の型の戦数（15戦まで）で衰えきって引退する
  assert.ok(races <= 16, `1日に${races}戦も走れてしまう`);
  say(`${width}px: その日のうちに ${races} 戦`);
  await answerQuiz(page, width);
  await noOverflow(page, `引退カード（${width}px）`);
  const saved = (await page.textContent('[data-saved]')) ?? '';
  const no = /カードの番号 (\d+)/.exec(saved)?.[1];
  assert.ok(no, `サーバーに記録されていない: ${saved}`);
  say(`${width}px: 引退してサーバーに記録（No.${no}）`);
  // 実績解除の知らせは押せる。押すと、その実績のくわしいシート（D219）。解除されるかはカモの成績しだい（勝てずに引退すると出ない）なので、
  // 出たときに確かめて数え、通しの終わりで少なくとも1回は確かめたことを見る
  const toast = await page.waitForSelector('[data-ach-toast]', { timeout: 15_000 }).catch(() => null);
  if (toast) {
    assert.equal(await page.locator('[data-ach-slot] [data-ach-toast]').count(), 1, '実績解除の知らせが、カードの下に出ていない');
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
  await checkRetiredList(page, no, () => noOverflow(page, `引退したカモの一覧（${width}px）`));
  await page.waitForSelector('.season-box');
  say(`${width}px: 最近引退したカモ（みんなの引退カード。D329）と、賞金ランキング（D426）`);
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
    await sayGoodbye(page, width);
    await answerQuiz(page, width);
    assert.match((await page.textContent('[data-saved]')) ?? '', /カードの番号 \d+/, '2羽目の引退がサーバーに記録されていない');
    assert.equal(await page.locator('[data-next-egg]').count(), 1, '2羽目の引退カードに「次の卵を割る」がない');
  }

  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.season-box');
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

  // 次の日: 戻ってきた人の卵の画面
  await toNextMorning();
  await page.goto(`${BASE}/duck.html`);
  // 戻ってきた人の卵の画面（D325。14羽遊んだ人が、次の日の0時すぎに開いて割らずに帰った）: 割ると連続が続くことを出す
  await page.waitForSelector('[data-egg]');
  await guideToggle(page);
  const eggHint = (await page.textContent('[data-crack]')) ?? '';
  assert.match(eggHint, /割ると連続\d+日/, `卵の下に「割ると連続〇日」がない（${eggHint}）`);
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
  say(`${width}px: 次の日も、新しい卵から1戦`);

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
  await page.waitForSelector('[data-auto]', { timeout: 20_000 });
  const appW = await page.evaluate(() => document.querySelector('#app')!.getBoundingClientRect().width);
  assert.ok(appW >= 700, `広い画面なのに、画面の幅が広がらない（${appW}px）`);
  await page.click('[data-auto]');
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

/**
 * KAMO CUP は、出走権をとったカモの最後の1戦（D227）: 版3の日に、G1 を勝つ手順をサーバーに送っておき（手順は core で探す）、
 * 画面で「次のレースへ」→ 出るかを聞くダイアログ（D257）→「まだ走る」ならいつもの札（出走権は残る）→ もどって「KAMO CUP に出る」
 * → 出走前の見出し「KAMO CUP（最後の1戦）」と10羽の出走表 → 出走 → 結果 → 引退（読み当て）。
 * @param day 試す日への進め方と、その日だけの確かめ（3コースの日は CUP14 と DERBY14。D390）
 */
async function kamoCupFlow(width: number, day: CupDay = USUAL_DAY): Promise<void> {
  await day.go();
  while (rulesFor(jstDay(await addClock(0))) < KAMO_CUP_RULES) await toNextMorning();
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
    if (hasKamoCupTicket(c) && !kamoCupOnly(c) && [undefined, cupNameOf(week, turns.length)].includes(day.final)) found = { pid, turns };
  }
  assert.ok(found, 'KAMO CUP の出走権をとるカモが見つからない');
  const cup = cupNameOf(week, found.turns.length);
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
  await ticketShown(page, cup);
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
  assert.doesNotMatch((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', /KAMO (CUP|DERBY)/, '「まだ走る」なのに KAMO CUP の出走前になった');
  assert.ok((await page.locator('[data-o]').count()) > 1, '「まだ走る」なのに、いつもの札が選べない');
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
  await ticketShown(page, cup);
  await page.click('[data-run]');
  await page.waitForSelector('[data-cup-ask]');
  await page.click('[data-cup-go]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  assert.match((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', new RegExp(`${cup}（引退レース）`));
  assert.equal(await page.locator('[data-o]').count(), 1, 'KAMO CUP に出るのに、ほかの札もある');
  // KAMO CUP は SG（D264）: レースの札の格は「SG」
  assert.equal((await page.textContent('.race-opt .tag.grade'))?.trim(), 'SG', 'KAMO CUP のレースの札が SG でない');
  await day.card?.(page, width);
  await day.start(page);
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await day.result?.(page, width);
  assert.match((await page.textContent('[data-next]')) ?? '', /引退式へ/, 'KAMO CUP のあとに引退にならない');
  assert.match((await page.textContent('[role="heading"][aria-level="1"]')) ?? '', new RegExp(`^${cup} 結果`), 'KAMO CUP の結果の見出しに格がついている');
  await noOverflow(page, `KAMO CUP の結果（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/kamocup-result-${width}.png`, fullPage: true });
  // 引退のわけは、結果で言う（優勝した日は、見出しが祝うので出さない。D459）。お別れの場面では、くり返さない
  const why = page.locator('[data-retire-note]');
  if ((await why.count()) > 0) assert.match((await why.textContent()) ?? '', new RegExp(`^${cup} を走ったので、これで引退です`), '結果に、引退のわけがない');
  else assert.match((await page.textContent('body')) ?? '', /優勝/, '優勝していないのに、引退のわけがない');
  await page.click('[data-next]');
  await sayGoodbye(page, width);
  await page.waitForSelector('[data-qs]');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: ${cup} の出走権 → 出るかを聞く（まだ走る → もどって出る。D257）→ ${cup}（引退レース）→ 引退（D227）`);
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
 * 引退の予告（D238）: 未勝利戦の最後の1戦の前に、ホームと出走前の画面に「勝てなければ、引退」が出る。
 */
async function retireRiskFlow(width: number): Promise<void> {
  while (rulesFor(jstDay(await addClock(0))) < KAMO_CUP_RULES) await toNextMorning();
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
  assert.match((await page.textContent('[data-retire-risk]')) ?? '', /勝てなければ、引退/, 'ホームに引退の予告がない');
  await page.click('[data-run]');
  await page.waitForSelector('[data-start]', { state: 'attached' });
  assert.match((await page.textContent('[data-retire-risk]')) ?? '', /勝てなければ、引退/, '出走前の画面に引退の予告がない');
  await noOverflow(page, `引退の予告（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/retire-risk-${width}.png` });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 未勝利戦の最後の1戦の前に「勝てなければ、引退」（D238）`);
}

/**
 * レースのペース（D327）: 版8の日（11/27 から）の2戦目の出走前に、作戦の欄の「予想ペース」。作戦を変えると予想ペースも変わりうる。走ったあとの「着順のわけ」に、流れ（ペース）。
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
  assert.match((await page.textContent('[data-f="aona"] .fx .up')) ?? '', /伸/, '走りこみのあと、青菜の札に「伸」が上がる印がない');
  assert.match((await page.textContent('[data-food-fit]')) ?? '', /走りこみに合うエサ：青菜（調教の伸び 40%UP）/, '調教に合うエサの1行がない');
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/food-fit-${width}.png` });
  await page.click('[data-f="aona"]');
  await page.click('[data-f-ok]');
  // あげたあとに、エサ → 調教の伸びのつながりを1行で
  await page.waitForSelector('[data-feel-food] .feel-mark', { timeout: 10_000 });
  assert.match((await page.textContent('[data-feel-food]')) ?? '', /青菜と走りこみがそろって、調教の伸び 40%UP/, 'エサをあげたあとに、伸びの1行がない');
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
  // 実況は、絵のすぐ下の帯に大きく1行（D419。持ち主の「字幕が邪魔」「下の実況履歴要るんですか？」。前は D332 の履歴の欄）
  await page.waitForFunction(() => document.querySelectorAll('[data-caption] .line').length === 1, null, { timeout: 30_000 });
  await checkRaceBands(page);
  await noOverflow(page, `実況の欄（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/talk-${width}.png` });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  assert.match((await page.textContent('main')) ?? '', /スローペース|ハイペース|ふつうの流れ/, '走ったあとにペースがない');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 版8の日は、作戦の欄に予想ペース・走ったあとにペースのふりかえり（D327）`);
}

/**
 * 作戦を6つに（D234）: 版3の日の2戦目の出走前に、作戦のボタンが6つ（大逃げ〜追い込み）並び、選べて、はみ出さない。
 */
async function tactics6Flow(width: number): Promise<void> {
  while (rulesFor(jstDay(await addClock(0))) < KAMO_CUP_RULES) await toNextMorning();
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
  // エサの札は、いつもの3つと使いどきのとくべつなエサ（多くて2つ）だけ。押せない札は出さない（D388）。どんぐり・木の実（D242）は「ほかのエサも見る」から
  assert.ok((await page.locator('[data-f]:visible').count()) <= 5, '使わないエサの札が並んでいる');
  assert.equal(await page.locator('[data-f]:visible:disabled').count(), 0, '押せないエサの札が出ている');
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/food-shown-${width}.png` });
  await page.click('[data-food-more]');
  for (const f of ['donguri', 'kinomi']) assert.ok(await page.isVisible(`[data-f="${f}"]`), `${f} の札がない`);
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/food4-${width}.png` });
  await page.click('[data-f="donguri"]');
  await page.click('[data-f-ok]');
  if (process.env.E2E_SHOTS) {
    await page.waitForTimeout(600);
    await page.locator('[data-stage]').screenshot({ path: `${process.env.E2E_SHOTS}/food4-eat-${width}.png` });
  }
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
  const labels = await page.$$eval('[data-tac]', (bs) => bs.map((b) => b.getAttribute('data-tac')));
  assert.deepEqual(labels, ['oonige', 'nige', 'senko', 'jizai', 'sashi', 'oikomi'], '版3の日の作戦のボタンが6つでない');
  // 出走表のどのカモにも戦績（〇戦〇勝。まだ走っていなければ「初出走」。D240・D405）
  const recs = await page.$$eval('table.entries tr', (rows) => rows.map((r) => r.querySelector('[data-rec]')?.textContent ?? ''));
  assert.ok(recs.length >= 6 && recs.every((t) => /^(?:\d+戦\d+勝|初出走)$/.test(t)), `出走表に戦績がない: ${recs.join(',')}`);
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
  await menuClick(page, '[data-logo-home]');
  await page.waitForSelector('[data-run]');
  assert.equal(await page.locator('[data-start]').count(), 0, 'ロゴを押しても出走前の画面のまま');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 版3の日は作戦が6つ（大逃げ・逃げ・先行・自在・差し・追い込み。D234）`);
}

/** PWA（D148）: manifest・アイコン・Service Worker・つながらないときに開く画面。 */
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
  // 卵を割って1戦
  await hatchAndRun(page, 'ツウチ');
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  // 結果のあとは次の出走前（D208）。今日のカモへ戻る
  await page.waitForSelector('[data-start]', { state: 'attached', timeout: 15_000 });
  await page.click('[data-home]');
  await page.waitForSelector('.season-box');
  await offlineAndBack(ctx, page, width); // つながらないときの知らせ（D207）と、つながったら戻る（D380）
  say(`${width}px: PWA（manifest・アイコン・Service Worker・つながらなくても開いて知らせる・戻ったら続きへ）`);
  assert.deepEqual(errors, [], '画面のエラー（PWA）');
  await browser.close();
}

let failed = false;
try {
  await waitServerUp(server);
  const pwaOnly = process.env.E2E_ONLY === 'pwa';
  // E2E_ONLY=tactics は、作戦6つ（D234）だけ
  const tacticsOnly = process.env.E2E_ONLY === 'tactics';
  // E2E_ONLY=kamocup は、KAMO CUP の出走権とダイアログ（D227・D257）だけ
  const kamocupOnly = process.env.E2E_ONLY === 'kamocup';
  const [morning = false, planOnly = false, lifeOnly = false, sideOnly = false] = ['morning', 'plan', 'life', 'side'].map((x) => process.env.E2E_ONLY === x); // plan は、3枚の札と巣の卵（D396・D397）だけ。life は「競走ガモに生まれたら」（D430）だけ。side は、版31の作戦の盤と出来事（D434・D435）だけ
  const partOnly = tacticsOnly || kamocupOnly || morning || planOnly || lifeOnly || sideOnly;
  if (!partOnly) {
    await wideFlow();
    await pwaFlow(390);
    await pwaFlow(320);
    await reloadOnceFlow();
  }
  if (!pwaOnly && !partOnly) {
    await play(390);
    await play(320);
    // 実績が解除されるかはカモの成績しだい（2羽とも勝てずに引退すると出ない）。出なかった回は、確かめられなかったことを書いておく
    if (achSheets === 0) say('（この回は実績が解除されず、実績解除の知らせのシートは確かめられなかった）');
    // 区切りの広告は、未勝利を脱出したあとの「次のレースへ」でだけ出る（1羽に1回まで）。出るかはカモの成績しだいなので、通しで1回は見る
    if (adBreaks.length === 0) say('（この回は2羽とも未勝利を脱出せず、区切りの広告は確かめられなかった）');
    for (const h of adBreaks) assert.match(h, /勝ち上がり|デビュー勝ち|昇級/, `勝ち上がりのあと以外で広告が出た: ${h}`);
    say(`区切りの広告: ${adBreaks.length} 回（${[...new Set(adBreaks)].join('・')}のあと）`);
    await versus(390);
    await versus(320);
    await loginUi(390);
    await loginUi(320);
    await countsFlow();
  }
  // 新しい KAMO CUP（D227）は時計を日ごとに進めるので、日ごとの人数を数えたあとに
  if (!pwaOnly) {
    if (!partOnly || kamocupOnly) {
      await kamoCupFlow(390);
      await kamoCupFlow(320);
    }
    if (!partOnly || tacticsOnly) {
      await tactics6Flow(390);
      await tactics6Flow(320);
      await firstScreenFlow(390);
      await firstScreenFlow(320);
      await firstRaceMineFlow(390);
      await paceFlow(390);
      await paceFlow(320);
      await retireRiskFlow(390);
      await retireRiskFlow(320);
      await roomFlow(390);
      await roomFlow(320);
    }
    if (!partOnly || lifeOnly) await lifeFlows();
    if (!partOnly || planOnly) await plan19Flows();
    if (!partOnly || sideOnly) await side31Flows();
    if (!partOnly || kamocupOnly || sideOnly) await kamoCupFlow(320, CUP14); // 通しと side では時計が進んでいて版31（320m）。版30までの 240m は E2E_ONLY=kamocup だけで見る
    if (!partOnly || kamocupOnly || sideOnly) await kamoCupFlow(390, DERBY14);
    // 途中でやめた人の次の朝は、巣の卵のある日（版25から）まで時計が進んだあとに（morning だけのときは、札の日まで進めてから）
    if (!partOnly || morning) {
      await toPlanDay();
      await quitMorningFlow(390);
      await quitMorningFlow(320);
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
