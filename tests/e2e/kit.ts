/**
 * e2e の共通の部品（D341。kamo-flow.ts が長くなりすぎたので分けた）: テストのサーバーの場所・時計の進め方・ブラウザの起動・画面の確かめ。
 * サーバーそのものは kamo-flow.ts が起こす（ここでは起こさない）。
 */
import { chromium, type Page } from 'playwright';
import assert from 'node:assert/strict';

export const PORT = Number(process.env.E2E_PORT ?? 8798);
export const BASE = `http://localhost:${PORT}`;
export const TOKEN = 'e2e-token';

/** 進み具合を1行ずつ書き出す。 */
export const say = (m: string) => process.stdout.write(`- ${m}\n`);
/** サーバーの時計を進める（進めたあとの時刻を返す）。 */
export async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}
/**
 * ブラウザを開く。広告（AdSense）のサーバーにはつながない（D249。テストのパソコンから広告の script を読みに行くと、ページの読み込みの完了が遅れて、待ちきれずに落ちる）。いまは広告の script を読み込んでいない（D382）が、審査が通って戻したとき用に残す。
 */
export const launchBrowser = () =>
  chromium.launch({
    channel: 'msedge',
    // 自動操作の目印（navigator.webdriver）を消す（D303。画面は自動操作のブラウザを数えないが、e2e では人数の数えを確かめる）
    args: [
      '--host-resolver-rules=MAP pagead2.googlesyndication.com 127.0.0.1, MAP *.googlesyndication.com 127.0.0.1',
      '--disable-blink-features=AutomationControlled',
    ],
  });
/** 日本時間の日付。 */
export const jstDay = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
/** 次の日の10時へ（毎日の卵。D147）。 */
export async function toNextMorning(): Promise<void> {
  const now = await addClock(0);
  const d = new Date(`${jstDay(now)}T00:00:00Z`);
  await addClock(Date.parse(`${new Date(d.getTime() + 86_400e3).toISOString().slice(0, 10)}T10:00:00+09:00`) - now);
}

/** 上の帯のメニュー（BGM・効果音・言葉・説明・トップへ。D440）の中のボタンを押して、メニューを閉じる。 */
export async function menuClick(page: Page, selector: string): Promise<void> {
  await page.click('[data-menu]');
  await page.click(`#bar-menu ${selector}`);
  if (
    await page
      .locator('#bar-menu')
      .isVisible()
      .catch(() => false)
  )
    await page.keyboard.press('Escape');
}

/** 作戦の画面で、side の列へ動いて「走る」を押す（D443）。 */
export async function runFrom(page: Page, side: 'front' | 'middle' | 'back'): Promise<void> {
  await page.click(`[data-side="${side}"]`, { timeout: 30_000 });
  await page.click('[data-race-go]');
}

/** 画面が横にはみ出していないか（スマホで左右に揺れないか）。 */
export async function noOverflow(page: Page, where: string): Promise<void> {
  const w = await page.evaluate<[number, number]>('[document.documentElement.scrollWidth, window.innerWidth]');
  assert.ok(w[0] <= w[1], `${where}: 横にはみ出しています（${w[0]} > ${w[1]}）`);
}
