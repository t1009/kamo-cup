/**
 * e2e の部品: 条件に合うカモを先に探し、そこまでの手順をサーバーに送ってから、出走前の3枚の札を開く（side31.ts から分けた。D447）。
 */
import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright';
import { newCareer, type Career } from '../../src/core/duckrace.ts';
import { rulesFrom } from '../../src/core/duckrules.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { kamoKey } from '../../src/server/kamo.ts';
import { addClock, BASE, jstDay } from './kit.ts';
import { planPick } from './picks.ts';

/** カモを探す数の上限。 */
const SEARCH_MAX = 6000;
/** 「前へ」を走らせる戦目（走らせると、性格に合ったかが分かる）。 */
const FRONT_RACE = 3;
/** 画面の高さ（390px のスマホで、ブラウザの帯が出ているとき）。 */
export const HEIGHT = 664;
/** 3枚の札が、送らずに全部見える、いちばん狭い幅（px。D441）。 */
const CARDS_WIDTH = 360;

/** 探したカモ: 遊ぶ人の番号と、そこまでの手順。 */
export interface Found {
  pid: string;
  turns: TurnChoice[];
}

/** races 戦を走って、ok に合うカモ。 */
export async function find(day: string, from: number, races: number, ok: (career: Career, key: string) => boolean): Promise<Found> {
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

/** 3枚の札が、送らずに全部見える（CARDS_WIDTH より広い画面）。 */
export async function cardsFit(page: Page, width: number): Promise<void> {
  const cards = (await page.locator('[data-plans]').boundingBox())!;
  if (width >= CARDS_WIDTH)
    assert.ok(Math.floor(cards.y + cards.height) <= HEIGHT, `3枚の札が、画面に収まらない（${String(width)}px）: ${String(cards.y + cards.height)}`);
}

/** 見出しが1行かを確かめる、ほかの幅（px。言葉を省く境目の 430 と、よくあるスマホの 412）。 */
const HEAD_WIDTHS = [430, 412];

/** 札の見出し（名前・チャンス・勝ちやすさ）が、どの札でも1行に収まる（D452）。カモを増やすと相手の組が変わるので、同じ画面の幅だけ変える。 */
export async function headsFit(page: Page, width: number): Promise<void> {
  for (const wide of [...HEAD_WIDTHS, width]) {
    await page.setViewportSize({ width: wide, height: HEIGHT });
    const rows = await page.locator('.pc-head').evaluateAll((heads) => heads.map((x) => x.clientHeight / x.firstElementChild!.clientHeight));
    assert.ok(
      rows.every((row) => row < 2),
      `札の見出しが、2行に折れている（${String(wide)}px）: ${rows.join('・')}`,
    );
  }
}

/** そこまでの手順をサーバーに送って、出走前の3枚の札を開く。 */
export async function openCards(browser: Browser, day: string, { pid, turns }: Found, width: number): Promise<{ page: Page; errors: string[] }> {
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
export async function shot(page: Page, name: string, width: number, fullPage = true): Promise<void> {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${String(width)}.png`, fullPage });
}

/** 版 rules の日の朝10時まで時計を進めて、その日を返す（前へは戻さない）。 */
export async function toRules(rules: number): Promise<string> {
  const wait = Date.parse(`${rulesFrom(rules)}T10:00:00+09:00`) - (await addClock(0));
  return jstDay(await addClock(Math.max(0, wait)));
}
