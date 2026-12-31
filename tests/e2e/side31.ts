/**
 * 版31（2026-12-31 の卵から）の e2e: 相手の並びを見て選ぶ作戦（D435）と、どの札でも起きるうれしい出来事（D434）。
 * 版32（同じ日から）の、20戦目の札と10羽の G1 も見る（D441・D442）。
 * チャンスや大化けはめったに起きないので、起きるカモを先に探し、そこまでの手順をサーバーに送ってから画面で開く。
 */
import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright';
import { luckOf, planEvent, type PlanEvent } from '../../src/core/duckluck.ts';
import { planCards } from '../../src/core/duckplan.ts';
import { newCareer, practiceOf, type Career } from '../../src/core/duckrace.ts';
import { raceSize } from '../../src/core/duckfield.ts';
import { FIELD_RULES, rulesFrom, SIDE_RULES } from '../../src/core/duckrules.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { kamoKey } from '../../src/server/kamo.ts';
import { addClock, BASE, jstDay, launchBrowser, noOverflow, runFrom, say } from './kit.ts';
import { planPick } from './picks.ts';
import { crowdedFits, namesFit } from './crowded.ts';
import { lanesAbove, movesTo } from './plan19.ts';

/** 何戦走ったところで開くか（読みメモと、性格の向きが読めるころ）。 */
const RACES = 4;
/** 最後の1戦（20戦目）の前まで。 */
const BEFORE_LAST = 19;
/** カモを探す数の上限。 */
const SEARCH_MAX = 6000;
/** 「前へ」を走らせる戦目（走らせると、性格に合ったかが分かる）。 */
const FRONT_RACE = 3;
/** 帯に音のボタンが出る、いちばん狭い幅（px）。 */
const SOUND_WIDTH = 360;
/** 画面の高さ（390px のスマホで、ブラウザの帯が出ているとき）。 */
const HEIGHT = 664;
/** 3枚の札が、送らずに全部見える、いちばん狭い幅（px。D441）。 */
const CARDS_WIDTH = 360;

/** 探したカモ: 遊ぶ人の番号と、そこまでの手順。 */
interface Found {
  pid: string;
  turns: TurnChoice[];
}

/** races 戦を走って、ok に合うカモ。 */
async function find(day: string, from: number, races: number, ok: (career: Career, key: string) => boolean): Promise<Found> {
  for (let k = 0; k < SEARCH_MAX; k++) {
    const pid = (from + k).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let career: Career = { ...newCareer(day, key), name: 'モナカ' };
    const turns: TurnChoice[] = [];
    while (career.stage !== 'retired' && career.races.length < races) {
      const pick = planPick(career, key);
      const turn: TurnChoice = career.races.length === FRONT_RACE ? { ...pick, tactic: 'senko' } : pick;
      turns.push(turn);
      career = playTurn(career, key, turn).career;
    }
    if (career.stage !== 'retired' && ok(career, key)) return { pid, turns };
  }
  throw new Error(`${String(races)}戦のあとの、探しているカモが見つからない`);
}

/** 出来事 event が「勝ちにいく」で起きる日のカモか。 */
function happens(career: Career, key: string, event: PlanEvent): boolean {
  if (career.stage === 'kessho') return false;
  const practice = practiceOf(career);
  const { plan, training } = planCards(career, key)[0]!;
  return planEvent(career, practice, { plan, training }) === event && (event === 'told') === (luckOf(career, practice) === 'win');
}

/** G1 クラスで、G1 をまだ勝っていないカモか（勝っていると、札の前に KAMO CUP に出るかを聞かれる）。 */
const isWinless = (career: Career): boolean => career.stage === 'kessho' && career.races.every((x) => x.stage !== 'kessho' || x.place !== 1);

