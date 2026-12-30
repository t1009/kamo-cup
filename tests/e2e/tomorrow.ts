/**
 * 次の日も来る理由の e2e（D387）: 引退したあとに「明日、このカモの子の卵が届く」と伝え、次の日の卵の画面のいちばん上に、だれの子かを出す。
 * 画面の説明の ON/OFF（D230）も、戻ってきた人の卵の画面で確かめる（kamo-flow.ts から分けた）。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { hatch } from './first-visit.ts';
import { BASE, launchBrowser, menuClick, noOverflow, say, toNextMorning } from './kit.ts';

/** 見本の画像を撮る（置き場所の E2E_SHOTS を渡したときだけ）。 */
async function shot(page: Page, name: string): Promise<void> {
  const width = page.viewportSize()?.width ?? 0;
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${width}.png`, fullPage: true });
}

/** 引退したあとの画面（引退カード・今日のカモ）に、明日の卵の欄がある。 */
export async function tomorrowNotice(page: Page, where: string): Promise<void> {
  const text = (await page.textContent('[data-tomorrow]')) ?? '';
  assert.match(text, /明日の0時、.+の子の卵が届きます/, `${where}: 明日の卵の知らせがない`);
  assert.match(text, /明日も走ると、連続2日/, `${where}: 明日も走ると連続何日かがない`);
  await shot(page, `tomorrow-${where}`);
}

/** 次の日の卵の画面: 見出しのすぐ下・卵の上に、だれの子が生まれるかを出す。 */
export async function childEgg(page: Page): Promise<void> {
  await page.waitForFunction(() => (document.querySelector('[data-egg-child]')?.textContent ?? '').includes('の子が生まれます'));
  const child = (await page.locator('[data-egg-child]').boundingBox())!;
  const button = (await page.locator('[data-crack]').boundingBox())!;
  assert.ok(child.y < button.y, 'だれの子かが、「卵を割る」のボタンより下にある');
  await shot(page, 'child-egg');
}

/** 1戦だけ走って、2戦目の結果まで（ここでやめる人のまね）。 */
async function quitAfterTwo(page: Page): Promise<void> {
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await hatch(page);
  await page.fill('[data-name]', 'オヤガモ');
  await page.click('[data-go]');
  for (let race = 1; race <= 2; race++) {
    await page.click('[data-auto]', { timeout: 20_000 });
    await page.click('[data-skip]', { timeout: 30_000 });
    await page.waitForSelector('[data-next]', { timeout: 15_000 });
    // 1戦目の結果には足さない（はじめての人の画面を増やさない）。2戦目の結果から、やめても明日の卵が届くことを伝える
    assert.equal(await page.locator('[data-tomorrow-line]').count(), race === 1 ? 0 : 1, `${race}戦目の結果の「明日の卵」の1行がちがう`);
    if (race === 1) {
      await page.click('[data-next]');
      // デビュー勝ちのときだけ、「勝ち上がり」の画面が間に入る
      await page.waitForSelector('[data-auto]:visible, [data-go]:visible', { timeout: 20_000 });
      if (await page.isVisible('[data-go]')) await page.click('[data-go]');
    }
  }
  assert.match((await page.textContent('[data-tomorrow-line]')) ?? '', /オヤガモの子の卵が届きます/);
  await shot(page, 'quit-result');
}

/**
 * 途中でやめた人の、次の朝（D387）: 引退と読み当てではなく、子の卵から始まる。昨日のカモは1行で、読み当てはしたい人だけがそこから。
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
  await childEgg(page);
  assert.match((await page.textContent('[data-egg-child]')) ?? '', /オヤガモの子/);
  assert.match((await page.textContent('[data-yesterday]')) ?? '', /昨日のオヤガモは2戦で引退/, '昨日のカモの引退が、1行で出ない');
  await noOverflow(page, `子の卵の朝（${width}px）`);
  // 開き直しても、読み当てはまだできる
  await page.reload();
  await page.click('[data-read-later]', { timeout: 30_000 });
  await page.click('[data-qs="run"]');
  await page.click('[data-qw="hare"]');
  await page.locator('[data-qt]').first().click();
  await page.click('[data-answer]');
  await page.click('[data-end-skip]', { timeout: 10_000 }).catch(() => null);
  await page.click('[data-end-next]', { timeout: 30_000 });
  await page.click('[data-home]', { timeout: 30_000 });
  // 答えたら、今日の卵へ。もう昨日のカモの1行は出ない
  await page.waitForSelector('[data-egg]');
  assert.equal(await page.locator('[data-yesterday]').count(), 0, '読み当てをしたのに、昨日のカモの1行が残っている');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: 途中でやめた人の次の朝は、子の卵から始まる。読み当ては、あとからできる（D387）`);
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
