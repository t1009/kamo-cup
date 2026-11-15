/**
 * KAMO CUP の画面の通しテスト（Playwright + Windows の Edge）。R11。
 * 今週の卵を割る → 名前 → 今日の1戦 → 今週の画面（開き直して続き）→ 休んだ日の取り戻し・明日の前倒し・日を進めて7戦まで
 * → 読み当て → 引退カード（サーバーに記録）→ シェアの着地ページ → 遊び始める → おかわりの卵
 * → 今夜の予想レースに予想 → 締切のあとに結果のレース → 途中で開き直して続きから、を本物の画面で通す。
 * 390px と 320px の両方で、どの画面も横にはみ出さないこと、画面のエラーが出ないことを確かめる。
 *
 * 使い方: npm run build してから npm run test:e2e
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const PORT = Number(process.env.E2E_PORT ?? 8798);
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'e2e-token';
// 試験の「今」を 2026-11-13（金）10:00 にそろえる（今夜の予想レースの締切 21時より前）
const offset = Date.parse('2026-11-13T10:00:00+09:00') - Date.now();

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: TOKEN, HASH_SALT: 'e2e', ALLOW_CLOCK: '1', PUBLIC_ORIGIN: BASE, CLOCK_OFFSET_MS: String(offset), RATE_LIMIT_PER_MIN: '1000', GOOGLE_CLIENT_ID: 'e2e-client', GOOGLE_CLIENT_SECRET: 'e2e-secret', LINE_CHANNEL_ID: '', LINE_CHANNEL_SECRET: '' },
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

  // 今日の1戦（1日1戦。D106）。走ったら今週の画面で「また明日」
  await runOneRace(page, 0, width);
  await page.click('[data-next]');
  if (await page.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await page.click('[data-go]');
  await page.waitForSelector('.season-cal');
  await noOverflow(page, `今週のシーズン（${width}px）`);
  // 開き直しても、サーバーに残った手順から続き（1戦走ったところ）
  await page.reload();
  await page.waitForSelector('.season-cal');
  assert.equal((await page.$$('.season-box .strip .cell')).length, 1, '開き直したら続きから遊べない');
  say(`${width}px: 1戦目のあと、開き直して続きから`);

  // 休んだ日の取り戻し・明日の前倒し（広告を出さない設定ではすぐ走れる）。今日の分がなくなったら1日進める
  let races = 1;
  let shifted = 0;
  for (let k = 0; k < 40; k++) {
    await page.waitForTimeout(150);
    if (await page.$('[data-qs]')) break;
    if (await page.$('[data-quiz]')) {
      await page.click('[data-quiz]');
      continue;
    }
    if (await page.$('[data-go]')) {
      await page.click('[data-go]');
      continue;
    }
    if (await page.$('[data-next]')) {
      await page.click('[data-next]');
      continue;
    }
    if (!(await page.$('.season-cal'))) continue;
    const btn = (await page.$('[data-run]')) ? '[data-run]' : (await page.$('[data-catchup]')) ? '[data-catchup]' : (await page.$('[data-advance]')) ? '[data-advance]' : null;
    if (btn) {
      await page.click(btn);
      await runOneRace(page, races++, width);
      await page.click('[data-next]');
      continue;
    }
    // 今日はもう走れない: 時計を1日進めて開き直す（週をまたがない）
    assert.ok(shifted < 2, '走れる1戦がないのに、シーズンが終わらない');
    await fetch(`${BASE}/api/admin/clock`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ addMs: 86400e3 }) });
    shifted++;
    await page.reload();
    await page.waitForSelector('.season-cal');
  }
  say(`${width}px: 取り戻し・前倒しで ${races} 戦（時計を ${shifted} 日進めた）`);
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
  // 記録を守る知らせ（D121）: 初めての引退で1回だけ出て、「あとで」で消える
  assert.equal(await page.locator('[data-guard] a.btn').getAttribute('href'), '/auth/google/start', '記録を守る知らせが出ない');
  await page.screenshot({ path: `${process.env.E2E_SHOTS ?? '.'}/guard-${width}.png`, fullPage: true }).catch(() => undefined);
  await page.click('[data-guard-later]');
  assert.equal(await page.locator('[data-guard]').count(), 0, '「あとで」で知らせが消えない');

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
  await p2.waitForSelector('.season-cal, [data-egg]');
  await p2.close();
  say(`${width}px: シェアの着地ページから遊び始められる`);

  // シーズンを終えたあとに開き直すと、今週の卵ではなく、終わったシーズン（引退カードへのリンク）とおかわり
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('.season-cal');
  assert.ok(await page.$(`a.go[href="/k/${no}"]`), '終わったシーズンから引退カードへ行けない');
  assert.ok(!(await page.$('[data-run]')), '今週の卵をもう一度遊べてしまう');
  await page.click('[data-again]');
  await page.waitForSelector('[data-egg]');
  assert.match((await page.textContent('.res-head')) ?? '', /おかわり/, 'おかわりの卵にならない');
  await page.click('[data-home]');
  await page.waitForSelector('.season-cal');
  say(`${width}px: シーズンのあとは、引退カードへのリンクとおかわりの卵`);

  // 今夜の予想レースに予想
  await page.click('[data-final]');
  await page.waitForSelector('[data-b]');
  await noOverflow(page, `今夜の予想レース（${width}px）`);
  if (!(await page.$('[data-see]'))) {
    await page.click('[data-b="3"]');
    await page.waitForSelector('text=3番を予想中');
  }
  say(`${width}px: 今夜の予想レースに予想`);

  // 読みもののページ
  await page.click('[data-page="terms"]');
  await page.waitForSelector('.sheet');
  await noOverflow(page, `利用規約（${width}px）`);
  await page.click('[data-close]');

  assert.deepEqual(errors, [], '画面のエラー');
  await browser.close();
}

/** 今週の画面から、対戦のメニューを開く（D118。対戦のボタンはメニューにまとめた）。 */
async function openVs(page: Page): Promise<void> {
  await page.waitForSelector('[data-versus], [data-live]');
  if (await page.$('[data-versus]')) await page.click('[data-versus]');
  await page.waitForSelector('[data-live]');
}

