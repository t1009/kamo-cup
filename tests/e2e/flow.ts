/**
 * 画面の通しテスト（Playwright + Windows の Edge）。
 * 「お題に挑む → 回答 → 締切 → 報告・確定（集計） → 結果表示 → シェア」を本物の画面で通し、各画面のスクリーンショットを撮る。
 * お試し運用の招待コード・予想カード・感想・数字も通す。
 *
 * 使い方: npm run build してから npm run test:e2e
 * スクリーンショット: docs/images/app/（E2E_WIDTH・E2E_SHOTS で幅と保存先を変えられる）
 */
import { chromium, request, type Browser, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const PORT = Number(process.env.E2E_PORT ?? 8799);
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'e2e-token';
const INVITE = 'E2E-TV';
const SHOTS = process.env.E2E_SHOTS ?? 'docs/images/app';
const WIDTH = Number(process.env.E2E_WIDTH ?? 390);
const HOUR = 3600e3;
// 試験の「今」を 2026-11-11（水）12:00 にそろえる（実際の時刻に左右されないように）
const offset = Date.parse('2026-11-11T12:00:00+09:00') - Date.now();

mkdirSync(SHOTS, { recursive: true });
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: {
    ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: TOKEN, HASH_SALT: 'e2e', ALLOW_CLOCK: '1', MIN_RANK_DAYS: '1',
    PUBLIC_ORIGIN: BASE, CLOCK_OFFSET_MS: String(offset), INVITE_CODES: INVITE, RATE_LIMIT_PER_MIN: '1000',
  },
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

async function admin<T = { closed?: number[]; opened?: number[]; now?: string }>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(r.status, 200, `${path} が失敗: ${await r.clone().text()}`);
  return r.json() as Promise<T>;
}

async function shot(page: Page, name: string, full = true) {
  await page.evaluate(() => document.fonts.ready);
  // お知らせ（2.6秒で消える）が写りこまないよう待つ
  await page.waitForSelector('.toast', { state: 'detached', timeout: 5000 }).catch(() => undefined);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
}

/** API から遊ぶほかの参加者。 */
async function player(i: number) {
  const rc = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { 'user-agent': `e2e-player-${i}`, 'x-device': `e2e-dev-${i}`, 'x-forwarded-for': `198.51.${i}.7` } });
  await rc.get('/api/today');
  assert.equal((await rc.post('/api/invite', { data: { code: INVITE } })).status(), 200);
  return rc;
}

