/**
 * 初めて来た人の流れの e2e（D341。kamo-flow.ts から分けた）: 最初の画面（1羽の一生の映像。D335・D438）と、
 * 1戦目のレースで、自分のカモが絵のどこにいるかが canvas に出ていること（動画の道具が自分のカモを追うため。D341）。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { BASE, TOKEN, launchBrowser, noOverflow, say } from './kit.ts';
import { touchFlow } from './touch.ts';

/** 図鑑の返事を遅らせる時間（ミリ秒）。そのあいだに、今日のカモを読みはじめるかを見る。 */
const ALBUM_DELAY_MS = 800;
/** 映像の次の場面を待つ時間（ミリ秒。1回りは11秒）。 */
const FILM_WAIT_MS = 30_000;
/** 止まった絵が動かないことを見ている、画面の描きかえの回数（約0.7秒）。 */
const STILL_FRAMES = 40;

/** 卵を割る（割れて卵の絵が消えるまで、ひびの字が変わるのを待ちながらたたく）。たたくのは卵の絵か、卵の下のボタン。 */
export async function hatch(page: Page, target = '[data-egg]'): Promise<void> {
  for (let k = 0; k < 8 && (await page.$('[data-egg]')); k++) {
    const before = (await page.textContent('[data-hint]').catch(() => null)) ?? '';
    await page.click(target).catch(() => null);
    await page
      .waitForFunction((t) => document.querySelector('[data-hint]')?.textContent !== t || !document.querySelector('[data-egg]'), before, { timeout: 3000 })
      .catch(() => null);
  }
}

/**
 * 初めて来た人の最初の画面（D335。開いた人の6〜8割が卵を割らずに帰っていた）: 卵の上で、1羽が卵からかえって G1 を勝つまでの映像が流れる（D438。前は、知らないカモたちのレース）。
 * 1画面目に、映像と卵がどちらも入る。KAMO CUP・今日のお知らせ（コースの状態）など、初めての人に分からない話は出さない。
 */
