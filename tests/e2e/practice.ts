/**
 * 調教の突発の出来事（D388）の e2e: 版12の日の2戦目の出走前に「チャンス」が必ず出て、ボタン1つでその調教をして出走でき、結果に伸びたことが出る。
 */
import assert from 'node:assert/strict';
import { SECTION_LABEL, type Section } from '../../src/core/duckrace.ts';
import { rulesFrom } from '../../src/core/duckrules.ts';
import { class14Flow } from './class14.ts';
import { BASE, addClock, jstDay, launchBrowser, noOverflow, say } from './kit.ts';
import { openManual } from './manual.ts';

/** pid のプレイヤーとして、サーバーへ送る。 */
const postAs = (pid: string, path: string, body: unknown): Promise<Response> =>
  fetch(`${BASE}${path}`, { method: 'POST', headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** 版12の日の2戦目（1戦目は API で走る）。kind の出来事になるカモを、プレイヤーを替えながら探す。 */
async function practiceFlow(width: number, kind: 'kotsu' | 'awase'): Promise<void> {
  const from = `${rulesFrom(12)}T10:00:00+09:00`;
  await addClock(Date.parse(from) - (await addClock(0)));
  const week = jstDay(await addClock(0));
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  for (let k = 0; ; k++) {
    assert.ok(k < 20, `${kind} の出来事が起きない`);
    const pid = (0x3_88_00_00 + width * 100 + k + (kind === 'awase' ? 50 : 0)).toString(16).padStart(32, '0');
    await postAs(pid, '/api/kamo/season/slot', { kind: 'free' });
    const first = await postAs(pid, '/api/kamo/season/turn', { week, name: 'レンシュウ', turn: { option: 0, training: 'rest', food: 'cider' } });
    assert.equal(first.status, 200, '版12の日の1戦目を走れない');
    await context.clearCookies();
    await context.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
    await page.goto(`${BASE}/duck.html`);
    await page.click('[data-run]', { timeout: 20_000 });
    await page.waitForSelector('[data-practice-event]', { timeout: 20_000 });
    // 鍛えた区間があるコースが、格上の札にしかないカモはとばす。L の2戦目の札は、その日のみんなが同じ（D394）
    if ((await page.getAttribute('[data-practice-event]', 'data-practice-event')) === kind && (await page.locator('[data-practice-course]').count()) === 1)
      break;
  }
  assert.equal(await page.locator('[data-practice]').count(), kind === 'kotsu' ? 1 : 3);
  assert.match((await page.textContent('[data-practice-event]')) ?? '', kind === 'kotsu' ? /苦手.*伸びが 400%UP/s : /併せ鴨.*伸びが 150%UP/s);
  // 教わった苦手は、読みメモにも書く（D393）。押すと、鍛えた区間があるコースで走る
  const trained = SECTION_LABEL[(await page.locator('[data-practice]').first().getAttribute('data-practice')) as Section];
  if (kind === 'kotsu') assert.match((await page.textContent('[data-memo] .memo-mini')) ?? '', new RegExp(`${trained} 苦手`));
  assert.match((await page.textContent('[data-practice-course]')) ?? '', /があるコースで走ります/);
  await noOverflow(page, `突発の出来事（${width}px）`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/practice-${kind}-${width}.png` });
  await page.locator('[data-practice]').first().click();
  // 練習のようす（併せ鴨は2羽で並んで走る）が、画面の中に見える
  await page.waitForFunction(() => {
    const box = document.querySelector('[data-mini-train]:not(.hide)')?.getBoundingClientRect();
    return box !== undefined && box.top >= 0 && box.bottom <= window.innerHeight;
  });
  assert.equal(await page.locator('[data-feel-train] .feel-mark').count(), 0, '練習のようすが見える前に、手ごたえが出ている');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/practice-anime-${kind}-${width}.png` });
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  assert.match((await page.textContent('[data-feel-train]')) ?? '', kind === 'kotsu' ? /コツをつかんだ/ : /競り合って/);
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  assert.match((await page.textContent('[data-boost]')) ?? '', kind === 'kotsu' ? /苦手が一気に上達/ : /併せ鴨の成果/);
  assert.match((await page.textContent('[data-why="power"]')) ?? '', new RegExp(`このコース（.*${trained}.*）`), '鍛えた区間がないコースで走った');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${width}px: ${kind === 'kotsu' ? 'コツの日' : '併せ鴨'}の知らせから、1つのボタンで出走できる（D388）`);
}

/** 版12の日のエサ: とくべつなエサの札に「いいこと」が出て、どれもちがう。あげたあとにも、いいことが出る。 */
async function foodMeritFlow(width: number): Promise<void> {
  const week = jstDay(await addClock(0));
  const pid = (0x3_88_80_00 + width).toString(16).padStart(32, '0');
  await postAs(pid, '/api/kamo/season/slot', { kind: 'free' });
  await postAs(pid, '/api/kamo/season/turn', { week, name: 'ゴハン', turn: { option: 0, training: 'swim', food: 'sakana' } });
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' });
  await context.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await context.newPage();
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-run]', { timeout: 20_000 });
  await page.waitForSelector('[data-start]', { state: 'attached' });
  await openManual(page);
  if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
  await page.click('[data-t="run"]');
  await page.click('[data-t-ok]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/merit-few-${width}.png` });
  // いつものエサを押して説明を読んだあとでも、ほかのエサを開ける
  await page.click('[data-f="pan"]');
  await page.click('[data-food-more]');
  const merits = await page.locator('[data-f]:visible .merit').allTextContents();
  assert.ok(merits.length >= 3 && new Set(merits).size === merits.length, `とくべつなエサのいいことが、同じ: ${merits.join('・')}`);
  await noOverflow(page, `エサのいいこと（${width}px）`);
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/merit-all-${width}.png` });
  await page.click('[data-f="donguri"]');
  await page.click('[data-f-ok]');
  await page.waitForSelector('[data-feel-food] .feel-mark', { timeout: 10_000 });
  assert.match((await page.textContent('[data-feel-food]')) ?? '', /最後にばてない/);
  if (process.env.E2E_SHOTS) await page.locator('[data-step="3"]').screenshot({ path: `${process.env.E2E_SHOTS}/merit-fed-${width}.png` });
  await browser.close();
  say(`${width}px: とくべつなエサの「いいこと」は1つずつちがい、あげたあとにも出る（D388）`);
}

/** 突発の出来事・エサ（D388）と、クラスごとの距離・大逃げの○×（D390。版14は版12と同じ日から）。時計を版12の日まで進めるので、前の版の日を試す流れのあと（いちばん最後）に流す。 */
export async function rules12Flows(): Promise<void> {
  await practiceFlow(390, 'kotsu');
  await practiceFlow(320, 'awase');
  await foodMeritFlow(390);
  await foodMeritFlow(320);
  await class14Flow(390);
  await class14Flow(320);
}
