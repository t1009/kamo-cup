/**
 * KAMO CUP の画面の通しテスト（Playwright + Windows の Edge）。R11。
 * 卵を割る → 名前 → 出走前 → レース → 結果 → … → 読み当て → 引退カード（サーバーに記録）→ シェアの着地ページ → 遊び始める
 * → 今日の決勝に予想 → 締切のあとに結果のレース → 途中で開き直して続きから、を本物の画面で通す。
 * 390px と 320px の両方で、どの画面も横にはみ出さないこと、画面のエラーが出ないことを確かめる。
 *
 * 使い方: npm run build してから npm run test:e2e:kamo
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const PORT = Number(process.env.E2E_PORT ?? 8798);
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'e2e-token';
// 試験の「今」を 2026-11-13（金）10:00 にそろえる（今日の決勝の締切 21時より前）
const offset = Date.parse('2026-11-13T10:00:00+09:00') - Date.now();

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: TOKEN, HASH_SALT: 'e2e', ALLOW_CLOCK: '1', PUBLIC_ORIGIN: BASE, CLOCK_OFFSET_MS: String(offset), RATE_LIMIT_PER_MIN: '1000' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const say = (m: string) => process.stdout.write(`- ${m}\n`);

/** 画面が横にはみ出していないか（スマホで左右に揺れないか）。 */
async function noOverflow(page: Page, where: string): Promise<void> {
  const w = await page.evaluate('[document.documentElement.scrollWidth, window.innerWidth]') as [number, number];
  assert.ok(w[0] <= w[1], `${where}: 横にはみ出しています（${w[0]} > ${w[1]}）`);
}

/** 出走前の手順（レースを選ぶ → 調教 → エサ → 作戦）をして、出走する。 */
async function runOneRace(page: Page, k: number, width: number): Promise<void> {
  await page.waitForSelector('[data-t]');
  await noOverflow(page, `出走前 ${k + 1}（${width}px）`);
  if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
  await page.click(`[data-t="${['run', 'swim', 'fly', 'rest'][k % 4]}"]`);
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
  await page.click(`[data-f="${['pan', 'sakana', 'aona'][k % 3]}"]`);
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
  if (await page.$('[data-tac="sashi"]')) await page.click('[data-tac="sashi"]');
  if (await page.$('[data-b="1"]')) await page.click('[data-b="1"]');
  await page.click('[data-start]');
  await page.waitForSelector('canvas');
  await noOverflow(page, `レース（${width}px）`);
  await page.click('[data-skip]');
  await page.waitForSelector('[data-next]');
  await noOverflow(page, `結果（${width}px）`);
}

