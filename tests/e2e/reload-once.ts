/**
 * デプロイ直後に、画面のファイルが見つからないとき（ひとつ前の HTML が、もうないファイルを読みに行く。D432 で本番の5回に2回）の e2e。
 * 自動で1回だけ開き直して続きへ進む。直らないときは、くり返さずに読み込み中の画面のまま止まる。
 */
import assert from 'node:assert/strict';
import type { Browser } from 'playwright';
import { BASE, launchBrowser, say } from './kit.ts';

/** 開き直してから、次の開き直しがないと見なすまで（ミリ秒。開き直す前の待ちの1秒より、じゅうぶん長く）。 */
const QUIET_MS = 4000;
/** 開き直しが済むまで待つ時間（ミリ秒）。 */
const BACK_MS = 15_000;
/** はじめの1回と、開き直しの1回。 */
const OPENS_ONCE = 2;

/** 画面のファイル（files）が、はじめの missing 回だけ見つからないページを開く。何回開いたかを数える。 */
async function open(browser: Browser, path: string, { files, missing }: { files: string; missing: number }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 740 }, locale: 'ja-JP', serviceWorkers: 'block' });
  const page = await context.newPage();
  let opened = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) opened += 1;
  });
  await context.route(files, async (route) => {
    await (opened <= missing ? route.fulfill({ status: 404, body: 'Not Found' }) : route.continue());
  });
  await page.goto(`${BASE}${path}`);
  return { context, page, opens: () => opened };
}

/** 1回だけ自動で開き直すことの確かめ。 */
export async function reloadOnceFlow(): Promise<void> {
  const browser = await launchBrowser();
  for (const files of ['**/assets/duck-*.js', '**/assets/duck-*.css']) {
    const { context, page, opens } = await open(browser, '/duck.html', { files, missing: 1 });
    await page.waitForFunction(() => document.querySelector('[data-egg]') !== null && getComputedStyle(document.body).marginTop === '0px', null, {
      timeout: BACK_MS,
    });
    assert.equal(opens(), OPENS_ONCE, `${files} が1回見つからないとき、開き直しは1回のはず`);
    await context.close();
  }
  const life = await open(browser, '/umaretara', { files: '**/assets/life-*.js', missing: 1 });
  await life.page.waitForTimeout(QUIET_MS);
  assert.equal(life.opens(), OPENS_ONCE, '「競走ガモに生まれたら」が、開き直されない');
  await life.context.close();
  // ずっと見つからなければ、1回で止まる。広告や字のファイル（ほかのサイト）が読めないだけなら、開き直さない
  const lost = await open(browser, '/duck.html', { files: '**/assets/duck-*.js', missing: Number.POSITIVE_INFINITY });
  await lost.page.waitForTimeout(QUIET_MS);
  assert.equal(lost.opens(), OPENS_ONCE, '直らないのに、何度も開き直している');
  assert.ok(await lost.page.isVisible('.boot'), '読み込み中の画面がない');
  await lost.context.close();
  const fonts = await open(browser, '/duck.html', { files: 'https://fonts.googleapis.com/**', missing: Number.POSITIVE_INFINITY });
  await fonts.page.waitForSelector('[data-egg]');
  await fonts.page.waitForTimeout(QUIET_MS);
  assert.equal(fonts.opens(), 1, '字のファイルが読めないだけで、開き直している');
  await fonts.context.close();
  await browser.close();
  say('画面のファイルが見つからないとき、1回だけ自動で開き直す');
}
