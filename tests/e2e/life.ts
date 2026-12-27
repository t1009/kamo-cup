/**
 * 「競走ガモに生まれたら」（D430）の e2e: 名前を入れて押す → 映像 → 結果のカード → シェアのリンク・もう一度・ゲームへ。
 * リンクから来た人には、先にその一生のカードを見せる。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { BASE, TOKEN, launchBrowser, noOverflow, say } from './kit.ts';

/** 数えが届くのを待つ長さ（ミリ秒）と、見に行く間（ミリ秒）。 */
const COUNT_WAIT_MS = 5000;
const COUNT_POLL_MS = 200;
/** 映像を最後まで流したときに待つ長さ（ミリ秒。映像は31秒）。 */
const FILM_WAIT_MS = 60_000;

/** 画面の撮影（E2E_SHOTS があるときだけ）。 */
async function shoot(page: Page, name: string): Promise<void> {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/life-${name}.png` });
}

/** この30日の、出来事ごとの人数の合計。 */
async function counted(name: string): Promise<number> {
  const rows = (await (await fetch(`${BASE}/api/admin/kamo/counts?days=30`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as {
    counts: Record<string, number>;
  }[];
  return rows.reduce((sum, row) => sum + (row.counts[name] ?? 0), 0);
}

/** その出来事の人数が want になるまで待って確かめる。 */
async function expectCount(name: string, want: number): Promise<void> {
  const until = Date.now() + COUNT_WAIT_MS;
  while ((await counted(name)) !== want && Date.now() < until) await new Promise((done) => setTimeout(done, COUNT_POLL_MS));
  assert.equal(await counted(name), want, `「${name}」の数`);
}

/** キャンバスに何か描いてあるか（全部同じ色でないか）。 */
const drawn = (page: Page, selector: string): Promise<boolean> =>
  page.locator(selector).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return new Set(new Uint32Array(data.buffer)).size > 2;
  });

/** 名前を入れてから、シェア・もう一度・ゲームへ行くまで。 */
async function bornFlow(width: number, height: number, watchAll: boolean): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height }, locale: 'ja-JP' })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  const before = await counted('life_end');
  await page.goto(`${BASE}/umaretara`);
  const submit = page.getByRole('button', { name: '生まれる', exact: true });
  const box = (await submit.boundingBox())!;
  assert.ok(box.y + box.height <= height, `「生まれる」が1画面目に入っていない（${String(Math.round(box.y + box.height))}px）`);
  await noOverflow(page, `生まれたらのはじめの画面（${String(width)}px）`);
  await shoot(page, `top-${String(width)}`);
  // 使えない名前は、理由を出して始めない
  await page.fill('[name=duck]', 'カモ1');
  await submit.click();
  assert.match((await page.textContent('[data-note]')) ?? '', /数字や記号は使えません/);
  await page.fill('[name=duck]', 'だんご');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-screen]', { state: 'visible' });
  const film = (await page.locator('[data-screen]').boundingBox())!;
  assert.ok(film.y + film.height <= height, `映像の下の語りが、画面に入っていない（${String(Math.round(film.y + film.height))}px）`);
  assert.ok(await drawn(page, '[data-screen]'), '映像が描かれていない');
  await page.click('[data-sound]');
  assert.equal(await page.textContent('[data-sound]'), '音を消す');
  await page.click('[data-sound]');
  if (!watchAll) await page.click('[data-skip]');
  await page.waitForSelector('[data-card]', { state: 'visible', timeout: FILM_WAIT_MS });
  await noOverflow(page, `生まれたらの結果（${String(width)}px）`);
  await shoot(page, `result-${String(width)}`);
  assert.ok(await drawn(page, '[data-card]'), 'カードが描かれていない');
  assert.match((await page.textContent('[data-sentence]')) ?? '', /^だんごは、.+一生でした$/);
  assert.match((await page.textContent('[data-after]')) ?? '', /^\d+戦\d+勝。その後、/);
  const post = new URL((await page.getAttribute('[data-post]', 'href'))!);
  assert.match(post.searchParams.get('text') ?? '', /だんごは、.+一生でした（約[\d,]+羽に1羽）\n#競走ガモに生まれたら/);
  assert.equal(post.searchParams.get('url'), `${BASE}/umaretara?n=${encodeURIComponent('だんご')}`);
  await expectCount('life_end', before + 1);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]);
  assert.equal(download.suggestedFilename(), 'umaretara.png');
  // もう一度生まれると、2回目の一生のリンクになる
  await page.click('[data-again]');
  await page.click('[data-skip]');
  assert.equal(new URL(page.url()).searchParams.get('r'), '1');
  await page.click('[data-other]');
  assert.equal(new URL(page.url()).search, '');
  await page.click('[data-form] button');
  await page.click('[data-skip]');
  await page.click('a.button[href="/?via=umaretara"]');
  await page.waitForSelector('[data-egg]');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 「競走ガモに生まれたら」で、名前から結果のカード・もう一度・ゲームまで行ける（D430）`);
}

/** 一生のリンクから来た人の画面。 */
async function linkFlow(width: number, height: number): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height }, locale: 'ja-JP' })).newPage();
  await page.route('**/api/kamo/ev', (route) => route.abort()); // いっしょに走る bornFlow の数えに混ざらないように
  await page.goto(`${BASE}/umaretara?n=${encodeURIComponent('つくね')}&r=22`);
  await page.waitForSelector('[data-shared]', { state: 'visible' });
  assert.ok(await drawn(page, '[data-shared-card]'), 'リンクの一生のカードが描かれていない');
  await noOverflow(page, `一生のリンク（${String(width)}px）`);
  await shoot(page, `link-${String(width)}`);
  const image = await page.getAttribute('meta[property="og:image"]', 'content');
  const response = await fetch(new URL(new URL(image!).pathname, BASE));
  assert.equal(response.headers.get('content-type'), 'image/png');
  await page.click('[data-watch]');
  await page.click('[data-skip]');
  assert.match((await page.textContent('[data-sentence]')) ?? '', /^つくねは、/);
  assert.equal(new URL(page.url()).searchParams.get('r'), '22', '見た一生と、リンクの回がちがう');
  await browser.close();
  say(`${String(width)}px: 一生のリンクから、その一生のカードと映像が見られる（D430）`);
}

/** 「競走ガモに生まれたら」の流れ（大きい幅では最後まで流し、小さい幅ではとばす）。 */
export async function lifeFlows(): Promise<void> {
  await Promise.all([bornFlow(390, 660, true), linkFlow(320, 568)]);
  await bornFlow(320, 568, false);
}
