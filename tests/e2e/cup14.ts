/**
 * 240m の KAMO CUP（D390）の e2e の部品: 版14の日へ進める・出走前の札・結果のタイム（カモらしい速さの時計）。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { finalName } from '../../src/core/duckracename.ts';
import { CLASS_COURSES_RULES, rulesFor, rulesFrom } from '../../src/core/duckrules.ts';
import { DERBY_CUP, isDerby } from '../../src/core/duckyoung.ts';
import { addClock, jstDay, noOverflow, toNextMorning } from './kit.ts';
import { toSec, totalsVisible } from './race-clock.ts';

/** KAMO CUP の通し（kamoCupFlow）を試す日: そこへの進め方と、その日だけの確かめ。 */
export interface CupDay {
  go: () => Promise<void>;
  /** 出走前から、レースを始めるまで。 */
  start: (page: Page) => Promise<void>;
  card?: (page: Page, width: number) => Promise<void>;
  result?: (page: Page, width: number) => Promise<void>;
}

/** その日の卵が races 戦して出走権をとったときの、最後の1戦の名前（版22の若いカモは KAMO DERBY。D402）。 */
export const cupNameOf = (day: string, races: number): string => finalName(isDerby(rulesFor(day), races) ? DERBY_CUP : 0);

/** 今日のカモの画面に、最後の1戦 cup の出走権が出ている（「まだ走る」を選んでも残る）。 */
export async function ticketShown(page: Page, cup: string): Promise<void> {
  const button = ((await page.textContent('[data-run]')) ?? '').replaceAll('\u00A0', ' ');
  assert.ok(button.includes(`${cup} に出られます`), `出走権をとったのに「${cup} に出られます」がない: ${button}`);
  assert.ok((await page.textContent('.season-box'))?.includes(`${cup} の出走権を獲得しました`), `${cup} の出走権の説明がない`);
}

/** 版14の日の朝10時より前なら、そこへ時計を進める（前へは戻さない）。 */
async function toCup14Day(): Promise<void> {
  const from = Date.parse(`${rulesFrom(CLASS_COURSES_RULES)}T10:00:00+09:00`);
  const now = await addClock(0);
  if (now < from) await addClock(from - now);
  assert.ok(jstDay(await addClock(0)) >= rulesFrom(CLASS_COURSES_RULES));
}

/** 出走前: レースの札が3コースのどれかの 240m。 */
async function cup14Card(page: Page, width: number): Promise<void> {
  assert.match((await page.textContent('.race-opt')) ?? '', /(あかつき|ひなた|ゆうなぎ)コース\s*240m/, 'KAMO CUP の札が 240m のコースでない');
  await noOverflow(page, `240m の KAMO CUP の出走前（${String(width)}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/cup14-card-${String(width)}.png`, fullPage: true });
}

/** 札 → 出走表のあとに作戦を1つ押すと、出走する（D397）。 */
async function startByCard(page: Page): Promise<void> {
  assert.match((await page.textContent('[data-plan] [data-gain]')) ?? '', /KAMO (CUP|DERBY) 優勝.*明日の卵に/s, 'KAMO CUP の札に、ごほうびが出ていない');
  await page.click('[data-plan]');
  await page.click('[data-side="middle"]', { timeout: 30_000 });
}

/** 結果: 合計のタイムが「54.6」か「1:05.0」の形で、着順どおりに並び、表が画面からはみ出さない。 */
async function cup14Result(page: Page, width: number): Promise<void> {
  await page.locator('.splits-box').evaluate((element) => element.setAttribute('open', ''));
  const totals = (await page.locator('table.splits tr td.total').allTextContents()).map((text) => text.trim()).filter((text) => /\d/.test(text));
  assert.equal(totals.length, 10, `合計のタイムが10羽ぶんない: ${totals.join('・')}`);
  for (const text of totals) assert.match(text, /^(?:1:[0-5]\d|[3-5]\d)\.\d$/, `合計のタイムが「54.6」か「1:05.0」の形でない: ${text}`);
  assert.deepEqual(
    totals,
    totals.toSorted((a, b) => toSec(a) - toSec(b)),
    '合計のタイムが着順どおりでない',
  );
  if (process.env.E2E_SHOTS) await page.locator('.splits-box').screenshot({ path: `${process.env.E2E_SHOTS}/cup14-splits-${String(width)}.png` });
  await totalsVisible(page, width);
  await noOverflow(page, `240m の KAMO CUP の区間タイム（${String(width)}px）`);
}

/** いつもの日（次の日の朝へ進めるだけ）。 */
export const USUAL_DAY: CupDay = { go: toNextMorning, start: (page) => page.click('[data-auto]') };
/** 240m の3コースの日（版14）。 */
export const CUP14: CupDay = { go: toCup14Day, start: startByCard, card: cup14Card, result: cup14Result };
