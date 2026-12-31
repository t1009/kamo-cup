/**
 * 版34（2027-01-02 の卵から）の e2e: G1 に挑めるのは3回まで（D455）。帯の「あと3回」→ 挑んだあとの「あと2回」と次のコース → 3回目の札は「最後の G1」→ 走ったら引退か、最後の1戦だけ。
 */
import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright';
import { retireRisk, type Career, type Tactic } from '../../src/core/duckrace.ts';
import { TRIES_RULES } from '../../src/core/duckrules.ts';
import { G1_TRIES, g1TriesLeft } from '../../src/core/ducktries.ts';
import type { TurnChoice } from '../../src/core/duckturn.ts';
import { noOverflow, runFrom, say } from './kit.ts';
import { cardsFit, find, openCards, shot, toRules, type Found } from './open-cards.ts';
import { play } from './tired33.ts';

/** G1 のクラスに上がったカモを探す戦目。 */
const RACES = 9;
/** どの着順でも引退しない、G1 のクラスのカモで、まだ G1 に挑んでいないか。 */
const isReady = (c: Career): boolean => c.stage === 'kessho' && g1TriesLeft(c) === G1_TRIES && retireRisk(c, 'kessho') === null;

/** 画面の幅ごとに、走らせるところ（同じところばかりだと、このあとの KAMO CUP の相手が、まんなかに集まりすぎる）。 */
const WAYS = [
  { width: 390, side: 'front', tactic: 'senko' },
  { width: 360, side: 'middle', tactic: 'jizai' },
  { width: 320, side: 'back', tactic: 'sashi' },
] as const;
type Way = (typeof WAYS)[number];

/** 「G1」の札で走り、結果の画面まで進む。 */
async function runG1(page: Page, side: Way['side']): Promise<void> {
  await page.click('[data-plan="up"]');
  await page.waitForSelector('[data-side-board]', { timeout: 30_000 });
  await runFrom(page, side);
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
}

/** 帯の中の目盛りまで、帯の内側に収まる（320px で「仕上げ」の目盛りがはみ出していた）。 */
async function stripFits(page: Page, width: number): Promise<void> {
  const over = await page.locator('[data-goal]').evaluate((strip) => {
    const right = strip.getBoundingClientRect().right;
    return Math.max(...[...strip.querySelectorAll('i')].map((x) => x.getBoundingClientRect().right - right));
  });
  assert.ok(over <= 0, `「G1 の挑戦」の帯から、目盛りがはみ出している（${String(width)}px）: ${String(over)}`);
}

/** はじめての G1: 帯の「あと3回」と、走ったあとの「あと2回」と次のコース。 */
async function firstTry(browser: Browser, day: string, found: Found, { width, side }: Way): Promise<void> {
  const { page, errors } = await openCards(browser, day, found, width);
  assert.equal(await page.getAttribute('[data-goal] [data-tries]', 'data-tries'), String(G1_TRIES), '帯に、残りの回数がない');
  await cardsFit(page, width);
  await stripFits(page, width);
  await noOverflow(page, `あと3回の札（${String(width)}px）`);
  await shot(page, 'v34-first', width);
  await runG1(page, side);
  assert.match((await page.textContent('[data-tries-news]')) ?? '', /あと2回.*次のコースは/s, '結果に、残りの回数と次のコースがない');
  await noOverflow(page, `あと2回の結果（${String(width)}px）`);
  await shot(page, 'v34-result', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** 3回目の G1: 札は「最後の G1」で、負けたら引退と書いてある。走ったら、引退のわけが出る（勝てば出ない）。 */
async function lastTry(browser: Browser, day: string, found: Found, { width, side }: Way): Promise<void> {
  const { page, errors } = await openCards(browser, day, found, width);
  const card = (await page.textContent('[data-plan="up"]')) ?? '';
  assert.match(card, /最後の G1/);
  assert.match(card, /勝てなければ、このレースで引退/);
  assert.doesNotMatch((await page.textContent('[data-plan="win"]')) ?? '', /引退/, 'G3 の札に、引退と書いてある');
  await cardsFit(page, width);
  await noOverflow(page, `最後の G1 の札（${String(width)}px）`);
  await shot(page, 'v34-last', width);
  await runG1(page, side);
  assert.equal(await page.locator('[data-tries-news]').count(), 0, '使いきったのに、残りの回数が出ている');
  const won = ((await page.textContent('[data-reason] h2')) ?? '').startsWith('1着');
  const note = won ? '' : await page.textContent('[data-retire-note]');
  assert.equal(note, won ? '' : 'G1 に3回挑んで勝てなかったので、このレースで引退です');
  await noOverflow(page, `最後の G1 の結果（${String(width)}px）`);
  await shot(page, 'v34-over', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** G1 に2回つづけて負けて、あと1回になったカモ（G3 では引退しない）。 */
async function lastDuck(day: string, from: number, tactic: Tactic): Promise<Found> {
  let rest: TurnChoice[] = [];
  const found = await find(day, from, RACES, (c, key) => {
    const after = isReady(c) ? play(c, key, ['up', 'up'], tactic) : null;
    rest = after?.turns ?? [];
    return after !== null && retireRisk(after.career) === null && after.career.races.every((x) => x.stage !== 'kessho' || x.place !== 1);
  });
  return { pid: found.pid, turns: [...found.turns, ...rest] };
}

/** 版34の日の通し。 */
export async function triesFlow(browser: Browser): Promise<void> {
  const day = await toRules(TRIES_RULES);
  for (const way of WAYS) {
    const { width, tactic } = way;
    await firstTry(browser, day, await find(day, 0x4_55_00_00 + width * 0x1_00_00_00, RACES, isReady), way);
    await lastTry(browser, day, await lastDuck(day, 0x4_55_80_00 + width * 0x1_00_00_00, tactic), way);
  }
  say('版34: G1 に挑めるのは3回まで。残りの回数と次のコースが出て、3回目は「最後の G1」。勝てなければ引退（D455）');
}
