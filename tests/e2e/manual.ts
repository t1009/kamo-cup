/**
 * e2e で、出走前の「自分で選ぶ」（かんたんな出走前。D314）を開く。
 */
import type { Page } from 'playwright';

/** 出走前で「自分で選ぶ」を押して、レース・調教・エサの欄を開く（D314。もう開いていれば何もしない）。 */
export async function openManual(page: Page): Promise<void> {
  const b = await page.$('[data-manual]:visible');
  if (!b) return;
  await b.click();
  // レースが選べるときはレースの札が、1つだけのときは調教の札が出る
  await page.waitForSelector('[data-o]:visible, [data-t]:visible');
}