export async function firstScreenFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const height = 740;
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await page.waitForSelector('[data-demo-race]');
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const demo = await box('[data-demo-race]');
  const egg = await box('[data-egg]');
  assert.ok(demo.y + demo.height <= egg.y, '映像が卵の上にない');
  assert.ok(egg.y + egg.height <= height, `卵が1画面目に入っていない（${Math.round(egg.y + egg.height)}px）`);
  // 映像は動いている（絵が変わるのを待つ）
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-demo-race]')!;
    canvas.dataset.firstFrame = canvas.toDataURL();
  });
  await page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-demo-race]');
    return canvas !== null && canvas.toDataURL() !== canvas.dataset.firstFrame;
  });
  // 見えている字だけ（閉じた「遊び方とコツ」の中は数えない）
  assert.equal(
    await page
      .getByText(/KAMO CUP へ|今日のお知らせ/)
      .filter({ visible: true })
      .count(),
    0,
    '初めての人の卵の画面に、KAMO CUP・今日のお知らせが出ている',
  );
  await noOverflow(page, `初めての人の卵の画面（${width}px）`);
  // 5組のレビュー（D336）: 割る前は、0 の並ぶ帯（連続・実績・図鑑）と、今日の順位・お店のボタンを出さない。予想の入口も出さない（D349。予想はしまっておく）
  assert.equal(await page.locator('[data-album]').count(), 0, '初めての人の卵の画面に「連続・実績・図鑑」の帯がある');
  assert.equal(await page.locator('[data-shop], [data-week]').count(), 0, '初めての人の卵の画面に、お店・今日の順位のボタンがある');
  assert.equal(await page.locator('[data-predict]').count(), 0, '初めての人の卵の画面に、予想レースの入口がある（D349）');
  // 見出しは日付ではなく、何をめざすゲームか（D417。前の「得意は、陸・水・空のどれ？」は、クイズに見えた）。ボタンの下に、流れを3つ
  assert.match((await page.textContent('.first-head')) ?? '', /カモを育てて、G1 へ/, '初めての人の卵の見出しで、何をめざすゲームかが分からない');
  assert.match((await page.textContent('.demo-race')) ?? '', /カモの育成レース/, '映像の下に、何のゲームかの1行がない');
  assert.equal(await page.locator('[data-top-steps] li').count(), 3, '初めての人の卵の画面に、流れの3つがない');
  // 初めての人の上の帯は、言葉の切りかえだけ（D386。まだ使えない pt と「説明 ON」は、卵を割ってから）
  assert.equal(
    await page.locator('[data-pt-bar], [data-guide-toggle]').filter({ visible: true }).count(),
    0,
    '初めての人の卵の画面に、pt か説明のボタンが出ている',
  );
  assert.ok(await page.locator('[data-lang-top]').isVisible(), '初めての人の卵の画面に、言葉の切りかえがない');
  // 育てるゲームだと分かるように、きたえる場面と、G1 で1着の場面を見せる（D438）
  for (const words of ['うまれた！', '陸をきたえる', 'G1 に出走！', 'G1 で1着！'])
    await page.locator('[data-demo-words]', { hasText: words }).waitFor({ timeout: FILM_WAIT_MS });
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/first-goal-${width}.png` });
  // 卵の下の「卵を割る」のボタンだけで割れる（D386。前は黄色い字で、押せる物に見えなかった）。キーボードでも押せる
  const crack = page.locator('button[data-crack]');
  assert.match((await crack.textContent()) ?? '', /卵を割る/, '卵の下に「卵を割る」のボタンがない');
  await crack.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-hint]')?.textContent === 'コツン');
  // 割ると、映像は止まって名前の画面へ
  await hatch(page, '[data-crack]');
  await page.waitForSelector('[data-demo-race]', { state: 'detached', timeout: 10_000 });
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  await stillFlow(width);
  say(`${width}px: 初めての人の卵の画面に、1羽の一生の映像と卵が1画面に入る（D335・D438）`);
  await hitLandingFlow(width);
}

/** 動きを減らす設定の人には、映像を動かさず、1着の場面の絵だけを見せる（D438）。 */
async function stillFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP', reducedMotion: 'reduce' })).newPage();
  await page.goto(`${BASE}/duck.html`);
  await page.locator('[data-demo-words]', { hasText: 'G1 で1着！' }).waitFor();
  // 画面が STILL_FRAMES 回描かれるあいだ、絵が変わらないこと
  const moved = await page.evaluate(async (frames) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-demo-race]')!;
    const first = canvas.toDataURL();
    for (let k = 0; k < frames; k++) await new Promise((done) => requestAnimationFrame(done));
    return canvas.toDataURL() !== first;
  }, STILL_FRAMES);
  assert.equal(moved, false, '動きを減らす設定なのに、映像が動いている');
  await browser.close();
}

/**
 * 卵が出るまでの通信（D386）: 図鑑と今日のカモは、いっしょに読む（前は図鑑の返事を待ってから今日のカモを読んでいて、遅い回線で1往復ぶん待たせていた）。
 */
async function firstRequestsFlow(): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ locale: 'ja-JP' })).newPage();
  const log: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/kamo/season')) log.push('今日のカモを読む');
  });
  await page.route('**/api/kamo/album', async (route) => {
    await new Promise((done) => setTimeout(done, ALBUM_DELAY_MS));
    log.push('図鑑の返事');
    await route.continue();
  });
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  assert.deepEqual(log, ['今日のカモを読む', '図鑑の返事'], '図鑑の返事を待ってから、今日のカモを読んでいる（または2回読んでいる）');
  // 送れなかった引退の記録が端末にあれば、送ってから今日のカモを読む（先に読むと、引退したはずのカモが前のまま出る）
  await page.evaluate(() => localStorage.setItem('kamo_pending', '[{}]'));
  log.length = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/kamo/run')) log.push('記録を送り直す');
  });
  await page.reload();
  await page.waitForSelector('[data-egg]');
  assert.deepEqual(
    log.filter((x) => x !== '図鑑の返事'),
    ['記録を送り直す', '今日のカモを読む'],
    '記録を送り直す前に、今日のカモを読んでいる',
  );
  await browser.close();
  say('卵が出るまでに、図鑑と今日のカモをいっしょに読む（D386）');
}

/**
 * 的中カードのリンク（/h/合言葉）から来た人が「予想レースに参加する」を押すと、毎時の予想レースの画面が開く（D348。前は、版3でなくなった21時の予想の画面を開いていた）。
 * カードが見つからない合言葉でも、同じボタンが出る。
 */
async function hitLandingFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' })).newPage();
  await page.goto(`${BASE}/h/NOCARD00`);
  await page.click('[data-play]');
  await page.waitForSelector('.pick-race [data-pk]', { timeout: 15_000 });
  assert.match((await page.textContent('.pick-race h2')) ?? '', /毎時の予想レース|SG 予想レース/, '的中カードから、毎時の予想レースが開かない');
  await browser.close();
  say(`${width}px: 的中カードから来た人の「予想レースに参加する」で、毎時の予想レースが開く（D348）`);
}

/**
 * 1戦目のレース中、canvas に自分のカモの場所（絵の画素。data-mine="x,y"）が出ている（D341。ロング動画の道具が自分のカモを追って切り出すため）。
 */
export async function firstRaceMineFlow(width: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' })).newPage();
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await hatch(page);
  await page.waitForSelector('[data-name]');
  // 名前の「ほかの案」（D384）: 押すたびに、まだ見せていない名前が出る
  const names = new Set([await page.inputValue('[data-name]')]);
  for (let i = 0; i < 6; i++) {
    await page.click('[data-suggest]');
    names.add(await page.inputValue('[data-name]'));
  }
  assert.equal(names.size, 7, `ほかの案で同じ名前が出た: ${[...names].join('・')}`);
  await page.fill('[data-name]', 'オイカケ丸');
  await page.click('[data-go]');
  // デビュー戦は「おまかせで出走」の1回で走る（D364）
  await page.click('[data-auto]', { timeout: 20_000 });
  await page.waitForSelector('[data-skip]', { timeout: 30_000 });
  const mine = await page.waitForFunction(() => document.querySelector<HTMLCanvasElement>('[data-canvas]')?.dataset.mine ?? '', null, { timeout: 15_000 });
  assert.match(String(await mine.jsonValue()), /^\d+,\d+$/, 'レース中の canvas に、自分のカモの場所（data-mine）がない');
  // 1戦目の結果まで来たら「1戦目」を数える（D343。前は結果の画面でレース前のカモ（0戦）を見ていて、2戦目の結果まで数えていなかった）
  const before = await raceOneCount();
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  await expectRaceOne(before + 1);
  await backFlow(page);
  await browser.close();
  await firstRequestsFlow();
  await touchFlow();
  say(`${width}px: レース中、自分のカモの場所が canvas に出ている（D341）。1戦目の結果で「1戦目」を数える（D343）。「戻る」でゲームの外に出ない（D345）`);
}

/**
 * スマホの「戻る」でゲームの外に出ない（D345。画面を切りかえても履歴に残さず、出走前で戻るとゲームの外に出ていた）。
 * 開いているシートは閉じる → ほかの画面は今日のカモの画面へ → 今日のカモの画面からは、ふつうに外へ。
 */
async function backFlow(page: Page): Promise<void> {
  const game = page.url();
  // 結果の画面で戻ると、今日のカモの画面に、走ったあとの戦績（1戦）が出る（前のカモのまま 0戦で出さない。レビューの指摘）
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForSelector('.season-box', { timeout: 10_000 });
  assert.equal(page.url(), game, '結果の画面で「戻る」を押すと、ゲームの外に出た');
  assert.match((await page.textContent('.season-box')) ?? '', /1戦\d勝/, '結果の画面で戻ると、今日のカモの戦績が走る前のまま');
  assert.match((await page.textContent('[data-run]')) ?? '', /2戦目/, '結果の画面で戻ると、次が2戦目にならない');
  assert.equal(await page.locator('[data-predict]').count(), 0, '今日のカモの画面に、予想の入口がある（D400）');
  await page.click('[data-run]');
  await page.waitForSelector('[data-start]', { state: 'attached', timeout: 20_000 });
  await page.click('[data-pt-bar]');
  await page.waitForSelector('dialog.sheet');
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForSelector('dialog.sheet', { state: 'detached', timeout: 5000 });
  assert.equal(page.url(), game, '出走前のシートで「戻る」を押すと、ゲームの外に出た');
  assert.ok(await page.$('[data-start]'), '出走前のシートで「戻る」を押すと、出走前の画面でなくなった');
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForSelector('.season-box', { timeout: 10_000 });
  assert.equal(page.url(), game, '出走前で「戻る」を押すと、ゲームの外に出た');
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForURL((url) => url.href !== game, { timeout: 5000 });
}

/** 数えが届くのを待つ長さ（ミリ秒）と、見に行く間（ミリ秒）。 */
const COUNT_WAIT_MS = 5000;
const COUNT_POLL_MS = 200;

/** 管理の数えで、「1戦目」まで走った人の数（日ごとの数の合計。e2e は時計を何日も進めるので）。 */
async function raceOneCount(): Promise<number> {
  const rep = (await (await fetch(`${BASE}/api/admin/kamo/counts?days=30`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as {
    counts: Record<string, number>;
  }[];
  return rep.reduce((a, d) => a + (d.counts.race1 ?? 0), 0);
}

/** 「1戦目」の数が want になるまで待って確かめる（数えは画面から送りっぱなしなので、届くまで少し待つ）。 */
async function expectRaceOne(want: number): Promise<void> {
  const until = Date.now() + COUNT_WAIT_MS;
  let got = await raceOneCount();
  while (got !== want && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, COUNT_POLL_MS));
    got = await raceOneCount();
  }
  assert.equal(got, want, '1戦目の結果まで来たのに、「1戦目」が数えられていない');
}
