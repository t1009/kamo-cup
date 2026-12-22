/**
 * 撮影・録画の道具で、エサの札を押せるようにする（D388）。使いどきでないエサの札は「ほかのエサも見る」の中にあるので、しまってあれば先に開く。
 */
import type { Page } from 'playwright';

/** エサ food の札の選び方（セレクター）。しまってあれば開いてから返す。 */
export async function foodChipOn(page: Page, food: string): Promise<string> {
  const chip = `[data-f="${food}"]`;
  if (!(await page.isVisible(chip)) && (await page.isVisible('[data-food-more]'))) await page.click('[data-food-more]');
  return chip;
}
