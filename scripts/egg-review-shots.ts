/**
 * 卵の画面の見直し用のスクショ（D325）。はじめての人の卵の画面と、前の日に遊んで引退させた人が、次の日の0時12分に開いた卵の画面を、スマホの幅で撮る。
 * 持ち主の「卵の画面の見直しをお願いします」（14羽遊んだ人が、次の日の0時すぎに開いて、卵を割らずに帰った）。
 * 使い方: npm run build してから npx tsx scripts/egg-review-shots.ts [出力のフォルダ（既定 docs/reviews/egg-2026-11-26）]
 */
import { chromium, type Browser, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { say } from './shorts-kit.ts';

const OUT = process.argv[2] ?? 'docs/reviews/egg-2026-11-26';
const PORT = 8798;
const BASE = `http://localhost:${PORT}`;

/** サーバーの時計を、日本時間のその時刻へ進める（ローカルのサーバーだけ）。 */
async function clockTo(iso: string): Promise<void> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: 0 }),
  });
  const now = Date.parse(((await r.json()) as { now: string }).now);
  await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, Date.parse(iso) - now) }),
  });
}

/** 卵を割って名前をつけ、1戦だけ走って、自分で引退させる（引退カードまで）。 */
async function playOneAndRetire(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 10 && !(await page.$('[data-name]')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.fill('[data-name]', name);
  await page.press('[data-name]', 'Enter');
  // デビュー戦は「おまかせで出走」の1回で走る（D364）
  await page.click('[data-auto]', { timeout: 15_000 });
  await page.waitForSelector('[data-skip]', { timeout: 15_000 });
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await page.click('[data-next]');
  // 勝ち上がったときの合間の画面・ひとやすみ（D254）を通って、出走前の画面へ
  for (let k = 0; k < 40 && !(await page.$('[data-retire]')); k++) {
    if (await page.$('[data-ad-skip]')) await page.click('[data-ad-skip]').catch(() => undefined);
    else if (await page.$('[data-go]')) await page.click('[data-go]').catch(() => undefined);
    await page.waitForTimeout(300);
  }
  await page.click('[data-retire]');
  await page.click('[data-yes]');
  await page.waitForSelector('[data-ending]');
  await page.click('[data-end-skip]');
  await page.click('[data-end-next]');
  await page.waitForSelector('[data-qs]');
  await page.click('[data-qs="run"]');
  await page.click('[data-qw="hare"]');
  await page.click('[data-qt]');
  await page.click('[data-answer]');
  await page.waitForSelector('[data-answers]');
  await page.click('[data-end-skip]');
  await page.click('[data-end-next]');
  await page.waitForSelector('.card-png', { timeout: 60_000 });
}

mkdirSync(OUT, { recursive: true });
/** 撮影のブラウザ（途中で失敗しても閉じる）。 */
let browser: Browser | null = null;
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x', ALLOW_CLOCK: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP' });
  const page = await ctx.newPage();
  // 1日目（11/27 の夜。サーバーの時計は進めることしかできないので、今より先の日にする）: はじめての人の卵の画面 → 2羽遊んで引退
  await clockTo('2026-11-27T23:00:00+09:00');
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(OUT, 'egg-first-visit.png') });
  await page.screenshot({ path: join(OUT, 'egg-first-visit-full.png'), fullPage: true });
  await playOneAndRetire(page, 'イチゴ');
  // 2日目の0時12分に開く（14羽の人と同じ時刻）
  await clockTo('2026-11-28T00:12:00+09:00');
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg], .season-box, [data-next-egg]', { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(OUT, 'egg-next-day.png') });
  await page.screenshot({ path: join(OUT, 'egg-next-day-full.png'), fullPage: true });
  say(`卵の画面: ${OUT}`);
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