/** 3枚の札が、送らずに全部見える（CARDS_WIDTH より広い画面）。 */
async function cardsFit(page: Page, width: number): Promise<void> {
  const cards = (await page.locator('[data-plans]').boundingBox())!;
  if (width >= CARDS_WIDTH)
    assert.ok(Math.floor(cards.y + cards.height) <= HEIGHT, `3枚の札が、画面に収まらない（${String(width)}px）: ${String(cards.y + cards.height)}`);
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

/** 作戦を選ぶところ: 列に並んだ相手の数が、くわしい出走表とそろい、性格の1行があり、答え（予想ペース）は出さない。 */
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

/** 送っているあいだは、列も「走る」も押せない。送れなかったときは、列のすぐ下に知らせが出て、列を選び直すと消え、もう一度押せば出走できる。 */
async function checkOffline(page: Page): Promise<void> {
  let open = -1;
  await page.route('**/api/kamo/season/turn', async (route) => {
    open = await page.locator('[data-sides] button:enabled').count();
    await route.abort();
  });
  await runFrom(page, 'middle');
  await page.waitForFunction("document.querySelector('[data-sides] [data-go-err]').textContent !== ''");
  assert.ok((await page.locator('[data-sides] [data-go-err]').boundingBox())!.y < HEIGHT, '送れなかった知らせが、画面の外に出ている');
  assert.equal(open, 0, '出走を送っているあいだに、列か「走る」を押せる');
  await page.click('[data-side="back"]');
  assert.equal(await page.textContent('[data-go-err]'), '', '列を選び直しても、送れなかった知らせが残る');
  assert.ok(await page.isVisible('[data-side-note]'), '列を選び直しても、ひとことが出ない');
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
  await cardsFit(page, width);
  await shot(page, `v31-cards-${event}`, width);
  await page.click('[data-plan="win"]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  assert.equal(await page.locator('[data-hidden]').count(), event === 'hidden' ? 1 : 0, '選んだあとの知らせが、出来事と合わない');
  assert.equal(await page.locator('[data-bake]').count(), 0, 'ゴールの前に、大化けを言っている');
  await shot(page, `v31-feel-${event}`, width);
  await checkBoard(page, width);
  await checkOffline(page);
  await shot(page, `v31-sides-${event}`, width, false);
  await runFrom(page, 'back');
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

/** 20戦目の G1 クラス: いちばん混み合う札も収まり、引退の予告は上に1回だけ（ちがう文の「G1 に挑む」には残る）。G1 は10羽。 */
async function lastRaceFlow(browser: Browser, day: string, found: Found, width: number): Promise<void> {
  const { page, errors } = await openCards(browser, day, found, width);
  await cardsFit(page, width);
  await noOverflow(page, `20戦目の札（${String(width)}px）`);
  await shot(page, 'v32-last-cards', width);
  const warn = await page.textContent('[data-bubble][data-warn]');
  assert.match(warn ?? '', /このレースが最後/, '引退の予告が、カモのふきだしに出ていない');
  assert.deepEqual(
    await page.locator('[data-plan]:has([data-retire-risk])').evaluateAll((cards) => cards.map((x) => (x as HTMLElement).dataset.plan)),
    ['up'],
    'ふきだしとちがう予告の札にだけ、予告が残るはず',
  );
  await page.click('[data-plan="up"]');
  await checkBoard(page, width);
  assert.equal(await page.textContent('[data-bubble]'), warn, '練習のあとに、引退の予告が消えた');
  assert.equal(await page.locator('[data-entries] table.entries tr').count(), raceSize(FIELD_RULES, { grade: 'kessho' }), 'G1 の出走表の羽数がちがう');
  await shot(page, 'v32-last-sides', width, false);
  await movesTo(page);
  await runFrom(page, 'middle');
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('.end-text .badge', { timeout: 15_000 });
  await crowdedFits(page);
  await namesFit(page);
  await noOverflow(page, `10羽の G1 の結果（${String(width)}px）`);
  await shot(page, 'v32-last-result', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** 版 rules の日の朝10時まで時計を進めて、その日を返す（前へは戻さない）。 */
async function toRules(rules: number): Promise<string> {
  const wait = Date.parse(`${rulesFrom(rules)}T10:00:00+09:00`) - (await addClock(0));
  return jstDay(await addClock(Math.max(0, wait)));
}

/** 版31の日の通し（予告のあるチャンス・予告のないチャンス・大化け）。 */
export async function side31Flows(): Promise<void> {
  const day = await toRules(SIDE_RULES);
  const browser = await launchBrowser();
  for (const [at, event] of (['told', 'hidden', 'bake'] as const).entries())
    for (const width of [390, 360, 320])
      await eventFlow(browser, day, await find(day, 0x4_35_00_00 + at * 0x1_00_00 + width * 0x1_00_00_00, RACES, (c, key) => happens(c, key, event)), {
        event,
        width,
      });
  const newDay = await toRules(FIELD_RULES);
  for (const width of [390, 360, 320])
    await lastRaceFlow(browser, newDay, await find(newDay, 0x4_42_00_00 + width * 0x1_00_00_00, BEFORE_LAST, isWinless), width);
  await browser.close();
  say(
    '版31: チャンスは札に、隠れたチャンスは選んだあとに、大化けはゴールのあとに出て、相手の並びを見て作戦を選べる（D434・D435）。版32: 20戦目の札も収まり、G1 は10羽（D441・D442）',
  );
}
