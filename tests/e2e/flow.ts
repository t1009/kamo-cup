/**
 * 画面の通しテスト（Playwright + Windows の Edge）。
 * 「お題に挑む → 回答 → 締切 → 集計 → 結果表示 → シェア」を本物の画面で通し、各画面のスクリーンショットを撮る。
 *
 * 使い方: npm run build してから npm run test:e2e
 * スクリーンショット: docs/images/app/（E2E_WIDTH・E2E_SHOTS で幅と保存先を変えられる）
 */
import { chromium, request, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const PORT = Number(process.env.E2E_PORT ?? 8799);
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'e2e-token';
const SHOTS = process.env.E2E_SHOTS ?? 'docs/images/app';
const WIDTH = Number(process.env.E2E_WIDTH ?? 390);
// 試験の「今」を 2026-11-17（火）12:00 にそろえる（実際の時刻に左右されないように）
const offset = Date.parse('2026-11-17T12:00:00+09:00') - Date.now();

mkdirSync(SHOTS, { recursive: true });
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: TOKEN, HASH_SALT: 'e2e', ALLOW_CLOCK: '1', MIN_RANK_DAYS: '1', PUBLIC_ORIGIN: BASE, CLOCK_OFFSET_MS: String(offset) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

const step = (msg: string) => process.stdout.write(`- ${msg}\n`);

async function waitServer(): Promise<void> {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/today`)).ok) return;
    } catch {
      /* まだ起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`サーバーが起動しませんでした\n${serverLog}`);
}

async function admin(path: string, body: unknown) {
  const r = await fetch(`${BASE}${path}`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(r.status, 200, `${path} が失敗: ${await r.clone().text()}`);
  return r.json() as Promise<{ settled?: number[]; now?: string }>;
}

async function shot(page: Page, name: string, full = true) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
}

const errors: string[] = [];
try {
  await waitServer();
  step('サーバー起動');
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 844 }, userAgent: 'e2e-main-player', locale: 'ja-JP' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('fonts.g') && errors.push(m.text()));

  // 1. お題に挑む
  await page.goto(BASE);
  await page.waitForSelector('.opt');
  const title = await page.textContent('.odai h1');
  assert.ok(title && title.length > 5, 'お題が表示される');
  await shot(page, '01-home', false);
  await shot(page, '01-home-full');
  step(`お題を表示: ${title}`);

  // 2. 回答（選択肢 → どんぐり80 → 理屈ふだ → 賭ける）
  await page.click('[data-opt="1"]');
  await page.click('[data-a="7"]');
  await page.click('[data-r]');
  const goText = await page.textContent('[data-go]');
  assert.match(goText ?? '', /80個 賭ける/);
  await page.click('[data-go]');
  await page.waitForSelector('.ticket');
  const odaiId = Number((await page.textContent('.odai .no'))!.match(/#(\d+)/)![1]);
  await shot(page, '02-after-bet', false);
  step(`賭けた（#${odaiId}）`);

  // ほかの参加者11人（API から。端末と UA を変える）
  for (let i = 0; i < 11; i++) {
    const rc = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { 'user-agent': `e2e-player-${i}`, 'x-device': `e2e-dev-${i}` } });
    await rc.get('/api/today');
    const r = await rc.post('/api/bet', { data: { odaiId, option: i % 3, stake: 10 * (1 + (i % 10)) } });
    assert.equal(r.status(), 200, await r.text());
    await rc.dispose();
  }
  step('ほかの11人が賭けた');

  // 3. 霧（20:30）
  await admin('/api/admin/clock', { addMs: 8.5 * 3600e3 });
  await page.goto(BASE);
  await page.waitForSelector('.opt');
  assert.ok(await page.isVisible('text=霧で見えない'), '霧でオッズが隠れる');
  await shot(page, '03-fog', false);
  step('霧が出た');

  // 4. 締切 → 集計
  const t = await admin('/api/admin/clock', { addMs: 0.5 * 3600e3 + 1000 });
  assert.deepEqual(t.settled, [odaiId], '締切で精算される');
  step('締切・集計');

  // 5. 結果表示
  await page.goto(`${BASE}/r/${odaiId}`);
  await page.waitForSelector('.badge');
  await page.waitForFunction(() => document.querySelectorAll('.step.wait').length === 0, null, { timeout: 10000 });
  await page.waitForTimeout(800); // 表示の切り替え（0.4秒）が終わるのを待つ
  const headline = await page.textContent('.boast');
  assert.match(headline ?? '', /12人中/);
  await shot(page, '04-result', false);
  await shot(page, '04-result-full');
  step(`結果: ${headline?.replace(/\s+/g, ' ')}`);

  // 6. シェア
  await page.click('text=カードにする');
  await page.waitForSelector('.card-prev img');
  const shareText = await page.inputValue('textarea.share-text');
  assert.match(shareText, new RegExp(`/s/${odaiId}/(hitori|masaka|atari|hazure|zenmetsu)`));
  await shot(page, '05-card', false);
  const shareUrl = shareText.split('\n').pop()!;
  const landing = await (await fetch(shareUrl)).text();
  assert.match(landing, /og:image" content="http:\/\/localhost:8799\/og\/\d+\/\w+\.png"/);
  const og = landing.match(/og:image" content="([^"]+)"/)![1]!;
  const png = await fetch(og);
  assert.equal(png.headers.get('content-type'), 'image/png');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${SHOTS}/06-og.png`, new Uint8Array(await png.arrayBuffer()));
  step(`シェア: ${shareUrl}（OGP 画像あり）`);

  // 7. 検証・ほかの画面
  await page.goto(`${BASE}/verify/${odaiId}`);
  await page.waitForSelector('text=一致しました');
  step('ハッシュの検証: 一致');
  for (const [path, name] of [['/diary', '07-diary'], ['/rank', '08-rank'], ['/room', '09-rooms'], ['/box', '10-box'], ['/help', '11-help']] as const) {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('.res-head');
    await shot(page, name, false);
  }
  // ルームを作る
  await page.goto(`${BASE}/room`);
  await page.click('[data-new]');
  await page.waitForSelector('[data-copy]');
  await shot(page, '12-room', false);
  // 次のお題が出ている
  await page.goto(BASE);
  await page.waitForSelector('.opt');
  const next = Number((await page.textContent('.odai .no'))!.match(/#(\d+)/)![1]);
  assert.equal(next, odaiId + 1, '次のお題が受付中');
  step('次のお題が受付中');

  assert.deepEqual(errors, [], `画面のエラー: ${errors.join('\n')}`);
  await browser.close();
  process.stdout.write('通しテスト: すべて成功\n');
} catch (e) {
  process.stderr.write(`通しテスト: 失敗\n${(e as Error).stack}\n--- サーバーのログ ---\n${serverLog}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
}
