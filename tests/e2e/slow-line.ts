/**
 * 返事の遅い回線の e2e（D463）: サーバーの返事を待つあいだに続けて押しても、二重に送らず、あとから届いた返事でレースの画面が消えない。
 * 2027-01-01 に海外から来た人の記録（返事に1〜4秒。「1戦目へ」を2回押し、「出走！」のあとにホームへ戻された）をもとにした。
 */
import assert from 'node:assert/strict';
import type { Page, Route } from 'playwright';
import { hatch } from './first-visit.ts';
import { BASE, launchBrowser, menuClick, say } from './kit.ts';

/** 「出走！」から、ひとりでに走りだすまで（調教とエサのようす ＋ 0.9秒で約3秒）より長い時間（ミリ秒）。このあいだに走りださないことを見る。 */
const AUTO_GO_QUIET_MS = 5000;

/** レースの絵が止まったかを見ている、画面の描きかえの回数（約0.7秒）。 */
const STILL_FRAMES = 40;

/** その場所を、指で押すのと同じに押す（押せるようになるのを待たない）。 */
async function tapAt(page: Page, selector: string): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** そのアドレスへの返事を止める。返す関数を呼ぶと、止めていた分を通して、もとにもどす。 */
async function stall(page: Page, url: string): Promise<{ held: Route[]; resume: () => Promise<void> }> {
  const held: Route[] = [];
  await page.route(url, (route) => {
    held.push(route);
  });
  const resume = async (): Promise<void> => {
    // 先に通す（止めるものが1つもなくなると、Playwright が残りを自分で通してしまう）
    for (const route of held) await route.continue();
    await page.unroute(url);
  };
  return { held, resume };
}

/** 押したところが「準備中…」になるのを待つ。 */
const waiting = (page: Page, selector: string) => page.locator(selector, { hasText: '準備中…' }).waitFor({ timeout: 5000 });

/** 出走の知らせは届いたのに、返事だけが途中で消えた: もう一度送らず（1戦を二重に使わず）、そのレースを見せる。 */
async function lostReply(page: Page): Promise<void> {
  let turns = 0;
  await page.route('**/api/kamo/season/turn', async (route) => {
    turns += 1;
    await route.fetch();
    await route.abort();
  });
  await page.click('[data-auto]');
  await page.waitForSelector('[data-skip]', { timeout: 15_000 });
  assert.equal(turns, 1, '出走の知らせを二重に送る');
  await page.unroute('**/api/kamo/season/turn');
}

/** レースの途中でホームへ: 待つあいだにレースが進んで、結果の画面が割りこまない（レースの絵が止まる）。 */
async function leaveRace(page: Page): Promise<void> {
  const home = await stall(page, '**/api/kamo/season');
  await menuClick(page, '[data-logo-home]');
  await page.waitForSelector('#app[inert] [data-skip]');
  const moved = await page.evaluate(async (frames) => {
    const canvas = document.querySelector<HTMLCanvasElement>('main canvas')!;
    const first = canvas.toDataURL();
    for (let k = 0; k < frames; k++) await new Promise((done) => requestAnimationFrame(done));
    return canvas.toDataURL() !== first;
  }, STILL_FRAMES);
  assert.equal(moved, false, 'ホームへ移るあいだも、レースが進む');
  await home.resume();
  await page.waitForSelector('[data-run]');
  assert.equal(await page.locator('.strip .cell').count(), 1, '返事が消えた1戦が、戦績に1つだけ残っていない');
}

/** ホームを読めない: 今日のカモがいるのに卵を出さず、「つながっていません」を出す。「あなた」だけ読めても開き直しをくり返さず、つながったら戻る。 */
async function lostHome(page: Page): Promise<void> {
  let opened = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) opened += 1;
  });
  await page.route('**/api/kamo/season', (route) => route.fulfill({ status: 500, body: '{}' }));
  await page.click('[data-logo-home]');
  await page.waitForSelector('[data-offline]');
  await page.waitForRequest('**/api/kamo/season', { timeout: 15_000 });
  assert.equal(opened, 0, '今日のカモを読めないのに、開き直しをくり返す');
  await page.unroute('**/api/kamo/season');
  await page.waitForSelector('[data-run]', { timeout: 30_000 });
}

/** 卵を割る → 「1戦目へ」を2回 → 「今日のカモへ」のすぐあとに「出走！」 → つながらない、を通す（3枚の札の日に呼ぶ）。 */
export async function slowLineFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  const sent: string[] = [];
  page.on('request', (request) => sent.push(new URL(request.url()).pathname));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]', { timeout: 30_000 });
  await hatch(page);
  // 使えない名前なら、そのまま直せる
  await page.fill('[data-name]', '');
  await page.click('[data-go]');
  await page.locator('[data-err]', { hasText: /./ }).waitFor();
  await page.fill('[data-name]', 'マチ');
  // 「1戦目へ」を2回: 1回しか送らない
  const slot = await stall(page, '**/api/kamo/season/slot');
  await tapAt(page, '[data-go]');
  await waiting(page, '[data-go]');
  await tapAt(page, '[data-go]');
  await slot.resume();
  await page.waitForSelector('[data-auto]');
  assert.equal(slot.held.length, 1, '待つあいだに続けて押すと、出走の知らせを二重に送る');
  // 「今日のカモへ」のあとに「出走！」: 受けつけない（前は、レースの用意が始まってから、ホームに変わった）
  const home = await stall(page, '**/api/kamo/season');
  await tapAt(page, '[data-home]');
  await waiting(page, '[data-home]');
  await tapAt(page, '[data-auto]');
  await page.goBack();
  await home.resume();
  await page.waitForSelector('.season-box');
  assert.equal(home.held.length, 1, '待つあいだに「戻る」を押すと、ホームを二重に読む');
  assert.ok(!sent.includes('/api/kamo/match'), 'ホームへ移るあいだに「出走！」が押せて、レースの用意が始まる');
  // 「出走！」のすぐあとに「今日のカモへ」: ひとりでに走りだして1戦を使ったり、レースのあとからホームに変わったりしない
  await page.click('[data-run]');
  await page.waitForSelector('[data-auto]');
  const back = await stall(page, '**/api/kamo/season');
  await tapAt(page, '[data-auto]');
  await tapAt(page, '[data-home]');
  const ran = await page.waitForRequest('**/api/kamo/season/turn', { timeout: AUTO_GO_QUIET_MS }).catch(() => null);
  assert.equal(ran, null, 'ホームへ移るあいだに、ひとりでに走りだす');
  await back.resume();
  await page.waitForSelector('.season-box');
  // つながらなければ、知らせを出して、もう一度押せる
  await page.route('**/api/kamo/season/slot', (route) => route.abort());
  await page.click('[data-run]');
  await page.getByText('通信できませんでした').waitFor();
  await page.unroute('**/api/kamo/season/slot');
  await page.click('[data-run]');
  await lostReply(page);
  await leaveRace(page);
  await lostHome(page);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`返事の遅い回線で続けて押しても、二重に送らず、レースの画面が消えない（${width}px）`);
}
