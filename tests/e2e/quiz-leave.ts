/**
 * 読み当ての途中で離れたときの e2e（D461）: 1問ごとに答えが出るので、答えを見てから離れても、やり直せず、自分でさせた引退も取り消せない。もどると次の問いから。
 */
import type { Page, Route } from 'playwright';
import assert from 'node:assert/strict';
import { answerOne, sayGoodbye } from './farewell.ts';
import { hatch } from './first-visit.ts';
import { BASE, launchBrowser, say } from './kit.ts';

/** 今日のカモの画面が「もう走れない・引退式へ」になっていて、押すと（お別れをくり返さずに）その問いから始まる。 */
async function backTo(page: Page, row: string): Promise<void> {
  await page.click('[data-quiz]', { timeout: 30_000 });
  await page.waitForSelector(row);
  assert.equal(await page.locator('[data-ending]').count(), 0, '読み当ての続きなのに、お別れをくり返した');
}

/** 1戦走って、自分で引退させ、1問ごとに画面を離れて、もどる（「引退させる」のある版の日に、時計を進めてから呼ぶ）。 */
export async function leaveQuizFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]', { timeout: 30_000 });
  await hatch(page);
  await page.fill('[data-name]', 'ツヅキ');
  await page.click('[data-go]');
  await page.click('[data-auto]', { timeout: 20_000 });
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-retire]', { timeout: 30_000 });
  await page.click('[data-yes]');
  await sayGoodbye(page, width);
  // 1問目の答えを見て、上のロゴでトップへ: もう走れず、2問目から
  await answerOne(page, '[data-qs="swim"]', width);
  await page.click('[data-logo-home]');
  await page.waitForSelector('.season-box', { timeout: 30_000 });
  assert.equal(await page.locator('[data-run], [data-retire]').count(), 0, '答えを見たあとで、引退を取り消して走れる');
  await backTo(page, '[data-qw="ame"]');
  // 2問目の答えを見て、開き直す: 3問目から
  await answerOne(page, '[data-qw="ame"]', width);
  await page.reload();
  await backTo(page, '[data-qt]');
  // 3問目: ロゴを押して、ホームを待っているあいだは答えられない（D463）
  const held: Route[] = [];
  await page.route('**/api/kamo/season', (route) => {
    held.push(route);
  });
  await page.click('[data-logo-home]');
  await page.waitForSelector('#app[inert] [data-qt]');
  for (const route of held) await route.continue();
  await page.unroute('**/api/kamo/season');
  await backTo(page, '[data-qt]');
  // 答えても記録を送れない → ホームで走れず、「引退式へ」で、まとめから送りなおす
  await page.route('**/api/kamo/run', (route) => route.abort());
  await answerOne(page, '[data-qt]', width);
  await page.click('[data-logo-home]');
  await page.waitForSelector('.season-box', { timeout: 30_000 });
  await page.unroute('**/api/kamo/run');
  assert.equal(await page.locator('[data-run], [data-retire]').count(), 0, '記録を送れなかったら、引退を取り消して走れる');
  await backTo(page, '[data-answers]');
  await page.click('[data-end-next]');
  await page.waitForSelector('.card-png', { timeout: 60_000 });
  assert.match((await page.textContent('[data-saved]')) ?? '', /カードの番号 \d+/, '続きから答えた引退が、サーバーに記録されていない');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 読み当ての途中で離れても、次の問いから。引退は取り消せない（D461）`);
}