/** 卵を割って名前をつけ、今日の1戦を走って、今週の画面まで（対戦の試験の下ごしらえ）。 */
async function hatchAndRun(page: Page, name: string, width: number): Promise<void> {
  await page.waitForSelector('[data-egg]');
  for (let i = 0; i < 10 && !(await page.$('[data-name]')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.fill('[data-name]', name);
  await page.click('[data-go]');
}

/** 人と人の対戦（D107）: 挑戦状を作って別の人が受ける、2人でいっせいレース。 */
async function versus(width: number): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  const errors: string[] = [];
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'ja-JP' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    return page;
  };
  const a = await open();
  const b = await open();
  // A: 卵を割って今日の1戦を走り、挑戦状を作る
  await a.goto(`${BASE}/duck.html`);
  await hatchAndRun(a, 'カモエー', width);
  await runOneRace(a, 0, width);
  await a.click('[data-next]');
  if (await a.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await a.click('[data-go]');
  await openVs(a);
  await a.click('[data-duel-new]');
  await a.waitForSelector('[data-vt]');
  await noOverflow(a, `挑戦状を作る（${width}px）`);
  await a.click('[data-vt="swim"]');
  await a.click('[data-vc="sashi"]');
  await a.click('[data-go]');
  await a.waitForSelector('.duel-link');
  await noOverflow(a, `挑戦状を送る（${width}px）`);
  const link = ((await a.textContent('.duel-link')) ?? '').trim();
  assert.match(link, /\/c\/[0-9A-Z]{6}$/, `挑戦状のリンクが出ない: ${link}`);
  say(`${width}px: 挑戦状を作った（${link.replace(BASE, '')}）`);
  // B: リンクから来て、卵を割って受けて立つ
  await b.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await b.waitForSelector('[data-hatch]');
  await noOverflow(b, `挑戦状の着地（${width}px）`);
  await b.click('[data-hatch]');
  await hatchAndRun(b, 'カモビー', width);
  await b.waitForSelector('[data-vt]');
  await b.click('[data-vf="sakana"]');
  await b.click('[data-go]');
  await b.waitForSelector('canvas');
  await b.click('[data-skip]');
  await b.waitForSelector('.res-head');
  assert.match((await b.textContent('.res-head')) ?? '', /挑戦状に(勝った|負けた)/, '挑戦状の結果が出ない');
  await noOverflow(b, `挑戦状の結果（${width}px）`);
  // そのまま今日の1戦へ
  await b.click('[data-back]');
  await runOneRace(b, 0, width);
  await b.click('[data-next]');
  if (await b.waitForSelector('[data-go]', { timeout: 1500 }).catch(() => null)) await b.click('[data-go]');
  await b.waitForSelector('[data-versus]');
  say(`${width}px: リンクから卵を割って挑戦状を受け、そのまま今日の1戦へ`);
  // A の画面に、挑戦状の結果
  await a.click('[data-back]');
  await a.waitForSelector('.duel-row');
  // 2人でいっせいレース（人を待つ30秒は、サーバーの時計を進めて飛ばす）
  await openVs(a);
  await a.click('[data-live]');
  await a.waitForSelector('[data-ready]');
  await openVs(b);
  await b.click('[data-live]');
  await b.waitForSelector('[data-ready]');
  await a.waitForFunction(() => document.querySelectorAll('.live-members tr').length === 2, undefined, { timeout: 5000 });
  await noOverflow(a, `いっせいレースの部屋（${width}px）`);
  await a.click('[data-vt="run"]');
  await a.click('[data-ready]');
  await fetch(`${BASE}/api/admin/clock`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ addMs: 31_000 }) });
  await b.waitForSelector('text=手順を決める時間', { timeout: 5000 });
  await b.click('[data-ready]');
  for (const p of [a, b]) {
    await p.waitForSelector('canvas', { timeout: 10000 });
    await p.click('[data-skip]');
    await p.waitForSelector('.res-head');
    assert.match((await p.textContent('.res-head')) ?? '', /いっせいレース/, 'いっせいレースの結果が出ない');
  }
  await noOverflow(a, `いっせいレースの結果（${width}px）`);
  say(`${width}px: 2人でいっせいレース`);
  // 招待レース（D111）: A が作り、B が招待リンクから入る。主の A がスタート
  await a.click('[data-back]');
  await openVs(a);
  await a.click('[data-room-new]');
  await a.waitForSelector('.room-code');
  const code = ((await a.textContent('.room-code')) ?? '').trim();
  assert.match(code, /^[0-9A-Z]{6}$/, `部屋の合言葉が出ない: ${code}`);
  await noOverflow(a, `招待レース（${width}px）`);
  await b.click('[data-back]');
  await b.goto(`${BASE}/duck.html?room=${code}`);
  await b.waitForSelector('.room-code');
  await a.waitForSelector('[data-start-room]:not([disabled])', { timeout: 5000 });
  await a.click('[data-psec="40"]');
  await a.click('[data-start-room]');
  for (const p of [a, b]) {
    await p.waitForSelector('text=手順を決める時間', { timeout: 5000 });
    await p.click('[data-ready]');
  }
  for (const p of [a, b]) {
    await p.waitForSelector('canvas', { timeout: 10000 });
    await p.click('[data-skip]');
    await p.waitForSelector('.res-head');
  }
  // 主は同じ部屋の次のレースを作れる
  await a.click('[data-again]');
  await a.waitForSelector('[data-start-room]');
  assert.equal(((await a.textContent('.room-code')) ?? '').trim(), code, '次のレースの合言葉が変わった');
  say(`${width}px: 招待レース（招待リンク・主がスタート・次のレース）`);
  assert.deepEqual(errors, [], '画面のエラー（対戦）');
  await browser.close();
}

