/**
 * レースの画面が、画面の高さにちょうど入ること（D446）の e2e の部品: 絵が空いている分だけ高い・「結果へ」まで見える・題はレースの名前。小さいスマホで、引退の予告が「走る」に隠れないこと。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { VIEW_H } from '../../src/web/duck/race-view.ts';

/** 小さいスマホの高さ（px）。 */
export const SMALL_SCREEN = 568;
/** 絵の1ドット（px）。 */
const DOT = 2;
/** 羽数の多いレースで、ボタンの下に残ってよい高さ（px）。 */
const SPARE = 40;

/** 下に知らせの帯（つながらない・新しい版）が出ても、「結果へ」が帯に隠れない。 */
async function clearOfNotice(page: Page): Promise<void> {
  const [skip, bar] = await page.evaluate(() => {
    const notice = document.createElement('div');
    notice.className = 'net-bar offline';
    notice.textContent = 'つながりません';
    document.body.append(notice);
    const edges = [document.querySelector('[data-skip]')!.getBoundingClientRect().bottom, notice.getBoundingClientRect().top];
    notice.remove();
    return edges;
  });
  assert.ok(skip! <= bar!, `「結果へ」が、下の知らせの帯に隠れる: ${String(skip)} > ${String(bar)}`);
}

/** レースが始まったところで呼ぶ。many は、羽数が多いレース（絵を画面いっぱいまで高くできる）か。 */
export async function raceFits(page: Page, many: boolean): Promise<void> {
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  const screen = page.viewportSize()!.height;
  const [picture, skip] = await Promise.all(['[data-canvas]', '[data-skip]'].map((x) => page.locator(x).boundingBox()));
  const bottom = skip!.y + skip!.height;
  assert.ok(bottom <= screen, `「結果へ」が画面の下に出る: ${String(bottom)} > ${String(screen)}`);
  assert.ok(picture!.height >= VIEW_H * DOT, `レースの絵が、前より低い: ${String(picture!.height)}`);
  if (many) assert.ok(bottom >= screen - SPARE, `レースの画面の下が空いている: ${String(screen - bottom)}px`);
  assert.ok(((await page.textContent('.bar-title')) ?? '').length > 0, 'レース中の上の帯に、レースの名前がない');
  await clearOfNotice(page);
}

/** 引退の予告が「走る」のすぐ上に、隠れずに見えている。 */
export async function warnShown(page: Page): Promise<void> {
  const [warn, go] = await Promise.all(['[data-sides] [data-final]', '[data-race-go]'].map((x) => page.locator(x).boundingBox()));
  assert.ok(warn && go, '引退の予告か「走る」がない');
  assert.ok(warn.y >= 0 && warn.y + warn.height <= go.y, `引退の予告が「走る」に隠れる: ${String(warn.y + warn.height)} > ${String(go.y)}`);
  assert.ok(go.y + go.height <= page.viewportSize()!.height, '「走る」が画面の外にある');
}
