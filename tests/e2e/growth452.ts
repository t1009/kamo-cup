/**
 * 成長の型（D452）の e2e: 3戦目の結果で1回だけ知らせ、そのあとの出走前では、札のすぐ下にいつも出る。
 */
import assert from 'node:assert/strict';
import type { Browser } from 'playwright';
import { retireRisk } from '../../src/core/duckrace.ts';
import { noOverflow, runFrom, say } from './kit.ts';
import { find, openCards, shot } from './open-cards.ts';
import { toCards } from './plan19.ts';

/** 3戦目の前まで。 */
const RACES = 2;

/** 2戦走ったカモ（次の1戦では引退しない）で、3戦目を走る → 結果の知らせ → 4戦目の札の下の1行。 */
export async function growthFlow(browser: Browser, day: string, width: number): Promise<void> {
  const { page, errors } = await openCards(browser, day, await find(day, 0x4_52_00_00 + width, RACES, (career) => retireRisk(career) === null), width);
  assert.equal(await page.locator('[data-growth]').count(), 0, '3戦走る前に、成長の型が出ている');
  await page.click('[data-plan="win"]');
  await page.waitForSelector('[data-side-board]', { timeout: 30_000 });
  await runFrom(page, 'middle');
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  assert.equal(await page.locator('[data-growth-news]').count(), 1, '3戦目の結果に、成長の型の知らせがない');
  await noOverflow(page, `成長の型の知らせ（${String(width)}px）`);
  await shot(page, 'growth-news', width);
  await toCards(page);
  const cards = (await page.locator('[data-plans]').boundingBox())!;
  const line = (await page.locator('[data-growth]').boundingBox())!;
  const status = (await page.locator('[data-notes] .status-strip').first().boundingBox())!;
  assert.ok(line.y >= cards.y + cards.height && line.y < status.y, '成長の型が、札のすぐ下にない');
  await noOverflow(page, `成長の型の1行（${String(width)}px）`);
  await shot(page, 'growth-cards', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
  say(`- ${String(width)}px: 3戦目の結果で成長の型を知らせ、次の札の下にも出る（D452）`);
}