/** 記録を守る（Google でログイン。D120）: 図鑑にボタンが出る。ログインから戻ったときの知らせが出て、URL が片づく（Google の画面へは行かない）。 */
async function loginUi(width: number): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/duck.html?account=error`);
  await page.locator('.login-box').waitFor();
  assert.equal(new URL(page.url()).search, '', 'ログインの結果の URL が片づかない');
  assert.match(await page.locator('[data-amsg]').innerText(), /ログインできませんでした/);
  const a = page.locator('.login-box a.btn');
  assert.equal(await a.count(), 1, 'キーのある Google のボタンだけ出る');
  assert.equal(await a.getAttribute('href'), '/auth/google/start');
  await noOverflow(page, `記録を守る ${width}px`);
  await page.screenshot({ path: `${process.env.E2E_SHOTS ?? '.'}/login-${width}.png`, fullPage: true }).catch(() => undefined);
  // ボタンの行き先は Google のログインの画面（PKCE つき）
  const res = await fetch(`${BASE}/auth/google/start`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location') ?? '', /^https:\/\/accounts\.google\.com\/.*code_challenge_method=S256/);
  say(`記録を守る（${width}px）: ボタンと、戻ったときの知らせ`);
  assert.deepEqual(errors, [], '画面のエラー（記録を守る）');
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
  await versus(390);
  await versus(320);
  await loginUi(390);
  await loginUi(320);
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
  say('締切のあと、今夜の予想レースの結果が出る');
  say('完了');
} catch (e) {
  failed = true;
  process.stderr.write(`${(e as Error).stack}\n`);
} finally {
  server.kill();
  process.exit(failed ? 1 : 0);
}
