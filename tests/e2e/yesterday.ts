/**
 * 昨日のカモ（D466）の e2e: 引退した日に「明日の重賞で待っている」、次の日の卵の画面・重賞の札・出走表・結果に、昨日のカモが出る。こえたら、もう出ない。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { call, raise, run, SEARCH_MAX, type Found } from './favorite20.ts';
import { addClock, BASE, jstDay, launchBrowser, noOverflow, runFrom, say, toNextMorning } from './kit.ts';

/** 走らせるカモの名前（favorite20.ts の run と同じ）。 */
const NAME = 'ゴール丸';
/** 重賞のクラスの番号。 */
const GRADED = 2;

/** 1日目は重賞まで行って引退し、2日目も重賞まで来る人を探す。 */
async function find(days: readonly [string, string], from: number): Promise<{ first: Found; second: Found }> {
  for (let k = 0; k < SEARCH_MAX; k++) {
    const pid = (from + k).toString(16).padStart(32, '0');
    const first = await raise(pid, days[0], () => false);
    if (first.career.peak !== GRADED) continue;
    const second = await raise(pid, days[1], (c) => c.stage === 'junkessho');
    if (second.career.stage === 'junkessho') return { first, second };
  }
  throw new Error('条件に合う人が見つからない');
}

/** 札の画面を開いて、昨日のカモの1行があるかを見る。 */
async function openCards(page: Page): Promise<boolean> {
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-run]', { timeout: 20_000 });
  await page.waitForSelector('[data-plans]', { timeout: 20_000 });
  return (await page.locator('[data-yesterday-duck]').count()) > 0;
}

/** 引退した日から、次の日の重賞で会うまで。 */
export async function yesterdayFlow(width: number): Promise<void> {
  await toNextMorning();
  const day = jstDay(await addClock(0));
  const nextDay = jstDay(Date.parse(`${day}T12:00:00+09:00`) + 86_400_000);
  const { first, second } = await find([day, nextDay], 0x4_66_00_00 + width * 100_000);
  await run(first, day);
  const quiz = { section: 'run', weather: 'hare', trait: 'majime' };
  await call(first.pid, '/api/kamo/run', { date: day, eggNo: 0, name: NAME, turns: first.turns, quiz });

  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' });
  await context.addCookies([{ name: 'kc_pid', value: first.pid, url: BASE }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  const shot = async (name: string): Promise<void> => {
    await noOverflow(page, `昨日のカモ ${name}（${String(width)}px）`);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/yesterday-${name}-${String(width)}.png`, fullPage: true });
  };
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-wait]', { timeout: 20_000 });
  assert.match((await page.textContent('[data-wait]')) ?? '', new RegExp(`明日の重賞で、${NAME}が待っている`, 'u'));
  await shot('retired');

  await toNextMorning();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]', { timeout: 20_000 });
  assert.match((await page.textContent('[data-wait]')) ?? '', new RegExp(`昨日の${NAME}が、重賞で待っている`, 'u'));
  await shot('egg');

  // 卵の画面は、ひとりでに昨日のカモの卵を選ぶ。探したとおりに走れるように、ふつうの卵に戻す
  await page.goto('about:blank');
  await call(first.pid, '/api/kamo/season/nest', { egg: null });
  await run(second, nextDay);
  assert.ok(await openCards(page), '重賞の札に、昨日のカモの1行がない');
  assert.equal(await page.textContent('[data-plan="win"] [data-yesterday-duck]'), `昨日の${NAME}が出る`);
  await shot('cards');
  await page.click('[data-plan="win"]');
  await page.waitForSelector('[data-sides]', { timeout: 30_000 });
  await page.click('[data-entries] > summary');
  const row = page.locator('table.entries tr:has([data-yesterday-tag])');
  assert.equal(await row.count(), 1, '出走表に「昨日のカモ」がちょうど1羽いない');
  assert.match((await row.textContent()) ?? '', /あなたが育てたカモ/u);
  await shot('field');
  await runFrom(page, 'middle');
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  const news = page.locator('[data-yesterday-news]');
  const told = (await news.count()) > 0 ? ((await news.textContent()) ?? '') : '';
  await shot('result');
  const passed = told.includes('をこえた！');
  const { yesterday, finished } = (await call(first.pid, '/api/kamo/season')) as { yesterday: { name: string } | null; finished: boolean };
  assert.ok(finished || /をこえた！|まで、あと|同じタイム/u.test(told), `結果に、昨日のカモとの勝ち負けがない: ${told}`);
  assert.equal(yesterday === null, passed, 'こえたのに、まだ待っている（または、とどかないのに消えた）');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 昨日のカモが、次の日の卵の画面・重賞の札・出走表・結果に出る（${passed ? 'こえた' : 'とどかなかった'}。D466）`);
}
