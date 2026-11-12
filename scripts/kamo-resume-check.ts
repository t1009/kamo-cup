/**
 * KAMO CUP: 遊んでいる途中で開き直すと、続きから遊べることを確かめる（開発用。R9）。
 * 使い方: npm run build してから tsx scripts/kamo-resume-check.ts
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const PORT = 8797;
const BASE = `http://localhost:${PORT}`;
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], { env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x' }, stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/duck.html`)).ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 500)); }
  const b = await chromium.launch({ channel: 'msedge' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE}/duck.html`);
  for (let k = 0; k < 8 && !(await page.$('.intro')); k++) { await page.click('[data-egg]').catch(() => undefined); await page.waitForTimeout(200); }
  await page.waitForSelector('[data-go]');
  await page.click('[data-go]');
  await page.click('[data-t="run"]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 8000 });
  await page.click('[data-f="pan"]');
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 8000 });
  await page.click('[data-start]');
  await page.click('[data-skip]');
  await page.click('[data-next]');
  await page.waitForTimeout(300);
  const before = await page.textContent('.res-head');
  await page.reload();
  await page.waitForSelector('.res-head');
  const after = await page.textContent('.res-head');
  process.stdout.write(`before reload: ${before}\nafter reload: ${after}\nerrors: ${errs.length}\n`);
  if (before !== after || errs.length) process.exitCode = 1;
  await b.close();
} finally { server.kill(); }
