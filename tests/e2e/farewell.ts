/**
 * 引退のあとの流れの e2e（D459）: 「引退式へ」→ お別れの場面 → 読み当て → 答え合わせ → 引退カード。
 * 前は「引退式へ」の次が読み当てで、「お別れのつもりで押したら、テストが始まった」。
 */
import type { Page } from 'playwright';
import assert from 'node:assert/strict';
import { noOverflow } from './kit.ts';

/** お別れの場面を見て（とばすと、肩書きと思い出まで一気に出る）、読み当てへ。 */
export async function sayGoodbye(page: Page, width: number): Promise<void> {
  await page.waitForSelector('[data-ending]', { timeout: 30_000 });
  await noOverflow(page, `お別れ（${String(width)}px）`);
  // 絵をタップすると、待たずに次の思い出へ（D460）
  await page.waitForSelector('[data-e-line] p');
  const first = (await page.textContent('[data-e-line]')) ?? '';
  await page.click('[data-stage]');
  assert.notEqual(await page.textContent('[data-e-line]'), first, 'お別れの絵をタップしても、次の思い出へ進まない');
  await page.click('[data-end-skip]');
  assert.match((await page.textContent('[data-e-thanks]')) ?? '', /おつかれさま/, 'お別れに「おつかれさま」がない');
  assert.ok((await page.textContent('[data-e-stamp]'))?.includes('肩書き'), 'お別れに肩書きのハンコがない');
  assert.match((await page.textContent('.end-last')) ?? '', /\d戦/, 'お別れの結びに、戦績がない');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/farewell-${String(width)}.png` });
  await page.click('[data-end-next]');
}

/** 読み当てに答えて、答え合わせを最後まで出し、引退カードへ。 */
export async function answerQuiz(page: Page, width: number): Promise<void> {
  await page.waitForSelector('[data-qs]');
  await noOverflow(page, `読み当て（${String(width)}px）`);
  await page.click('[data-qs="swim"]');
  await page.click('[data-qw="ame"]');
  await page.locator('[data-qt]').first().click();
  await page.click('[data-answer]');
  await page.waitForSelector('[data-answers]');
  await noOverflow(page, `答え合わせ（${String(width)}px）`);
  await page.click('[data-end-skip]');
  assert.match((await page.textContent('.end-hits')) ?? '', /3問中 [0-3]問 当たり/, '答え合わせに、当たった数がない');
  await page.click('[data-end-next]');
  await page.waitForSelector('.card-png', { timeout: 60_000 });
}