async function play(width: number): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('response', async (r) => {
    if (r.url().includes('/api/kamo/run') && r.request().method() === 'POST' && !r.ok()) process.stdout.write(`  記録の返事: ${r.status()} ${await r.text().catch(() => '')}
`);
  });

  // 卵を割る
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await noOverflow(page, `卵（${width}px）`);
  for (let i = 0; i < 10 && !(await page.$('.intro')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('[data-name]');
  await noOverflow(page, `名前（${width}px）`);
  // 名前の NG（数字や記号）ははねる（英字だけの名前は D097 から使える）
  await page.fill('[data-name]', 'abc123');
  await page.click('[data-go]');
  await page.waitForSelector('[data-err]:not(:empty)', { timeout: 5000 }).catch(() => assert.fail('数字の入った名前がはねられない'));
  await page.fill('[data-name]', 'テスト丸');
  await page.click('[data-go]');

  // 1戦目のあと、開き直して続きから
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  await page.waitForTimeout(300);
  const before = await page.textContent('.res-head');
  await page.reload();
  await page.waitForSelector('.res-head');
  const after = await page.textContent('.res-head');
  // 勝ち上がりの画面で開き直したときは、次のレースの出走前から
  if (before === '勝ち上がり！') assert.match(after ?? '', /予選|準決勝|決勝/, '開き直したら続きから遊べない');
  else assert.equal(after, before, '開き直したら続きから遊べない');
  say(`${width}px: 開き直して続きから`);

  // 引退まで
  for (let k = 1; k < 12; k++) {
    if (await page.$('[data-qs]')) break;
    if (await page.$('[data-go]')) await page.click('[data-go]');
    if (await page.$('[data-qs]')) break;
    await runOneRace(page, k, width);
    await page.click('[data-next]');
    await page.waitForTimeout(200);
  }
  await page.waitForSelector('[data-qs]');
  await noOverflow(page, `読み当て（${width}px）`);
  await page.click('[data-qs="swim"]');
  await page.click('[data-qw="ame"]');
  await page.click('[data-qt]');
  await page.click('[data-answer]');
  await page.waitForSelector('.card-png', { timeout: 60000 });
  await noOverflow(page, `引退カード（${width}px）`);
  const saved = (await page.textContent('[data-saved]')) ?? '';
  const no = /No\.(\d+)/.exec(saved)?.[1];
  assert.ok(no, `サーバーに記録されていない: ${saved}`);
  say(`${width}px: 引退してサーバーに記録（No.${no}）`);

  // シェアの着地ページ（OGP と、サーバーで描いた絵）
  const html = await (await fetch(`${BASE}/k/${no}`)).text();
  assert.match(html, new RegExp(`og:image" content="${BASE}/og/k/${no}\\.png`));
  const png = await fetch(`${BASE}/og/k/${no}.png`);
  assert.equal(png.headers.get('content-type'), 'image/png');
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await p2.goto(`${BASE}/k/${no}`);
  await p2.waitForSelector('[data-play]');
  await noOverflow(p2, `着地ページ（${width}px）`);
  await p2.click('[data-play]');
  await p2.waitForSelector('[data-egg]');
  await p2.close();
  say(`${width}px: シェアの着地ページから遊び始められる`);

  // 今日の卵を遊んだあとに開き直すと、今日の卵ではなく、おかわりの卵から（同じ卵を2回遊ばない）
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  assert.match((await page.textContent('.res-head')) ?? '', /おかわり/, '今日の卵をもう一度遊べてしまう');
  say(`${width}px: 開き直すと、おかわりの卵から`);

  // 今日の決勝に予想
  await page.click('[data-final]');
  await page.waitForSelector('[data-b]');
  await noOverflow(page, `今日の決勝（${width}px）`);
  if (!(await page.$('[data-see]'))) {
    await page.click('[data-b="3"]');
    await page.waitForSelector('text=3番を予想中');
  }
  say(`${width}px: 今日の決勝に予想`);

  // 読みもののページ
  await page.click('[data-page="terms"]');
  await page.waitForSelector('.sheet');
  await noOverflow(page, `利用規約（${width}px）`);
  await page.click('[data-close]');

  assert.deepEqual(errors, [], '画面のエラー');
  await browser.close();
}

let failed = false;
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  await play(390);
  await play(320);
  // どこでやめているかの人数（D099）: 2人が卵を割り、2戦目に出て、引退し、着地ページから遊んだ
  {
    const rep = (await (await fetch(`${BASE}/api/admin/kamo/counts?days=1`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as Array<{ counts: Record<string, number> }>;
    const n = rep[0]!.counts;
    for (const k of ['open', 'hatch', 'race1', 'race2', 'retire', 'land', 'land_play']) assert.ok((n[k] ?? 0) >= 1, `人数が数えられていない: ${k}`);
    say(`人数: ${JSON.stringify(n)}`);
  }
  // 締切のあと: 全員で同じ結果のレースを見る
  const f = (await (await fetch(`${BASE}/api/kamo/final`)).json()) as { closeAt: string };
  await fetch(`${BASE}/api/admin/clock`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ addMs: Date.parse(f.closeAt) - Date.now() - offset + 60_000 }) });
  const after = (await (await fetch(`${BASE}/api/kamo/final`)).json()) as { closed: boolean; seed: number | null; winnerLane: number | null };
  assert.equal(after.closed, true);
  assert.ok(after.seed !== null && after.winnerLane !== null, '締切のあとに種と結果が出ない');
  say('締切のあと、今日の決勝の結果が出る');
  say('完了');
} catch (e) {
  failed = true;
  process.stderr.write(`${(e as Error).stack}\n`);
} finally {
  server.kill();
  process.exit(failed ? 1 : 0);
}
