/**
 * 引退のあとの流れの e2e（D459）: 「引退式へ」→ お別れの場面 → 読み当て（1問ずつ。押すと、その場で答え。D461）→ 引退カード。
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

/** 読み当ての1問に答えて、その場で答えが出るのを確かめ、押して次へ。答えは少しするとひとりでに消えるので、押す・読む・次へを、画面の中で一度にする（混んだパソコンで、押す前に次の問いへ変わって落ちた）。 */
export async function answerOne(page: Page, row: string, width: number): Promise<void> {
  await page.waitForSelector(row);
  await noOverflow(page, `読み当て ${row}（${String(width)}px）`);
  const seen = await page
    .locator(row)
    .first()
    .evaluate((button: HTMLElement) => {
      button.click();
      const say = document.querySelector<HTMLElement>('[data-quiz-next]');
      const root = document.documentElement;
      const answer = { text: say?.textContent ?? '', marked: document.querySelectorAll('.quiz-row.ok').length, over: root.scrollWidth - globalThis.innerWidth };
      say?.click();
      return answer;
    });
  assert.match(seen.text, /読めた！|ほんとうは、/, '読み当てで押しても、その場で答えが出ない');
  assert.ok(seen.marked > 0, '読み当ての答えに、しるしがつかない');
  assert.ok(seen.over <= 0, `読み当ての答え ${row}（${String(width)}px）: 横にはみ出しています`);
}

/** 読み当てに3つとも答えて、引退カードへ。 */
export async function answerQuiz(page: Page, width: number): Promise<void> {
  for (const row of ['[data-qs="swim"]', '[data-qw="ame"]', '[data-qt]']) await answerOne(page, row, width);
  await page.waitForSelector('[data-answers]');
  await noOverflow(page, `読み当てのまとめ（${String(width)}px）`);
  assert.match((await page.textContent('.end-hits')) ?? '', /3問中 [0-3]問 当たり/, '読み当てのまとめに、当たった数がない');
  await page.click('[data-end-next]');
  await page.waitForSelector('.card-png', { timeout: 60_000 });
}
