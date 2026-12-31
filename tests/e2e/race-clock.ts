/**
 * レースの時計（D389）の e2e の部品: 結果の画面の「1着まで あと〇秒」と、着順と区間タイムの表の合計が、同じ時計の秒数で出る。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

/** 1分の秒数。 */
const MINUTE_SEC = 60;
/** 小数の計算の誤差として、差がずれてよい秒数。 */
const ROUND_GAP_SEC = 0.01;

/** 「1:31.2」「54.6」を秒にする。 */
export function toSec(text: string): number {
  const [head = '', tail] = text.trim().split(':', 2);
  return tail === undefined ? Number(head) : Number(head) * MINUTE_SEC + Number(tail);
}

/** 合計の列が、枠の右にはみ出さずに見える（枠の中で切れるので、画面のはみ出しの確かめでは分からない）。表を開いてから呼ぶ。 */
export async function totalsVisible(page: Page, width: number): Promise<void> {
  const over = await page.locator('.splits-box').evaluate((box) => {
    const edge = box.getBoundingClientRect().right;
    return Math.max(...[...box.querySelectorAll('td.total')].map((cell) => Math.round(cell.getBoundingClientRect().right - edge)));
  });
  assert.ok(over <= 0, `合計の列が、枠の右に ${String(over)}px はみ出して見えない（${String(width)}px）`);
}

/** 結果の数字が、開かなくても見える（D414）: 自分のタイムと、着順と区間タイムの表。 */
export async function numbersShown(page: Page): Promise<void> {
  const width = page.viewportSize()?.width ?? 0;
  assert.match((await page.textContent('.result-hero [data-time]')) ?? '', /タイム [\d:.]+秒/, '結果に、自分のタイムがない');
  assert.ok(await page.isVisible('table.splits tr.me td.total'), '着順と区間タイムの表が、たたまれている');
  await totalsVisible(page, width);
}

/** 「1着まで あと〇秒」（1着でないとき）が、表の自分の合計と1着の合計の差と同じ。 */
export async function gapMatchesTable(page: Page): Promise<void> {
  const line = (await page.textContent('.result-hero .hero-line')) ?? '';
  const behind = /あと([\d.]+)秒/.exec(line)?.[1];
  if (behind === undefined) {
    assert.ok(!line.includes('あと'), `1着との差の秒が読めない: ${line}`);
    return;
  }
  const first = toSec((await page.locator('table.splits tr:nth-child(2) td.total').textContent()) ?? '');
  const mine = toSec((await page.locator('table.splits tr.me td.total').textContent()) ?? '');
  assert.ok(
    Math.abs(Number(behind) - (mine - first)) < ROUND_GAP_SEC,
    `1着との差が、表の合計と合わない: あと ${behind}秒・表 ${String(first)} と ${String(mine)}`,
  );
}
