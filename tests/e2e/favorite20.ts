/**
 * 今日の強敵（版20。D399）の e2e: 前の日に G1 を勝ったカモが、次の日の G1 の札・出走表・結果に「今日の強敵」として出る。
 */
import assert from 'node:assert/strict';
import { newCareer, type Career } from '../../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { kamoKey } from '../../src/server/kamo.ts';
import { planPick } from './picks.ts';
import { numbersShown } from './race-clock.ts';
import { addClock, BASE, jstDay, launchBrowser, noOverflow, runFrom, say, toNextMorning } from './kit.ts';

/** カモを探す数の上限。 */
export const SEARCH_MAX = 5000;

/** 探したカモと、そこまでの手順。 */
export interface Found {
  pid: string;
  turns: TurnChoice[];
}

/** その人のその日のカモを、「勝ちにいく」だけで、stop になるまで走らせる。 */
export async function raise(pid: string, date: string, stop: (c: Career) => boolean): Promise<Found & { career: Career }> {
  const key = await kamoKey('e2e', pid);
  let career: Career = { ...newCareer(date, key), name: 'ゴール丸' };
  const turns: TurnChoice[] = [];
  while (!stop(career) && career.stage !== 'retired') {
    const turn = planPick(career, key);
    turns.push(turn);
    career = playTurn(career, key, turn).career;
  }
  return { pid, turns, career };
}

/** 「勝ちにいく」だけで走って、stop になったところで ok のカモ。 */
async function find(date: string, from: number, stop: (c: Career) => boolean, ok: (c: Career) => boolean): Promise<Found> {
  for (let k = 0; k < SEARCH_MAX; k++) {
    const { career, ...found } = await raise((from + k).toString(16).padStart(32, '0'), date, stop);
    if (ok(career)) return found;
  }
  throw new Error('条件に合うカモが見つからない');
}

/** G1 のクラスにいるか。 */
const isG1 = (c: Career): boolean => c.stage === 'kessho';

/** その人として、API を呼ぶ。 */
export async function call(pid: string, path: string, body?: unknown): Promise<unknown> {
  const init = body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) };
  const response = await fetch(`${BASE}${path}`, { ...init, headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' } });
  assert.ok(response.ok, `${path}: ${String(response.status)} ${await response.clone().text()}`);
  return response.json();
}

/** 見つけた手順で走っておく。 */
export async function run({ pid, turns }: Found, week: string): Promise<void> {
  for (const turn of turns) {
    await call(pid, '/api/kamo/season/slot', { kind: 'free' });
    await call(pid, '/api/kamo/season/turn', { week, name: 'ゴール丸', turn });
  }
}

/** 前の日に G1 を勝って引退 → 次の日の G1 に、強敵として出る。 */
export async function favoriteFlow(width: number): Promise<void> {
  await toNextMorning();
  const day = jstDay(await addClock(0));
  const from = 0x3_99_00_00 + width * 100_000;
  const champion = await find(
    day,
    from,
    () => false,
    (c) => c.races.some((race) => race.stage === 'kessho' && race.place === 1),
  );
  await run(champion, day);
  await call(champion.pid, '/api/kamo/run', {
    date: day,
    eggNo: 0,
    name: 'ゴール丸',
    turns: champion.turns,
    quiz: { section: 'run', weather: 'hare', trait: 'majime' },
  });
  await toNextMorning();
  const today = jstDay(await addClock(0));
  const me = await find(today, from + SEARCH_MAX, isG1, isG1);
  await run(me, today);
  const { names } = (await call(me.pid, '/api/kamo/favorites')) as { names: string[] };
  assert.ok(names.length > 0, '前の日に G1 を勝ったカモがいるのに、今日の強敵がいない');

  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' });
  await context.addCookies([{ name: 'kc_pid', value: me.pid, url: BASE }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  const shot = async (name: string): Promise<void> => {
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${String(width)}.png`, fullPage: true });
  };
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-run]', { timeout: 20_000 });
  const line = page.locator('[data-plan="up"] [data-favorites]');
  await page.waitForFunction((name) => document.querySelector('[data-favorites]')?.textContent.includes(name), names[0]!, { timeout: 20_000 });
  assert.equal(await line.textContent(), `強敵：${names.join('・')}`);
  await noOverflow(page, `今日の強敵の札（${String(width)}px）`);
  await shot('favorite-card');
  await page.click('[data-plan="up"]');
  await page.waitForSelector('[data-sides]', { timeout: 30_000 });
  await page.click('[data-entries] > summary');
  const rows = await page.locator('table.entries tr').allTextContents();
  for (const name of names)
    assert.ok(
      rows.some((text) => text.includes(name)),
      `出走表に、強敵の${name}がいない`,
    );
  // 「本命」の札は、一番人気（◎）のカモだけ（D407）
  const tagged = page.locator('table.entries tr:has([data-favorite])');
  const topRow = (
    await page
      .locator('table.entries tr')
      .filter({ has: page.locator('.mark :is([aria-label="◎"], [title="◎"])') })
      .allTextContents()
  )[0];
  assert.ok(topRow, '一番人気（◎）の行がない');
  const expected = names.some((name) => topRow.includes(name)) ? 1 : 0;
  assert.equal(await tagged.count(), expected, '「本命」の札の数が、一番人気の強敵の数と合わない');
  if (expected) assert.equal((await tagged.allTextContents())[0], topRow, '一番人気でないカモに「本命」の札がある');
  await noOverflow(page, `今日の強敵の出走表（${String(width)}px）`);
  await shot('favorite-field');
  await runFrom(page, 'middle');
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  assert.match((await page.textContent('.result-hero')) ?? '', /強敵 .+(?:に先着！|には、とどかなかった)/, '結果に、強敵との勝ち負けがない');
  await noOverflow(page, `今日の強敵の結果（${String(width)}px）`);
  await shot('favorite-result');
  await numbersShown(page);
  await page.evaluate(() => document.body.classList.add('big'));
  await numbersShown(page);
  await shot('favorite-result-big');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 前に G1 を勝ったカモが、G1 の札・出走表・結果に「今日の強敵」として出る（D399）`);
}
