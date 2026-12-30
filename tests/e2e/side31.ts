/**
 * 版31（2026-12-31 の卵から）の e2e: 相手の並びを見て選ぶ作戦（D435）と、どの札でも起きるうれしい出来事（D434）。
 * チャンスや大化けはめったに起きないので、起きるカモを先に探し、そこまでの手順をサーバーに送ってから画面で開く。
 */
import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright';
import { luckOf, planEvent, type PlanEvent } from '../../src/core/duckluck.ts';
import { planCards } from '../../src/core/duckplan.ts';
import { newCareer, practiceOf, type Career } from '../../src/core/duckrace.ts';
import { rulesFrom, SIDE_RULES } from '../../src/core/duckrules.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { kamoKey } from '../../src/server/kamo.ts';
import { BASE, addClock, jstDay, launchBrowser, noOverflow, say } from './kit.ts';
import { planPick } from './picks.ts';
import { lanesAbove } from './plan19.ts';

/** 何戦走ったところで開くか（読みメモと、性格の向きが読めるころ）。 */
const RACES = 4;
/** カモを探す数の上限。 */
const SEARCH_MAX = 6000;
/** 「前へ」を走らせる戦目（走らせると、性格に合ったかが分かる）。 */
const FRONT_RACE = 3;
/** 帯に音のボタンが出る、いちばん狭い幅（px）。 */
const SOUND_WIDTH = 360;
/** 画面の高さ（小さめのスマホ）。 */
const HEIGHT = 740;

/** 探したカモ: 遊ぶ人の番号と、そこまでの手順。 */
interface Found {
  pid: string;
  turns: TurnChoice[];
}

/** 出来事 event が「勝ちにいく」で起きる日まで走ったカモ。 */
async function find(day: string, from: number, event: PlanEvent): Promise<Found> {
  for (let k = 0; k < SEARCH_MAX; k++) {
    const pid = (from + k).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let career: Career = { ...newCareer(day, key), name: 'モナカ' };
    const turns: TurnChoice[] = [];
    while (career.stage !== 'retired' && career.races.length < RACES) {
      const pick = planPick(career, key);
      const turn: TurnChoice = career.races.length === FRONT_RACE ? { ...pick, tactic: 'senko' } : pick;
      turns.push(turn);
      career = playTurn(career, key, turn).career;
    }
    if (career.stage === 'retired' || career.stage === 'kessho') continue;
    const { plan, training } = planCards(career, key)[0]!;
    if (planEvent(career, practiceOf(career), { plan, training }) === event && (event === 'told') === (luckOf(career, practiceOf(career)) === 'win'))
      return { pid, turns };
  }
  throw new Error(`${event} の起きるカモが見つからない`);
}