const errors: string[] = [];
let browser: Browser | null = null;
try {
  await waitServer();
  step('サーバー起動（いまは 11/11 12:00 ということにする）');

  // 0. 運営がひな形からお題を予約する（あした 11/12 18:00 試合開始のヒーローインタビュー）
  await admin('/api/admin/odai', { date: '2026-11-12', templateId: 'hero-first', values: { match: '日本シリーズ第3戦' }, closeAt: '2026-11-12T09:00:00.000Z', eventLabel: '11/12 18:00 試合開始' });
  const pub = await admin('/api/admin/clock', { addMs: 9.5 * HOUR });
  assert.ok(pub.opened?.length, '21時にお題が公開される');
  step('お題を予約し、21時に公開');

  browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 844 }, userAgent: 'e2e-main-player', locale: 'ja-JP' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('fonts.g') && errors.push(m.text()));

  // 1. お題に挑む（お試し運用中なので、招待コードを入れる）
  await page.goto(BASE);
  await page.waitForSelector('.led .row');
  const title = await page.textContent('.q h1');
  assert.ok(title?.includes('ヒーローインタビュー'), 'お題が表示される');
  await shot(page, '00-invite', false);
  await page.fill('[data-code]', INVITE);
  await page.click('[data-invite]');
  await page.waitForSelector('[data-invite]', { state: 'detached' });
  await shot(page, '01-home', false);
  await shot(page, '01-home-full');
  step(`お題を表示: ${title}`);

  // 2. 回答（答え → 80pt → 理由 → 賭ける）
  await page.click('[data-opt="2"]');
  await page.click('[data-a="7"]');
  await page.click('[data-r]');
  assert.match((await page.textContent('[data-go]')) ?? '', /80 pt 賭ける/);
  await page.click('[data-go]');
  await page.waitForSelector('.ticket');
  const odaiId = Number((await page.textContent('.q .k'))!.match(/#(\d+)/)![1]);
  await shot(page, '02-after-bet', false);
  step(`賭けた（#${odaiId}）`);

  // 予想カード（締切前に誘うカード）
  await page.click('text=予想カード');
  await page.waitForSelector('.card-prev img');
  assert.match(await page.inputValue('textarea.share-text'), /私は「それ以外」に 80pt/);
  await shot(page, '02b-prediction-card', false);
  step('予想カードを作った');

  // ほかの参加者11人（API から。端末・回線・UA を変える）
  const others = [];
  for (let i = 0; i < 11; i++) {
    const rc = await player(i);
    const r = await rc.post('/api/bet', { data: { odaiId, option: i % 3, stake: 10 * (1 + (i % 10)) } });
    assert.equal(r.status(), 200, await r.text());
    others.push(rc);
  }
  step('ほかの11人が賭けた');

  // 3. 霧（11/12 17:10）
  await admin('/api/admin/clock', { addMs: 19 * HOUR + 40 * 60e3 });
  await page.goto(BASE);
  await page.waitForSelector('.led .row');
  assert.ok(await page.isVisible('.fogline'), '霧でオッズが隠れる');
  assert.equal(await page.textContent('.led .odds'), '？倍');
  await shot(page, '03-fog', false);
  step('締切1時間前、霧が出た');

  // 4. 締切（18:10）→ 報告（名札のある人）
  const t = await admin('/api/admin/clock', { addMs: 1 * HOUR });
  assert.ok(t.closed?.includes(odaiId), '締切で締まる');
  await page.goto(`${BASE}/rank`);
  await page.click('[data-plate]');
  await page.waitForSelector('text=名札：');
  await page.goto(BASE);
  await page.waitForSelector('.judging');
  await page.selectOption(`[data-rep-opt="${odaiId}"]`, '2');
  await page.fill(`[data-rep-ev="${odaiId}"]`, '球団の公式動画 0:03「いやー、うれしいです」');
  await shot(page, '04-report', false);
  await page.click(`[data-rep="${odaiId}"]`);
  await page.waitForSelector('text=報告ありがとうございます');
  for (const [i, rc] of others.slice(0, 2).entries()) {
    await rc.post('/api/nameplate', { data: { prefix: i + 1, core: i + 2 } });
    assert.equal((await rc.post('/api/report', { data: { odaiId, option: 2, evidence: 'テレビの中継で「いやー」から始まった' } })).status(), 200);
  }
  step('締切、名札のある3人が報告');

  // 5. 運営が管理画面で確定（集計）
  await page.goto(`${BASE}/admin`);
  await page.fill('[data-t]', TOKEN);
  await page.click('[data-in]');
  await page.waitForSelector(`[data-confirm="${odaiId}"]`);
  assert.equal(await page.inputValue(`[data-out="${odaiId}"]`), '2', '報告の多い答えが選ばれている');
  await page.fill(`[data-note="${odaiId}"]`, '球団の公式動画 試合後インタビュー 0:03「いやー」');
  await shot(page, '05-admin', false);
  await page.click(`[data-confirm="${odaiId}"]`);
  await page.waitForSelector(`[data-confirm="${odaiId}"]`, { state: 'detached' });
  step('運営が確定（精算）');

  // 6. 結果表示
  await page.goto(`${BASE}/r/${odaiId}`);
  await page.waitForSelector('.badge');
  await page.waitForFunction(() => document.querySelectorAll('.step.wait').length === 0, null, { timeout: 10000 });
  await page.waitForTimeout(800); // 表示の切り替え（0.4秒）が終わるのを待つ
  const headline = await page.textContent('.boast');
  assert.match(headline ?? '', /12人中/);
  assert.ok(await page.isVisible('text=答えは……「それ以外」'), '答えが出る');
  await shot(page, '06-result', false);
  await shot(page, '06-result-full');
  step(`結果: ${headline?.replace(/\s+/g, ' ')}`);

  // 7. シェア
  await page.click('text=カードにする');
  await page.waitForSelector('.card-prev img');
  const shareText = await page.inputValue('textarea.share-text');
  assert.match(shareText, new RegExp(`/s/${odaiId}/(hitori|masaka|atari|hazure|zenmetsu)`));
  await shot(page, '07-card', false);
  const shareUrl = shareText.split('\n').pop()!;
  const landing = await (await fetch(shareUrl)).text();
  assert.match(landing, new RegExp(`og:image" content="${BASE}/og/\\d+/\\w+\\.png"`));
  const og = landing.match(/og:image" content="([^"]+)"/)![1]!;
  const png = await fetch(og);
  assert.equal(png.headers.get('content-type'), 'image/png');
  writeFileSync(`${SHOTS}/08-og.png`, new Uint8Array(await png.arrayBuffer()));
  await page.click('text=X に投稿').catch(() => undefined);
  // シェアから来た人は、結果の画面に着く
  const visitor = await (await browser.newContext({ viewport: { width: WIDTH, height: 844 }, userAgent: 'e2e-visitor' })).newPage();
  await visitor.goto(shareUrl);
  await visitor.waitForURL(`${BASE}/r/${odaiId}`);
  step(`シェア: ${shareUrl}（OGP 画像あり、着地すると結果へ）`);

  // 8. 感想
  await page.goto(`${BASE}/feedback?odai=${odaiId}`);
  await page.click('[data-c="すぐ遊べた"]');
  await page.click('[data-c="結果をシェアしたくなった"]');
  await page.fill('[data-t]', 'ヒーローインタビューを見る目が変わった');
  await page.click('[data-send]');
  await page.waitForURL(`${BASE}/`);
  const m = await admin<{ rows: Array<{ id: number; participants: number; shares: number; landings: number; reports: number }>; tally: Record<string, number> }>('/api/admin/metrics');
  const row = m.rows.find((r) => r.id === odaiId)!;
  assert.equal(row.participants, 12);
  assert.equal(row.reports, 3);
  assert.ok(row.shares >= 2, `シェアの記録 ${row.shares}`);
  assert.ok(row.landings >= 1, '着地の記録');
  assert.equal(m.tally['すぐ遊べた'], 1);
  step(`感想と数字: 参加${row.participants}・シェア${row.shares}・着地${row.landings}・報告${row.reports}`);

  // 9. ほかの画面
  for (const [path, name] of [['/trends', '09-trends'], ['/rank', '10-rank'], ['/rank?tab=authors', '10b-authors'], ['/room', '11-rooms'], ['/box', '12-box'], ['/help', '13-help']] as const) {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('.res-head');
    await shot(page, name, false);
  }
  assert.ok(await page.goto(`${BASE}/box`).then(() => page.waitForSelector('[data-seed]')), 'ニュースの種が出る');
  await page.goto(`${BASE}/room`);
  await page.click('[data-new]');
  await page.waitForSelector('[data-copy]');
  await shot(page, '14-room', false);

  // 10. 次のお題（21時に自動のお題が公開される）
  await admin('/api/admin/clock', { addMs: 3 * HOUR });
  await page.goto(BASE);
  await page.waitForSelector('.led .row');
  const next = Number((await page.textContent('.q .k'))!.match(/#(\d+)/)![1]);
  assert.notEqual(next, odaiId, '次のお題が受付中');
  await shot(page, '15-next', false);
  step(`次のお題 #${next} が受付中`);

  assert.deepEqual(errors, [], `画面のエラー: ${errors.join('\n')}`);
  for (const rc of others) await rc.dispose();
  process.stdout.write('通しテスト: すべて成功\n');
} catch (e) {
  process.stderr.write(`通しテスト: 失敗\n${(e as Error).stack}\n--- サーバーのログ ---\n${serverLog}\n`);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => undefined);
  server.kill();
  process.exit();
}
