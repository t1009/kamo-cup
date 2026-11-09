/**
 * HTML をスクリーンショットに撮る（Playwright + Windows に入っている Edge）。
 * 使い方: tsx scripts/shoot.ts <html> <出力png> [幅] [高さ] [fullPage:1|0] [deviceScaleFactor]
 */
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , src, out, w = '390', h = '844', full = '1', dpr = '1'] = process.argv;
if (!src || !out) {
  process.stderr.write('使い方: tsx scripts/shoot.ts <html|url> <out.png> [w] [h] [full] [dpr]\n');
  process.exit(1);
}
const url = /^https?:/.test(src) ? src : pathToFileURL(resolve(src.split('?')[0]!)).href + (src.includes('?') ? '?' + src.split('?')[1] : '');
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: Number(dpr) });
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, fullPage: full === '1' });
await browser.close();
if (errors.length) process.stderr.write('ページのエラー:\n' + errors.join('\n') + '\n');
process.stdout.write(`撮影: ${out}\n`);
