/**
 * 500m の KAMO CUP（D389）の e2e の部品: 版13の日へ進める・出走前の札・結果のタイム（カモらしい速さの時計）。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { rulesFrom } from '../../src/core/duckrules.ts';
import { addClock, jstDay, noOverflow, toNextMorning } from './kit.ts';
import { totalsVisible } from './race-clock.ts';

/** 500m の3コースが始まる決まりの版。 */
const CUP500_RULES = 13;

/** KAMO CUP の通し（kamoCupFlow）を試す日: そこへの進め方と、その日だけの確かめ。 */
export interface CupDay {
  go: () => Promise<void>;
  card?: (page: Page, width: number) => Promise<void>;
  result?: (page: Page, width: number) => Promise<void>;
}

/** 版13の日の朝10時より前なら、そこへ時計を進める（前へは戻さない）。 */
async function toCup500Day(): Promise<void> {
  const from = Date.parse(`${rulesFrom(CUP500_RULES)}T10:00:00+09:00`);
  const now = await addClock(0);
  if (now < from) await addClock(from - now);
  assert.ok(jstDay(await addClock(0)) >= rulesFrom(CUP500_RULES));
}

/** 出走前: レースの札が3コースのどれかの 500m。 */
async function cup500Card(page: Page, width: number): Promise<void> {
  assert.match((await page.textContent('.race-opt')) ?? '', /(あかつき|ひなた|ゆうなぎ)コース\s*500m/, 'KAMO CUP の札が 500m のコースでない');
  await noOverflow(page, `500m の KAMO CUP の出走前（${String(width)}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup500-card-${String(width)}.png`, fullPage: true });
}

/** 結果: 合計のタイムが「1:31.2」の形で、着順どおりに並び、表が画面からはみ出さない。 */
async function cup500Result(page: Page, width: number): Promise<void> {
  await page.locator('.splits-box').evaluate((element) => element.setAttribute('open', ''));
  const totals = (await page.locator('table.splits tr td.total').allTextContents()).map((text) => text.trim()).filter((text) => /\d/.test(text));
  assert.equal(totals.length, 10, `合計のタイムが10羽ぶんない: ${totals.join('・')}`);
  for (const text of totals) assert.match(text, /^[12]:[0-5]\d\.\d$/, `合計のタイムが「1:31.2」の形でない: ${text}`);
  assert.deepEqual(
    totals,
    totals.toSorted((a, b) => a.localeCompare(b)),
    '合計のタイムが着順どおりでない',
  );
  if (process.env.E2E_SHOTS) await page.locator('.splits-box').screenshot({ path: `${process.env.E2E_SHOTS}/cup500-splits-${String(width)}.png` });
  await totalsVisible(page, width);
  await noOverflow(page, `500m の KAMO CUP の区間タイム（${String(width)}px）`);
}

/** いつもの日（次の日の朝へ進めるだけ）。 */
export const USUAL_DAY: CupDay = { go: toNextMorning };
/** 500m の3コースの日（版13）。 */
export const CUP500: CupDay = { go: toCup500Day, card: cup500Card, result: cup500Result };