/** そこまでの手順をサーバーに送って、出走前の3枚の札を開く。 */
async function openCards(browser: Browser, day: string, { pid, turns }: Found, width: number): Promise<{ page: Page; errors: string[] }> {
  for (const turn of turns)
    for (const [path, body] of [
      ['slot', { kind: 'free' }],
      ['turn', { week: day, name: 'モナカ', turn }],
    ] as const) {
      const sent = await fetch(`${BASE}/api/kamo/season/${path}`, {
        method: 'POST',
        headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      assert.equal(sent.status, 200, `手順を、サーバーが受け付けない: ${await sent.text()}`);
    }
  const context = await browser.newContext({ viewport: { width, height: HEIGHT }, locale: 'ja-JP' });
  await context.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto(`${BASE}/duck.html`);
  await page.click('.go:visible', { timeout: 20_000 });
  await page.waitForSelector('[data-plans]');
  return { page, errors };
}

/** 見本の画像を撮る（置き場所の E2E_SHOTS を渡したときだけ）。 */
async function shot(page: Page, name: string, width: number, fullPage = true): Promise<void> {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${String(width)}.png`, fullPage });
}

/** 作戦を選ぶところ: 相手の並びの数が出走表とそろい、性格の1行があり、答え（予想ペース）は出さない。 */
async function checkBoard(page: Page, width: number): Promise<void> {
  await page.waitForSelector('[data-side-board]', { timeout: 30_000 });
  const counts = await page.locator('[data-side-board] [data-count]').evaluateAll((columns) => columns.map((x) => Number((x as HTMLElement).dataset.count)));
  const rivals = await page.locator('[data-entries] table.entries tr:not(.me)').count();
  assert.equal(
    counts.reduce((a, b) => a + b, 0),
    rivals,
    '並んだ相手の数が、出走表と合わない',
  );
  assert.notEqual(await page.getAttribute('[data-lean]', 'data-lean'), 'unknown', '前を走ったのに、性格の向きが分からないまま');
  assert.equal(await page.locator('[data-pace], [data-side="dash"]').count(), 0, '予想ペースか大逃げが出ている');
  await lanesAbove(page);
  // 画面を送るのが終わるまで待つ（動いている途中を撮ると、とまっているはずの盤がずれて写る）
  await page.waitForFunction(
    () => {
      const [now, old] = [Math.round(scrollY), document.body.dataset.scrolled];
      document.body.dataset.scrolled = String(now);
      return String(now) === old;
    },
    null,
    { polling: 200 },
  );
  await noOverflow(page, `作戦の盤（${String(width)}px）`);
}

/** 帯の音のボタン: BGM と効果音を、いっしょに入れたり切ったりする。 */
async function checkSound(page: Page): Promise<void> {
  for (const on of ['true', 'false']) {
    await page.click('[data-sound]');
    const pressed = await page.locator('[data-sound], [data-bgm], [data-se]').evaluateAll((buttons) => buttons.map((x) => x.getAttribute('aria-pressed')));
    assert.deepEqual(pressed, [on, on, on], '帯の音のボタンと、BGM・効果音がそろわない');
  }
}

/** 送れなかったとき: 作戦のボタンのすぐ下に知らせが出て、もう一度押せば出走できる。 */
async function checkOffline(page: Page): Promise<void> {
  await page.route('**/api/kamo/season/turn', (route) => route.abort());
  await page.click('[data-side="middle"]');
  await page.waitForFunction("document.querySelector('[data-sides] [data-go-err]').textContent !== ''");
  assert.ok((await page.locator('[data-sides] [data-go-err]').boundingBox())!.y < HEIGHT, '送れなかった知らせが、画面の外に出ている');
  await page.unroute('**/api/kamo/season/turn');
}

/** 1羽ぶん: 札を選ぶ → 相手の並びを見て走る → 結果のふりかえり。 */
async function eventFlow(browser: Browser, day: string, found: Found, { event, width }: { event: PlanEvent; width: number }): Promise<void> {
  const { page, errors } = await openCards(browser, day, found, width);
  // 選ぶ前: 予告のある日だけ、札に「チャンス」。ほかの出来事は、何も言わない
  assert.equal(await page.locator('[data-plan="win"] [data-chance="told"]').count(), event === 'told' ? 1 : 0, '予告の札が、出来事と合わない');
  assert.equal(await page.locator('[data-hidden], [data-bake], [data-lucky]').count(), 0, '選ぶ前に、出来事が見えている');
  await noOverflow(page, `版31の札（${String(width)}px）`);
  if (width >= SOUND_WIDTH) await checkSound(page);
  await shot(page, `v31-cards-${event}`, width);
  await page.click('[data-plan="win"]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  assert.equal(await page.locator('[data-hidden]').count(), event === 'hidden' ? 1 : 0, '選んだあとの知らせが、出来事と合わない');
  assert.equal(await page.locator('[data-bake]').count(), 0, 'ゴールの前に、大化けを言っている');
  await shot(page, `v31-feel-${event}`, width);
  await checkBoard(page, width);
  await checkOffline(page);
  await shot(page, `v31-sides-${event}`, width, false);
  await page.click('[data-side="back"]');
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  assert.equal(await page.locator(event === 'bake' ? '[data-bake]' : '[data-lucky]').count(), 1, '結果に、出来事のふりかえりがない');
  await page.click('[data-more] > summary');
  assert.match((await page.textContent('[data-why="tactic"]')) ?? '', /性格に合|前でも後ろでも/, '性格に合ったかが、結果にない');
  await noOverflow(page, `版31の結果（${String(width)}px）`);
  await shot(page, `v31-result-${event}`, width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** 版31の日の通し（予告のあるチャンス・予告のないチャンス・大化け）。 */
export async function side31Flows(): Promise<void> {
  const from = Date.parse(`${rulesFrom(SIDE_RULES)}T10:00:00+09:00`);
  await addClock(from - (await addClock(0)));
  const day = jstDay(await addClock(0));
  const browser = await launchBrowser();
  for (const [at, event] of (['told', 'hidden', 'bake'] as const).entries())
    for (const width of [390, 320])
      await eventFlow(browser, day, await find(day, 0x4_35_00_00 + at * 0x1_00_00 + width * 0x1_00_00_00, event), { event, width });
  await browser.close();
  say('版31: チャンスは札に、隠れたチャンスは選んだあとに、大化けはゴールのあとに出て、相手の並びを見て作戦を選べる（D434・D435）');
}
