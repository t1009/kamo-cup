/**
 * 「さわった」の数え（D391）の e2e: 開いただけでは送らず、人が画面を動かしたら1回だけ送る。
 */
import assert from 'node:assert/strict';
import { BASE, launchBrowser, say } from './kit.ts';

/** 初めての人が開いて、さわらずに待ち、そのあとマウスとキーで動かす。 */
export async function touchFlow(): Promise<void> {
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 600 }, locale: 'ja-JP' })).newPage();
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/kamo/ev')) sent.push((r.postDataJSON() as { name: string }).name);
  });
  const touches = (): number => sent.filter((name) => name === 'touch').length;
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  // プログラムが動かしたスクロールは、さわったことにしない
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        addEventListener('scroll', () => requestAnimationFrame(() => resolve()), { once: true });
        scrollTo(0, 200);
      }),
  );
  assert.ok(sent.includes('open'), '「開いた」が送られていない');
  assert.equal(touches(), 0, 'さわっていないのに「さわった」を送った');
  const first = page.waitForRequest((r) => r.url().endsWith('/api/kamo/ev') && (r.postData() ?? '').includes('"touch"'), { timeout: 5000 });
  await page.mouse.move(100, 200);
  await first;
  await page.mouse.move(150, 260);
  await page.keyboard.press('Tab');
  // 卵をたたいた知らせまで待つ（それより前にさわった分は、もう送り終わっている）
  const tapped = page.waitForRequest((r) => (r.postData() ?? '').includes('"egg_tap"'), { timeout: 5000 });
  await page.click('[data-crack]');
  await tapped;
  assert.equal(touches(), 1, '「さわった」を2回以上送った');
  await browser.close();
  say('開いただけでは「さわった」を送らず、人が動かしたら1回だけ送る（D391）');
}
