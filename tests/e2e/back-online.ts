/**
 * つながらないときと、そこから戻る（D207・D380）の e2e の部品。kamo-flow.ts が大きいので分けた。
 * - つながらなくても、しまっておいた画面が開き、「つながっていません」と再読み込みのボタンが出る（D207）
 * - 開いたときの返事が遅くて「つながっていません」になっても、つながったら再読み込みを押さずに続きへ戻る
 * - ほかの e2e が同じポートを使っていたら、始める前に止める（黙ってほかの e2e のサーバーとやりとりして、途中で止まっていた）。建てたサーバーが起動できずに終わったときも止める
 */
import type { BrowserContext, Page } from 'playwright';
import type { ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
import { BASE, PORT, noOverflow } from './kit.ts';

/** 開いたときの「あなた」の返事を遅らせる時間（ミリ秒。画面が待つ ME_TIMEOUT_MS の2秒より長く）。 */
const SLOW_ME_MS = 3000;
/** 戻るのを待つ時間（ミリ秒。画面が聞きなおす間 OFFLINE_RETRY_MS の3秒・遅い返事・開き直しの分）。 */
const BACK_WAIT_MS = 20_000;
/** サーバーの起動を確かめる回数と間（ミリ秒）。 */
const UP_TRIES = 60;
const UP_WAIT_MS = 500;

/** ほかのもの（動いている e2e など）がポートを使っていたら止める。サーバーを建てる前に呼ぶ。 */
export async function assertPortFree(): Promise<void> {
  const probe = createServer();
  const free = await new Promise<boolean>((done) => {
    probe.once('error', () => {
      done(false);
    });
    probe.listen(PORT, () => probe.close(() => done(true)));
  });
  if (!free) throw new Error(`ポート ${String(PORT)} はほかのもの（動いている e2e など）が使っています。終わるのを待つか、E2E_PORT でポートを変えてください`);
}

/** 今日のカモの画面から、つながらないまま開き直して「つながっていません」を確かめ、つながったら・遅い返事が来たら、今日のカモの画面へ自動で戻ることを確かめる。 */
export async function offlineAndBack(ctx: BrowserContext, page: Page, width: number): Promise<void> {
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-offline]', { timeout: BACK_WAIT_MS });
  assert.match((await page.textContent('[data-offline]')) ?? '', /つながっていません/, 'つながらないときの知らせが出ない');
  assert.equal(await page.locator('[data-reload]').count(), 1, '再読み込みのボタンがない');
  await noOverflow(page, `つながらないとき（${String(width)}px）`);
  await ctx.setOffline(false);
  await page.waitForSelector('.season-box', { timeout: BACK_WAIT_MS });
  // 返事をいつも遅らせる: 開いたときは2秒であきらめ、聞きなおしで戻ったと分かったら、開き直した1回だけ長く待って続きへ
  await ctx.route('**/api/kamo/me', async (r) => {
    await new Promise((ok) => setTimeout(ok, SLOW_ME_MS));
    await r.continue().catch(() => null);
  });
  await page.reload();
  await page.waitForSelector('[data-offline]', { timeout: BACK_WAIT_MS });
  await page.waitForSelector('.season-box', { timeout: BACK_WAIT_MS });
  await ctx.unroute('**/api/kamo/me');
  assert.equal(await page.evaluate("localStorage.getItem('kamo_me_wait_long')"), null, '長く待つ印が、開き直したあとも残っている');
}

/** 建てたサーバーが返事をするまで待つ。起動できずに終わったら（ポートの取りあいなど）止める。 */
export async function waitServerUp(server: ChildProcess): Promise<void> {
  for (let i = 0; i < UP_TRIES; i++) {
    if (server.exitCode !== null) throw new Error(`サーバーが起動できずに終わりました（終わり方 ${String(server.exitCode)}）`);
    if (
      await fetch(`${BASE}/duck.html`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await new Promise((ok) => setTimeout(ok, UP_WAIT_MS));
  }
  throw new Error('サーバーが起動しません');
}
