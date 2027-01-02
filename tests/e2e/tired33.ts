/**
 * 版33（2027-01-01 の卵から）の e2e: きたえると疲れがたまり、勝ちにいくと抜ける（D447）。重賞を勝ったあとの3枚の札は、G3・G2・G1。
 */
import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright';
import { luckOf } from '../../src/core/duckluck.ts';
import { aimed, planCards } from '../../src/core/duckplan.ts';
import type { Plan } from '../../src/core/duckplanrules.ts';
import { practiceOf, type Career, type Tactic } from '../../src/core/duckrace.ts';
import { TIRED_RULES } from '../../src/core/duckrules.ts';
import { TIRED_MAX, tiredNow } from '../../src/core/ducktired.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { noOverflow, runFrom, say } from './kit.ts';
import { cardsFit, find, openCards, shot, toRules, type Found } from './open-cards.ts';
import { lanesAbove, toCards } from './plan19.ts';

/** 何戦走ったところで開くか（読みメモなど、あとから出すものが出そろうころ）。 */
const RACES = 4;
/** 1回きたえるとたまる疲れ。 */
const ONE_DRILL = 2;
/** いちばん疲れた G1 クラスのカモ: 勝ちにいくだけで走る数と、そのあときたえる数（次が20戦目）。 */
const WINS_FIRST = 17;
const DRILLS_LAST = 2;

/** いちばん長い、引退の予告（英語）。 */
const LONGEST_WARN = 'This is the last race (retires after it)';

/** その札で、作戦 tactic で走る手順（「きたえる」は陸）。その札が出ない（KAMO CUP だけが残った）なら null。 */
function turnOf(c: Career, key: string, plan: Plan, tactic: Tactic): TurnChoice | null {
  const card = planCards(c, key).find((x) => x.plan === plan);
  if (!card) return null;
  const { option, training, food } = plan === 'drill' ? aimed(c, card, 'run') : card;
  return { plan, option, training, food, tactic };
}

/** plans の順に走ったカモと手順（途中で引退するか、その札が出なければ null。tactic は、書かなければまんなか）。 */
export function play(start: Career, key: string, plans: readonly Plan[], tactic: Tactic = 'jizai'): { career: Career; turns: TurnChoice[] } | null {
  const turns: TurnChoice[] = [];
  let career = start;
  for (const plan of plans) {
    const turn = turnOf(career, key, plan, tactic);
    if (!turn) return null;
    turns.push(turn);
    career = playTurn(career, key, turn).career;
    if (career.stage === 'retired') return null;
  }
  return { career, turns };
}

/** 上位（この着まで）。サーバーでは、前の流れが残したほかの人のカモが相手に入って、着順が変わる。力のあるカモを選んで、そこで続けて大敗して引退しないようにする。 */
const SAFE_PLACE = 2;
/** 直前の1戦が上位か。 */
const wellPlaced = (c: Career): boolean => (c.races.at(-1)?.place ?? Infinity) <= SAFE_PLACE;

/** きたえると疲れがたまり（練習が大当たりしない）、次に勝ちにいっても、まだ引退しない、重賞の前のカモか。 */
function tires(c: Career, key: string): boolean {
  if (tiredNow(c) > 0 || c.stage === 'kessho' || !wellPlaced(c)) return false;
  const once = play(c, key, ['drill']);
  // 予告のあるチャンスの日は、札のひとことがチャンスの文になるので、えらばない
  if (once === null || luckOf(once.career, practiceOf(once.career)) !== null) return false;
  if (once.career.stage === 'kessho' || tiredNow(once.career) !== ONE_DRILL || !wellPlaced(once.career)) return false;
  const twice = play(once.career, key, ['win']);
  return twice !== null && wellPlaced(twice.career);
}

/** レースをとばして結果へ進み、「次へ」で次の3枚の札へ。 */
async function nextCards(page: Page, name: string, width: number): Promise<void> {
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  await noOverflow(page, `疲れた日の結果（${String(width)}px）`);
  await shot(page, name, width);
  await toCards(page);
}

/** 絵の上の疲れの札の、疲れの数（元気なら、札がないので 0）。 */
const shown = async (page: Page): Promise<number> =>
  (await page.locator('[data-tired]').count()) === 0 ? 0 : Number(await page.getAttribute('[data-tired]', 'data-tired'));

