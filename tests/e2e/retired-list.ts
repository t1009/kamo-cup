/**
 * みんなの引退したカモの画面（新しい順の引退カード。D329）と、賞金ランキング（D426）の流れ。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

/**
 * 新しい順の一覧 → 賞金ランキング → 新しい順 → 卵の画面、と切りかえる。
 * @param no 引退カードの番号（いま引退した自分のカモ）
 * @param noOverflow 画面から横にはみ出していないかを確かめる
 */
export async function checkRetiredList(page: Page, no: string | undefined, noOverflow: () => Promise<void>): Promise<void> {
  const mine = `[href="/k/${String(no)}"]`;
  const shots = process.env.E2E_SHOTS;
  const width = page.viewportSize()?.width ?? 0;
  /** 撮るときだけ、画面ぜんぶの写真を残す。 */
  const shoot = async (name: string): Promise<void> => {
    if (shots) await page.screenshot({ path: `${shots}/${name}-${String(width)}.png`, fullPage: true });
  };

  await page.waitForSelector(`.recent-card${mine}`);
  assert.match((await page.textContent('main')) ?? '', /最近引退したカモ/);
  await noOverflow();
  await shoot('recent-cards');

  await page.click('[data-order="prize"]');
  await page.waitForSelector('.prize-list');
  assert.equal(await page.getAttribute('[data-order="prize"]', 'aria-pressed'), 'true');
  const rows = await page.locator('.prize-row').evaluateAll((list) =>
    list.map((row) => ({
      rank: Number(row.querySelector('.hall-rank')?.textContent),
      prize: Number(row.querySelector('.prize-pt')?.textContent.replaceAll(/\D/g, '')),
    })),
  );
  assert.ok(rows.length > 0, '賞金ランキングが空');
  assert.equal(rows[0]!.rank, 1);
  assert.deepEqual(
    rows.map((x) => x.prize),
    rows.map((x) => x.prize).toSorted((a, b) => b - a),
    '賞金の多い順でない',
  );
  assert.match((await page.textContent(`.prize-row${mine}`)) ?? '', /あなたのカモ/);
  await noOverflow();
  await shoot('prize-ranking');

  await page.click('[data-order="recent"]');
  await page.waitForSelector(`.recent-card${mine}`);
  await page.click('[data-back]');
}
