/**
 * 次の日も来る理由の e2e（D387）: 途中でやめる人に「明日、このカモの卵が巣に入る」と伝え、次の日の卵の画面のいちばん上に、だれが残した卵かを出す。
 * 画面の説明の ON/OFF（D230）も、戻ってきた人の卵の画面で確かめる（kamo-flow.ts から分けた）。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { answerQuiz, sayGoodbye } from './farewell.ts';
import { hatch } from './first-visit.ts';
import { BASE, launchBrowser, menuClick, noOverflow, runFrom, say, toNextMorning } from './kit.ts';
import { toCards } from './plan19.ts';

/** 見本の画像を撮る（置き場所の E2E_SHOTS を渡したときだけ）。 */
async function shot(page: Page, name: string): Promise<void> {
  const width = page.viewportSize()?.width ?? 0;
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${width}.png`, fullPage: true });
}

/** レースをとばして結果の画面へ。「明日の卵」の1行が lines 個あるか確かめる。 */
async function toLine(page: Page, lines: number): Promise<void> {
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  assert.equal(await page.locator('[data-tomorrow-line]').count(), lines, '結果の「明日の卵」の1行の数がちがう');
}

/** 1戦だけ走って、2戦目の結果まで（ここでやめる人のまね）。 */
async function quitAfterTwo(page: Page): Promise<void> {
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await hatch(page);
  await page.fill('[data-name]', 'オヤガモ');
  await page.click('[data-go]');
  await page.click('[data-auto]', { timeout: 20_000 });
  await toLine(page, 0);
  await toCards(page);
  await page.click('[data-plan="win"]');
  await runFrom(page, 'middle');
  // 1戦目の結果には足さない（はじめての人の画面を増やさない）。2戦目の結果から、やめても明日の卵が届くことを伝える
  await toLine(page, 1);
  assert.match((await page.textContent('[data-tomorrow-line]')) ?? '', /明日の0時にオヤガモの卵が巣に入ります/);
  await shot(page, 'quit-result');
}

/**
 * 途中でやめた人の、次の朝（D387）: 引退と読み当てではなく、やめたカモが残した卵から始まる。時計が巣の卵の日（版25から）まで進んだあとに流す。昨日のカモは1行で、読み当てはしたい人だけがそこから。
 */
export async function quitMorningFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await quitAfterTwo(page);
  await toNextMorning();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]', { timeout: 30_000 });
  // だれが残した卵かを、「卵を割る」のボタンより上に出す
  await page.waitForFunction(() => (document.querySelector('[data-egg-child]')?.textContent ?? '').includes('オヤガモが残した'));
  const child = (await page.locator('[data-egg-child]').boundingBox())!;
  const button = (await page.locator('[data-crack]').boundingBox())!;
  assert.ok(child.y < button.y, 'だれが残した卵かが、「卵を割る」のボタンより下にある');
  await shot(page, 'child-egg');
  assert.match((await page.textContent('[data-yesterday]')) ?? '', /昨日のオヤガモは2戦で引退/, '昨日のカモの引退が、1行で出ない');
  // 引退させずに寝ても、そのカモが今日の相手に出ることを言う（D466）
  assert.match((await page.textContent('[data-wait]')) ?? '', /昨日のオヤガモが、.+で待っている/, '途中でやめた次の朝に、昨日のカモが待っていると出ない');
  await noOverflow(page, `残した卵の朝（${width}px）`);
  // 開き直しても、読み当てはまだできる
  await page.reload();
  await page.click('[data-read-later]', { timeout: 30_000 });
  await sayGoodbye(page, width);
  await answerQuiz(page, width);
  await page.click('[data-home]', { timeout: 30_000 });
  // 答えたら、今日の卵へ。もう昨日のカモの1行は出ない
  await page.waitForSelector('[data-egg]');
  assert.equal(await page.locator('[data-yesterday]').count(), 0, '読み当てをしたのに、昨日のカモの1行が残っている');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 途中でやめた人の次の朝は、そのカモが残した卵から始まる。読み当ては、あとからできる（D387）`);
}

/** 画面の説明（D230）: はじめは ON で、画面ごとに「ここで何をするか」を1行。上の帯のボタンで OFF にでき、開き直しても覚えている。 */
export async function guideToggle(page: Page): Promise<void> {
  assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'true', '画面の説明のボタンが ON でない');
  assert.ok(await page.locator('[data-guide]').first().isVisible(), '卵の画面に説明がない');
  await menuClick(page, '[data-guide-toggle]');
  assert.equal(await page.locator('[data-guide]:visible').count(), 0, '説明を OFF にしても消えない');
  await page.reload();
  await page.waitForSelector('[data-egg]');
  assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'false', '説明の OFF を、開き直すと忘れる');
  await menuClick(page, '[data-guide-toggle]');
  assert.ok(await page.locator('[data-guide]').first().isVisible(), '説明を ON に戻しても出ない');
}
