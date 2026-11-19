/**
 * 人と人の対戦（挑戦状・いっせいレース。D107）の画面を撮る（確認用）。2人ぶんのブラウザで遊ぶ。
 * 使い方: npm run build してから tsx scripts/duck-vs-shots.ts [出力先]
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] ?? 'docs/sample/duck';
const PORT = 8797;
const BASE = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x', ALLOW_CLOCK: '1', RATE_LIMIT_PER_MIN: '1000' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);
const W = Number(process.env.DUCK_W ?? 390);
const LANG = process.env.DUCK_LANG ? `?lang=${process.env.DUCK_LANG}` : '';

/** 今週の画面から、対戦のメニューを開く（D118。対戦のボタンはメニューにまとめた）。 */
async function openVs(page: Page): Promise<void> {
  await page.waitForSelector('[data-versus], [data-live]');
  if (await page.$('[data-versus]')) await page.click('[data-versus]');
  await page.waitForSelector('[data-live]');
}

/** 卵を割って名前をつける。 */
async function hatch(p: Page, name: string): Promise<void> {
  await p.waitForSelector('[data-egg]');
  for (let i = 0; i < 10 && !(await p.$('[data-name]')); i++) {
    await p.click('[data-egg]').catch(() => undefined);
    await p.waitForTimeout(150);
  }
  await p.fill('[data-name]', name);
  await p.click('[data-go]');
}

/** 出走前の手順をして走り、今週の画面まで。 */
async function runToHome(p: Page): Promise<void> {
  await p.waitForSelector('[data-t]');
  if (await p.$('[data-o="0"]')) await p.click('[data-o="0"]');
  await p.click('[data-t="run"]');
  await p.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
  await p.click('[data-f="pan"]');
  await p.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
  await p.click('[data-start]');
  await p.waitForSelector('canvas');
  await p.click('[data-skip]');
  await p.waitForSelector('[data-next]');
  await p.click('[data-next]');
  if (await p.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await p.click('[data-go]');
  await p.waitForSelector('[data-versus]');
}

try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({ channel: 'msedge' });
  const errors: string[] = [];
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    return p;
  };
  const a = await open();
  const b = await open();
  await a.goto(`${BASE}/duck.html${LANG}`);
  await hatch(a, 'ガー子');
  await runToHome(a);
  await a.locator('.vs-box').scrollIntoViewIfNeeded();
  await a.screenshot({ path: `${OUT}/v01-vs-box.png` });
  await openVs(a);
  await a.screenshot({ path: `${OUT}/v01b-vs-menu.png` });
  await a.click('[data-duel-new]');
  await a.waitForSelector('[data-vt]');
  await a.click('[data-vt="swim"]');
  await a.click('[data-vc="sashi"]');
  await a.screenshot({ path: `${OUT}/v02-duel-new.png`, fullPage: true });
  await a.click('[data-go]');
  await a.waitForSelector('.duel-link');
  const link = ((await a.textContent('.duel-link')) ?? '').trim().replace(/^https?:\/\/[^/]+/, BASE);
  await a.screenshot({ path: `${OUT}/v03-duel-share.png` });
  say('挑戦状を作った');
  await b.goto(`${link}${LANG}`);
  await b.waitForSelector('[data-hatch]');
  await b.screenshot({ path: `${OUT}/v04-duel-landing.png` });
  await b.click('[data-hatch]');
  await hatch(b, 'ポチャ丸');
  await b.waitForSelector('[data-vt]');
  await b.screenshot({ path: `${OUT}/v05-duel-prep.png`, fullPage: true });
  await b.click('[data-go]');
  await b.waitForSelector('canvas');
  await b.waitForTimeout(4000);
  await b.screenshot({ path: `${OUT}/v06-duel-race.png` });
  await b.click('[data-skip]');
  await b.waitForSelector('.res-head');
  await b.waitForTimeout(300);
  await b.screenshot({ path: `${OUT}/v07-duel-result.png`, fullPage: true });
  say('挑戦状を受けた');
  await b.click('[data-back]');
  await runToHome(b);
  await a.click('[data-back]');
  await a.waitForSelector('.duel-row');
  await a.locator('.vs-box').scrollIntoViewIfNeeded();
  await a.screenshot({ path: `${OUT}/v08-vs-box-result.png` });
  // いっせいレース
  await openVs(a);
  await a.click('[data-live]');
  await a.waitForSelector('[data-ready]');
  await openVs(b);
  await b.click('[data-live]');
  await b.waitForSelector('[data-ready]');
  await a.waitForFunction(() => document.querySelectorAll('.live-members tr').length === 2, undefined, { timeout: 5000 });
  await a.click('[data-vt="fly"]');
  await a.click('[data-ready]');
  await a.waitForTimeout(1800);
  await a.screenshot({ path: `${OUT}/v09-live-lobby.png` });
  await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: 31_000 }),
  });
  await b.waitForSelector('text=手順を決める時間', { timeout: 5000 }).catch(() => undefined);
  await b.waitForTimeout(600);
  await b.screenshot({ path: `${OUT}/v10-live-prep.png` });
  await b.click('[data-ready]');
  for (const [k, p] of [a, b].entries()) {
    await p.waitForSelector('canvas', { timeout: 10000 });
    if (k === 0) {
      await p.waitForTimeout(4000);
      await p.screenshot({ path: `${OUT}/v11-live-race.png` });
    }
    await p.click('[data-skip]');
    await p.waitForSelector('.res-head');
  }
  await a.waitForTimeout(300);
  await a.screenshot({ path: `${OUT}/v12-live-result.png`, fullPage: true });
  say('いっせいレース');
  // 仲間の部屋（D111）
  await a.click('[data-back]');
  await openVs(a);
  await a.click('[data-room-new]');
  await a.waitForSelector('.room-code');
  const code = ((await a.textContent('.room-code')) ?? '').trim();
  await b.click('[data-back]');
  await b.goto(`${BASE}/duck.html?room=${code}${LANG ? `&${LANG.slice(1)}` : ''}`);
  await b.waitForSelector('.room-code');
  await a.waitForSelector('[data-start-room]:not([disabled])', { timeout: 5000 });
  await a.waitForTimeout(600);
  await a.screenshot({ path: `${OUT}/v13-room-lobby.png`, fullPage: true });
  await b.screenshot({ path: `${OUT}/v14-room-guest.png` });
  say('仲間の部屋');
  await browser.close();
  if (errors.length) throw new Error(`画面のエラー: ${errors.join('\n')}`);
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
  process.exit();
}
