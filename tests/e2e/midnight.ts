/**
 * 開いたまま0時をまたいだ人の e2e（D464）: 前の日の日付のまま卵を割ると、出走のときに「今日の卵ではありません」と断られていた。
 * あわせて、自分で引退させたカモのカードの見出しと、シェアのリンクから来て遊びはじめた人の「戻る」も確かめる。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { answerQuiz, sayGoodbye } from './farewell.ts';
import { hatch } from './first-visit.ts';
import { addClock, BASE, launchBrowser, runFrom, say, toNextMorning } from './kit.ts';

/** 画面を開いて、起きたエラーをためる。 */
async function openPage(width: number): Promise<{ page: Page; done: () => Promise<void> }> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  const done = async (): Promise<void> => {
    assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
    await browser.close();
  };
  return { page, done };
}

/** 卵を割って名前をつけ、「1戦目へ」を押す。 */
async function hatchNamed(page: Page, name: string): Promise<void> {
  await page.waitForSelector('[data-egg]', { timeout: 30_000 });
  await hatch(page);
  await page.fill('[data-name]', name);
  await page.click('[data-go]');
}

/** 出走して、結果まで飛ばす。 */
async function raceOnce(page: Page): Promise<void> {
  await page.click('[data-auto]', { timeout: 20_000 });
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
}

/** 画面の時計を、サーバーの時計に合わせる（ほかのテストがサーバーの日付を進めているので、このパソコンの日付とはちがう）。 */
async function matchClock(page: Page): Promise<void> {
  await page.clock.setSystemTime(await addClock(0));
}

/** サーバーと画面の時計を、次の日の朝へ進める。 */
async function sleep(page: Page): Promise<void> {
  await toNextMorning();
  await matchClock(page);
}

/** 夜に開いた卵の画面のまま次の朝に戻る → 今日の卵に替わり、そのまま走れる。走ったあと、また日をまたいで「出走！」→ 断られて止まらず、新しい卵へ。 */
export async function midnightFlow(width: number): Promise<void> {
  const { page, done } = await openPage(width);
  await matchClock(page);
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]', { timeout: 30_000 });
  await sleep(page);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('[data-day-turned]', { timeout: 10_000 });
  await hatchNamed(page, 'ヨアケ');
  await raceOnce(page);
  await page.click('[data-next]');
  // デビュー勝ちのときだけ、「勝ち上がり」の画面が間に入る
  await page.waitForSelector('[data-plan]:visible, [data-go]:visible', { timeout: 20_000 });
  if (await page.isVisible('[data-go]')) await page.click('[data-go]');
  await page.click('[data-plan="win"]');
  await page.waitForSelector('[data-race-go]', { timeout: 30_000 });
  await sleep(page);
  await runFrom(page, 'middle');
  await page.waitForSelector('[data-yesterday]', { timeout: 30_000 });
  await hatchNamed(page, 'ツギノヒ');
  await raceOnce(page);
  await done();
  say(`${String(width)}px: 開いたまま0時をまたいでも、今日の卵に替わって走れる（D464）`);
}

/** 自分で引退させて、そのまま読み当てまで答える → 画面のカードの見出しが、サーバーの記録と同じ（「未勝利戦まで」ではなく「未勝利のまま引退」）。 */
export async function retireHeadFlow(width: number): Promise<void> {
  const { page, done } = await openPage(width);
  await page.goto(`${BASE}/duck.html`);
  await hatchNamed(page, 'ヒトイキ');
  await raceOnce(page);
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-retire]', { timeout: 30_000 });
  const saved = page.waitForResponse('**/api/kamo/run');
  await page.click('[data-yes]');
  await sayGoodbye(page, width);
  await answerQuiz(page, width);
  const { id } = (await (await saved).json()) as { id: number };
  await page.waitForSelector('.card-png', { timeout: 60_000 });
  const run = (await (await fetch(`${BASE}/api/kamo/run/${String(id)}`)).json()) as { head: string };
  const shown = await page.evaluate(() => localStorage.getItem('kamo_album') ?? '');
  assert.ok(shown.includes(`"head":"${run.head}"`), `端末に残る見出しが、サーバーの「${run.head}」とちがう: ${shown.slice(0, 400)}`);
  await done();
  say(`${String(width)}px: 自分で引退させたカモの見出しが、サーバーの記録と同じ（D464）`);
}

/** シェアのリンク（挑戦状・引退カード）から来て、卵を割ったあとの「戻る」で、ゲームの外に出ない。 */
export async function inviteBackFlow(width: number): Promise<void> {
  const { page, done } = await openPage(width);
  await page.goto(`${BASE}/c/ZZZZZZ`);
  await page.click('[data-back]', { timeout: 30_000 });
  await page.waitForSelector('[data-egg]');
  await hatch(page);
  await page.waitForSelector('[data-name]');
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForSelector('[data-egg]', { timeout: 10_000 });
  assert.equal(new URL(page.url()).pathname, '/duck.html', 'シェアのリンクから遊びはじめたのに、アドレスが着地の画面のまま');
  await done();
  say(`${String(width)}px: シェアのリンクから遊びはじめた人の「戻る」は、ゲームの中で戻る（D464）`);
}
