/**
 * 版35（2027-01-02 の卵から）の e2e: 格上と G1 に挑んだ負けは、引退の数に入らない（D458）。
 * 6着以下のあとの札で、G1 にだけ予告が出ない → G1 で大敗しても「挑んだ負けは、6着以下の続きに数えない」。
 */
import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright';
import { bigLossRun } from '../../src/core/duckdare.ts';
import { retireRisk, type Career } from '../../src/core/duckrace.ts';
import { GRADED_WINNER_OUT_PLACE } from '../../src/core/duckretire.ts';
import { DARE_RULES } from '../../src/core/duckrules.ts';
import { g1TriesLeft } from '../../src/core/ducktries.ts';
import { noOverflow, runFrom, say } from './kit.ts';
import { cardsFit, find, openCards, shot, toRules, type Found } from './open-cards.ts';
import { play } from './tired33.ts';

/** G1 のクラスに上がったカモを探す戦目。 */
const RACES = 9;
/** 画面の幅ごとの、探しはじめる番号。 */
const WIDTHS = [
  { width: 390, from: 0x4_58_00_00_00 },
  { width: 320, from: 0x4_59_00_00_00 },
] as const;
/** どの幅でも大敗しなかったときに、ほかのカモで試す番号（人のカモが相手に入ると、着順が変わる）。 */
const MORE = [0x4_5a_00_00_00, 0x4_5b_00_00_00, 0x4_5c_00_00_00, 0x4_5d_00_00_00, 0x4_5e_00_00_00, 0x4_5f_00_00_00];

/** G1 にまだ何度か挑める、G1 のクラスのカモか。 */
const canDare = (c: Career): boolean => c.stage === 'kessho' && (g1TriesLeft(c) ?? 0) > 1;
/** 勝ちにいって6着以下になったばかりの、G1 のクラスのカモ。 */
async function stumbled(day: string, from: number): Promise<Found> {
  let rest: Found['turns'] = [];
  const found = await find(day, from, RACES, (c, key) => {
    const after = canDare(c) && retireRisk(c) === null ? play(c, key, ['win']) : null;
    rest = after?.turns ?? [];
    return after !== null && bigLossRun(after.career) === 1;
  });
  return { pid: found.pid, turns: [...found.turns, ...rest] };
}

/** 札の文字。 */
const cardText = async (page: Page, plan: string): Promise<string> => (await page.textContent(`[data-plan="${plan}"]`)) ?? '';

/** 6着以下のあと: 勝ちにいく・きたえるの札には「6着以下なら、引退」。G1 の札には出ない。 */
async function riskyCards(browser: Browser, day: string, { width, from }: (typeof WIDTHS)[number]): Promise<void> {
  const { page, errors } = await openCards(browser, day, await stumbled(day, from), width);
  for (const plan of ['win', 'drill']) assert.match(await cardText(page, plan), /6着以下なら、引退/, `${plan} の札に、予告がない`);
  assert.doesNotMatch(await cardText(page, 'up'), /引退/, 'G1 の札に、引退と書いてある');
  await cardsFit(page, width);
  await noOverflow(page, `G1 だけ予告のない札（${String(width)}px）`);
  await shot(page, 'v35-risk', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** G1 に挑んだあと: 大敗なら、続きに数えないと言う（大敗だったかを返す。人のカモが相手に入ると、前もって計算した着順から変わることがある）。 */
async function daredLoss(browser: Browser, day: string, { width, from }: { width: number; from: number }): Promise<boolean> {
  const duck = await find(day, from, RACES, (c, key) => {
    const after = canDare(c) && retireRisk(c) === null ? play(c, key, ['up'], 'jizai') : null;
    return after !== null && (after.career.races.at(-1)?.place ?? 0) >= GRADED_WINNER_OUT_PLACE && retireRisk(after.career) === null;
  });
  const { page, errors } = await openCards(browser, day, duck, width);
  await page.click('[data-plan="up"]');
  await page.waitForSelector('[data-side-board]', { timeout: 30_000 });
  await runFrom(page, 'middle');
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  const place = Number.parseInt((await page.textContent('[data-reason] h2')) ?? '', 10);
  assert.ok(place > 0, '結果の着順が読めない');
  const isBad = place >= GRADED_WINNER_OUT_PLACE;
  const risk = await page.locator('[data-next-risk]').allTextContents();
  assert.equal(risk.join('').includes('挑んだ負けは、6着以下の続きに数えない'), isBad, `${String(place)}着の結果の文: ${risk.join('')}`);
  assert.equal(await page.locator('[data-retire-note]').count(), 0, 'G1 の大敗で引退した');
  await noOverflow(page, `G1 で大敗した結果（${String(width)}px）`);
  await shot(page, 'v35-dared', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
  return isBad;
}

/** 版35の日の通し。 */
export async function dareFlow(browser: Browser): Promise<void> {
  const day = await toRules(DARE_RULES);
  let lost = false;
  for (const way of WIDTHS) {
    await riskyCards(browser, day, way);
    if (await daredLoss(browser, day, way)) lost = true;
  }
  for (const from of MORE) {
    if (lost) break;
    lost = await daredLoss(browser, day, { width: WIDTHS[0].width, from });
  }
  assert.ok(lost, 'どのカモも大敗しなかったので、数えないと言うところを確かめていない');
  say('版35: 格上と G1 に挑んだ負けは、負けの続きに数えない（D458）');
}