/** 元気 → きたえる → 疲れぎみ → 勝ちにいく → 元気。 */
async function drillThenWin(browser: Browser, day: string, found: Found, width: number): Promise<void> {
  const { page, errors } = await openCards(browser, day, found, width);
  assert.equal(await shown(page), 0, '元気なのに、疲れの札が出ている');
  assert.doesNotMatch((await page.textContent('[data-plans]')) ?? '', /疲れが/, '元気なのに、疲れが抜けると書いてある');
  await page.locator('[data-plan="drill"] [data-aim="run"]').click();
  // その日の疲れ（汗と息）は、絵の中だけ（tests/duck-stage.test.ts）
  await page.waitForSelector('[data-side-board]', { timeout: 30_000 });
  await lanesAbove(page);
  await shot(page, 'v33-sides', width, false);
  await runFrom(page, 'middle');
  await nextCards(page, 'v33-result', width);
  assert.equal(await shown(page), ONE_DRILL, 'きたえたあとの出走前に、疲れが出ない');
  assert.match((await page.textContent('[data-plan="win"]')) ?? '', /疲れが全部抜ける/);
  assert.match((await page.textContent('[data-plan="up"]')) ?? '', /疲れが少し抜ける/);
  await cardsFit(page, width);
  await noOverflow(page, `疲れた日の札（${String(width)}px）`);
  await shot(page, 'v33-cards', width);
  await page.click('[data-plan="win"]');
  await page.waitForSelector('[data-side-board]', { timeout: 30_000 });
  await runFrom(page, 'middle');
  await nextCards(page, 'v33-win', width);
  assert.equal(await shown(page), 0, '勝ちにいったのに、疲れが残っている');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** 引退の予告のふきだしに、疲れの札がかぶらない（日本語と、いちばん長い英語の予告で測る）。 */
async function bubbleClear(page: Page): Promise<void> {
  const gaps = await page.evaluate((longest) => {
    const text = document.querySelector('[data-bubble][data-warn] .risk-line > :last-child')!;
    const now = text.textContent;
    return [now, longest].map((x) => {
      text.textContent = x;
      const [bubble, tag] = ['[data-bubble]', '[data-tired]'].map((selector) => document.querySelector(selector)!.getBoundingClientRect());
      text.textContent = now;
      return tag!.top - bubble!.bottom;
    });
  }, LONGEST_WARN);
  assert.ok(
    gaps.every((gap) => gap >= 0),
    `疲れの札が、引退の予告にかぶる（すきま px）: ${gaps.join(', ')}`,
  );
}

/** くたくたの G1 クラスの20戦目: いちばん混み合う札も1画面に収まり、3枚は G3・G2・G1。 */
async function wornFlow(browser: Browser, day: string, found: Found, width: number): Promise<void> {
  const { page, errors } = await openCards(browser, day, found, width);
  assert.equal(await shown(page), TIRED_MAX, '2回続けてきたえたのに、くたくたになっていない');
  await bubbleClear(page);
  for (const [plan, grade] of [
    ['win', 'G3'],
    ['drill', 'G2'],
    ['up', 'G1'],
  ] as const)
    assert.ok(((await page.textContent(`[data-plan="${plan}"] .pc-race`)) ?? '').includes(grade), `${plan} の札が ${grade} でない`);
  assert.doesNotMatch((await page.textContent('[data-plans]')) ?? '', /抜ける/, '最後の1戦なのに、疲れが抜けると書いてある');
  await cardsFit(page, width);
  await noOverflow(page, `くたくたの20戦目の札（${String(width)}px）`);
  await shot(page, 'v33-worn', width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await page.context().close();
}

/** 重賞を勝ち、G1 はまだ勝っていない WINS_FIRST 戦目のカモに、2回きたえる手順を足す。 */
async function wornDuck(day: string, from: number): Promise<Found> {
  let rest: TurnChoice[] = [];
  const found = await find(day, from, WINS_FIRST, (c, key) => {
    const after = play(
      c,
      key,
      Array.from({ length: DRILLS_LAST }, () => 'drill' as const),
    );
    rest = after?.turns ?? [];
    return after?.career.stage === 'kessho' && tiredNow(after.career) === TIRED_MAX && after.career.races.every((x) => x.stage !== 'kessho' || x.place !== 1);
  });
  return { pid: found.pid, turns: [...found.turns, ...rest] };
}

/** 版33の日の通し。 */
export async function tiredFlow(browser: Browser): Promise<void> {
  const day = await toRules(TIRED_RULES);
  for (const width of [390, 360, 320]) {
    await drillThenWin(browser, day, await find(day, 0x4_47_00_00 + width * 0x1_00_00_00, RACES, tires), width);
    await wornFlow(browser, day, await wornDuck(day, 0x4_47_80_00 + width * 0x1_00_00_00), width);
  }
  say('版33: きたえると疲れがたまり、勝ちにいくと抜ける。重賞を勝ったあとの3枚の札は G3・G2・G1（D447）');
}
