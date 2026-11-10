/**
 * 完成イメージの資料（docs/sample/index.html）を PDF にする。各ページの画像も書き出して見た目を確かめる。
 * 使い方: tsx scripts/build-sample-pdf.ts [ページ画像の出力先]
 * 先に tsx scripts/sample-shots.ts で画面の画像を作っておく。
 */
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const shots = process.argv[2];
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1123, height: 794 }, deviceScaleFactor: 2 });
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('requestfailed', (r) => errors.push(`読み込み失敗: ${r.url()}`));
await page.goto(pathToFileURL(resolve('docs/sample/index.html')).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.pdf({ path: 'docs/sample/masaka-chukei-sample.pdf', format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true });
if (shots) {
  mkdirSync(shots, { recursive: true });
  const pages = await page.$$('.page');
  for (let i = 0; i < pages.length; i++) await pages[i]!.screenshot({ path: `${shots}/page-${String(i + 1).padStart(2, '0')}.png` });
  process.stdout.write(`ページ画像 ${pages.length} 枚\n`);
}
await browser.close();
if (errors.length) process.stderr.write(errors.join('\n') + '\n');
process.stdout.write('PDF: docs/sample/masaka-chukei-sample.pdf\n');
