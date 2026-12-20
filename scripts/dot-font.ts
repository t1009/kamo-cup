/**
 * 撮影・録画の道具で、ゲームの画面がドット風の字になるまで待つ（D382）。
 * フォントは最初の画面を出したあとに src/web/duck/fonts.ts が読み込むので、ページを開いた直後の document.fonts.ready では、端末の字のまま撮れてしまう。
 */
import type { Page } from 'playwright';

/** フォントの CSS の link が足されて読み終わり、DotGothic16 が読み込まれるまで待つ。 */
export async function waitDotFont(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const link = document.querySelector<HTMLLinkElement>('link[href*="fonts.googleapis.com/css2"]');
    return link?.sheet !== null && link?.sheet !== undefined;
  });
  await page.evaluate(async () => {
    await document.fonts.load('16px "DotGothic16"', 'カモの卵');
    await document.fonts.ready;
  });
}
