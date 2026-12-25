/**
 * クラスごとの距離と、大逃げが残る条件の○×（D390）の e2e: 版14の日は、未勝利戦の札が 60m か 120m。大逃げを選んだときだけ、条件の○×が3つ出る。
 */
import assert from 'node:assert/strict';
import { CLASS_COURSES_RULES, rulesFrom } from '../../src/core/duckrules.ts';
import { BASE, addClock, jstDay, launchBrowser, noOverflow, say } from './kit.ts';
import { openManual } from './manual.ts';

/** 大逃げが残る条件の数。 */
const OONIGE_CHECKS = 3;
/** 着順のわけの行の数（D392）。 */
const WHY_ROWS = 3;

/** 版14の日の2戦目（1戦目は API で走る）を、大逃げで走る。 */
export async function class14Flow(width: number): Promise<void> {
  const from = Date.parse(`${rulesFrom(CLASS_COURSES_RULES)}T10:00:00+09:00`);
  const now = await addClock(0);
  if (now < from) await addClock(from - now);
  const week = jstDay(await addClock(0));
  const pid = (0x3_90_00_00 + width).toString(16).padStart(32, '0');
  const headers = { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' };
  const post = (path: string, body: unknown): Promise<Response> => fetch(`${BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  await post('/api/kamo/season/slot', { kind: 'free' });
  const first = await post('/api/kamo/season/turn', { week, name: 'キョリ', turn: { option: 0, training: 'rest', food: 'cider' } });
  assert.equal(first.status, 200, '版14の日の1戦目を走れない');
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' });
  await context.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-run]', { timeout: 20_000 });
  await page.waitForSelector('[data-start]', { state: 'attached' });
  await openManual(page);
  // 1戦目に勝っていれば上のクラス（120・180m）、そうでなければ未勝利戦（60・120m）
  const maiden = ((await page.textContent('main')) ?? '').includes('2戦目　未勝利戦');
  for (const text of await page.locator('.race-opt').allTextContents())
    assert.match(text, maiden ? /\D(?:60|120)m/ : /\D(?:120|180)m/, `版14の日のレースの札の距離がちがう: ${text}`);
  if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
  await page.click('[data-t="run"]');
  await page.click('[data-t-ok]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  await page.click('[data-f="pan"]');
  await page.click('[data-f-ok]');
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
  // ○×は、大逃げを選んだときだけ
  await page.click('[data-tac="jizai"]');
  await page.waitForSelector('[data-tac="jizai"][aria-pressed="true"]');
  assert.equal(await page.locator('[data-oonige]').count(), 0, '大逃げを選んでいないのに、条件の○×が出ている');
  await page.click('[data-tac="oonige"]');
  await page.waitForSelector('[data-oonige]');
  assert.equal(await page.locator('[data-oonige] li').count(), OONIGE_CHECKS);
  await noOverflow(page, `大逃げの○×（${String(width)}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/class14-pre-${String(width)}.png`, fullPage: true });
  await page.click('[data-start]');
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  if (process.env.E2E_SHOTS) {
    await page.waitForFunction(() => document.querySelectorAll('[data-talk] .line').length > 2, null, { timeout: 30_000 });
    await page.screenshot({ path: `${process.env.E2E_SHOTS}/class14-race-${String(width)}.png` });
  }
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  // 着順のわけ（D392）: 力・調子・作戦の3行と、まとめの1行
  assert.equal(await page.locator('[data-reason] [data-why]').count(), WHY_ROWS, '結果の画面に「着順のわけ」の3行がない');
  assert.match((await page.textContent('[data-reason] h2')) ?? '', /\d着のわけ/);
  assert.notEqual(((await page.textContent('[data-why-sum]')) ?? '').trim(), '', '「着順のわけ」のまとめがない');
  await noOverflow(page, `版14の日の結果（${String(width)}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/class14-result-${String(width)}.png`, fullPage: true });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 版14の日は、${maiden ? '未勝利戦が60mと120m' : '上のクラスが120mと180m'}で、大逃げを選ぶと残る条件の○×が3つ出る（D390）`);
}
