/**
 * 完成イメージの資料（docs/sample/）用に、仮の参加者で模擬運用した画面を撮る。
 * 仮の参加者40人が11月の架空の日程（見本）で10日ほど遊び、傾向がたまったところで
 * 「日本シリーズ第3戦のヒーローインタビュー、最初のひとことは？」で少数派を当てる流れを撮る。
 * 参加者・日程・結果・報告はすべて見本（実在の出来事の記録ではない）。
 *
 * 使い方: npm run build してから tsx scripts/sample-shots.ts
 * 出力: docs/sample/img/
 */
import { chromium, request, type APIRequestContext } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

const PORT = 8798;
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'sample-token';
const OUT = 'docs/sample/img';
const DB = 'data/sample.db';
const MIN = 60e3;
const HOUR = 60 * MIN;
const START = Date.parse('2026-11-01T12:00:00+09:00');

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) rmSync(`${OUT}/${f}`);
mkdirSync('data', { recursive: true });
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) if (existsSync(f)) rmSync(f);

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: {
    ...process.env, PORT: String(PORT), DB_PATH: DB, ADMIN_TOKEN: TOKEN, HASH_SALT: 'sample', ALLOW_CLOCK: '1', MIN_RANK_DAYS: '3',
    RATE_LIMIT_PER_MIN: '100000', PUBLIC_ORIGIN: 'https://masaka-chukei.example', CLOCK_OFFSET_MS: String(START - Date.now()), INVITE_CODES: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));
const say = (m: string) => process.stdout.write(`- ${m}\n`);

/** 模擬運用の時計（サーバーの「今」と同じ値を持っておく）。 */
let simNow = START;
async function clockTo(t: number): Promise<void> {
  if (t <= simNow) return;
  await admin('/api/admin/clock', { addMs: t - simNow });
  simNow = t;
}
async function admin<T = unknown>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
  return r.json() as Promise<T>;
}
const jst = (s: string) => Date.parse(`${s}+09:00`);
const prevDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86400e3).toISOString().slice(0, 10);

interface Day {
  date: string;
  /** ひな形（なければ自動の天気のお題）。 */
  tpl?: string;
  values?: Record<string, string>;
  close?: string;
  label?: string;
  /** 確定する答え（null なら無効）。 */
  outcome: number | null;
  note: string;
}

// 11月の架空の日程（見本）。答えも見本。
const HISTORY: Day[] = [
  { date: '2026-11-02', outcome: 1, note: '見本：気象庁の公開データ（東京）で確認' },
  { date: '2026-11-03', tpl: 'hero-first', values: { match: 'プロ野球 日本シリーズ第1戦' }, close: '2026-11-03T18:00:00', label: '11/3 18:00 試合開始', outcome: 0, note: '見本：球団の公式動画 0:02「最高です」' },
  { date: '2026-11-04', tpl: 'kaiken-first', values: { event: '新しい総裁の就任会見' }, close: '2026-11-04T16:00:00', label: '11/4 16:00 会見開始', outcome: 0, note: '見本：会見の公式動画 0:41「えー、このたび」' },
  { date: '2026-11-05', outcome: 2, note: '見本：気象庁の公開データ（東京）で確認' },
  { date: '2026-11-06', tpl: 'hero-first', values: { match: 'プロ野球 日本シリーズ第2戦' }, close: '2026-11-06T18:00:00', label: '11/6 18:00 試合開始', outcome: 1, note: '見本：球団の公式動画 0:04「ありがとうございます」' },
  { date: '2026-11-07', tpl: 'kaiken-minutes', values: { event: '年末の歌番組の出演者発表会見' }, close: '2026-11-07T13:00:00', label: '11/7 13:00 会見開始', outcome: null, note: '見本：会見が延期になったため無効' },
  { date: '2026-11-08', tpl: 'sumo-yorikiri', values: { basho: '九州場所', day: '初日' }, close: '2026-11-08T13:00:00', label: '11/8 幕内の取組 15:40ごろから', outcome: 1, note: '見本：日本相撲協会の取組結果 寄り切り 7番' },
  { date: '2026-11-09', outcome: 0, note: '見本：気象庁の公開データ（東京）で確認' },
  { date: '2026-11-10', tpl: 'sumo-musubi', values: { basho: '九州場所', day: '3日目' }, close: '2026-11-10T13:00:00', label: '11/10 結びの一番 17:50ごろ', outcome: 0, note: '見本：日本相撲協会の取組結果 押し出し' },
  { date: '2026-11-11', outcome: 2, note: '見本：気象庁の公開データ（東京）で確認' },
];
const TARGET: Day = { date: '2026-11-12', tpl: 'hero-first', values: { match: '日本シリーズ第3戦' }, close: '2026-11-12T18:00:00', label: '11/12 18:00 試合開始', outcome: 2, note: '見本：球団の公式動画（試合後インタビュー 0:03）「いやー、うれしいです」' };

interface OpenOdai { id: number; date: string; options: string[] }
const players: APIRequestContext[] = [];
let rng = 11;
const rand = () => (rng = (rng * 9301 + 49297) % 233280) / 233280;

/** その日のお題を予約し、公開して、みんなで賭ける。 */
async function openDay(d: Day, betters: number): Promise<OpenOdai> {
  await clockTo(jst(`${prevDay(d.date)}T12:00:00`));
  if (d.tpl) await admin('/api/admin/odai', { date: d.date, templateId: d.tpl, values: d.values, closeAt: new Date(jst(d.close!)).toISOString(), eventLabel: d.label });
  await clockTo(jst(`${prevDay(d.date)}T21:05:00`));
  const today = (await (await players[0]!.get('/api/today')).json()) as { open: OpenOdai[] };
  const o = today.open.find((x) => x.date === d.date);
  if (!o) throw new Error(`${d.date} のお題が公開されていない`);
  for (const p of players.slice(5, 5 + betters)) {
    const r = rand();
    const pick = r < 0.5 ? 0 : r < 0.8 ? 1 : 2;
    await p.post('/api/bet', { data: { odaiId: o.id, option: Math.min(pick, o.options.length - 1), stake: 10 * (1 + Math.floor(rand() * 10)) } });
  }
  return o;
}

/** 締め切って、名札のある人が報告し、運営が確定（または無効に）する。 */
async function settleDay(d: Day, o: OpenOdai): Promise<void> {
  const row = (await admin<{ days: Array<{ date: string; odai: { close_at: string } | null }> }>('/api/admin')).days.find((x) => x.date === d.date);
  const close = row?.odai ? Date.parse(row.odai.close_at) : jst(`${prevDay(d.date)}T23:59:00`);
  await clockTo(close + 5 * MIN);
  if (d.outcome === null) {
    await admin(`/api/admin/void/${o.id}`, { note: d.note });
    return;
  }
  for (const p of players.slice(5, 8)) await p.post('/api/report', { data: { odaiId: o.id, option: d.outcome, evidence: d.note } });
  await admin(`/api/admin/confirm/${o.id}`, { outcome: d.outcome, note: d.note });
}

try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/today`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  // 仮の参加者40人（端末・ブラウザの特徴を変える）。14人は名札あり
  for (let i = 0; i < 40; i++) {
    const rc = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { 'user-agent': `sample-${i}`, 'x-device': `sample-dev-${i}`, 'x-client': `${360 + i}x800x2xAsia/Tokyox8` } });
    await rc.get('/api/today');
    players.push(rc);
  }
  for (let i = 0; i < 14; i++) await players[i]!.post('/api/nameplate', { data: { prefix: (i + 1) % 10, core: (i * 3 + 1) % 10 } });

  // 10日ぶんの模擬運用（傾向がたまる）
  let voidId = 0;
  for (const d of HISTORY) {
    const o = await openDay(d, 24 + Math.floor(rand() * 10));
    await settleDay(d, o);
    if (d.outcome === null) voidId = o.id;
    say(`${d.date} ${d.tpl ?? '天気（自動）'} を遊んだ`);
  }

  // お題箱: 投稿・票・採用（11/13 のお題になる）
  const boxes = [
    { title: '11月13日の正午、福岡の気温の小数点以下は？', options: ['0〜3', '4〜6', '7〜9'], judgeMethod: '気象庁のアメダス「福岡」の11月13日12時の気温を見る', genre: '天気', resultAt: '2026-11-13T12:10:00+09:00' },
    { title: 'あしたの朝の連続ドラマ、オープニング曲は何秒？', options: ['59秒以下', '60〜89秒', '90秒以上'], judgeMethod: '放送を見て、曲の始まりから終わりまでを計る', genre: '秒数', resultAt: '2026-11-13T08:20:00+09:00' },
    { title: 'あしたの天気予報、東京の最高気温の一の位は？', options: ['0〜3', '4〜6', '7〜9'], judgeMethod: '気象庁のアメダス「東京」の11月13日の最高気温を見る', genre: '数字の端', resultAt: '2026-11-13T23:00:00+09:00' },
  ];
  const boxIds: number[] = [];
  for (let i = 0; i < boxes.length; i++) {
    const r = (await (await players[i]!.post('/api/box', { data: boxes[i] })).json()) as { id: number; ok: boolean; reason?: string };
    if (!r.ok) throw new Error(`お題箱: ${r.reason}`);
    boxIds.push(r.id);
    for (let v = 10; v < 10 + (12 - i * 4); v++) await players[v]!.post(`/api/box/${r.id}/vote`);
  }
  await fetch(`${BASE}/api/admin/news`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: '{}' });

  // 本番の日（11/12）: 予約して公開
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: 'sample-main', locale: 'ja-JP' });
  const page = await ctx.newPage();
  const shot = async (name: string, full = false) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('.toast', { state: 'detached', timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  };
  const saveCard = async (name: string) => {
    const b64 = await page.evaluate(async () => {
      const src = (document.querySelector('.card-prev img') as HTMLImageElement).src;
      const buf = await (await fetch(src)).arrayBuffer();
      let s = '';
      new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
      return btoa(s);
    });
    writeFileSync(`${OUT}/${name}.png`, Buffer.from(b64, 'base64'));
  };

  // 見本の自分: 名札とルーム（友だち3人）
  await page.goto(`${BASE}/rank`);
  await page.waitForSelector('[data-plate]');
  await page.selectOption('[data-p]', '0');
  await page.selectOption('[data-c]', '6');
  await page.click('[data-plate]');
  await page.waitForSelector('text=名札：');
  await page.goto(`${BASE}/room`);
  await page.click('[data-new]');
  await page.waitForSelector('[data-copy]');
  const code = page.url().split('/').pop()!;
  for (const f of [1, 2, 3]) await players[f]!.post(`/api/rooms/${code}/join`);

  // 過去の数日は見本の自分も遊んだことにする（順位に載るため）
  // （HISTORY の中では遊んでいないので、ここでは名札だけ）

  await clockTo(jst('2026-11-11T12:00:00'));
  await admin(`/api/admin/adopt/${boxIds[0]}`, { date: '2026-11-13', closeAt: new Date(jst('2026-11-12T23:59:00')).toISOString(), eventLabel: '11/13 正午の気温' });
  const target = await openDay({ ...TARGET }, 0);
  // 40人のうち、それ以外（当たり）は少数
  const o = TARGET.outcome!;
  for (let i = 0; i < 40; i++) {
    const pick = i < 5 ? o : i < 26 ? 0 : 1;
    await players[i]!.post('/api/bet', { data: { odaiId: target.id, option: [1, 2, 3].includes(i) ? (i === 2 ? 1 : 0) : pick, stake: 10 * (2 + (i % 9)) } });
  }
  await clockTo(jst('2026-11-12T08:30:00'));

  await page.goto(BASE);
  await page.waitForSelector('.led .row');
  await shot('s01-home');
  await shot('s01-home-full', true);
  await page.click(`[data-opt="${o}"]`);
  await page.click('[data-a="7"]');
  await page.click('[data-r="今日は何か起きる"]');
  await shot('s02-choose');
  await page.click(`[data-go="${target.id}"]`);
  await page.waitForSelector('.ticket');
  await shot('s03-ticket');
  await page.click('text=予想カード');
  await page.waitForSelector('.card-prev img');
  await shot('s04-prediction');
  await saveCard('c00-prediction');
  say('賭けて、予想カードを作った');

  await clockTo(jst('2026-11-12T17:15:00'));
  await page.goto(BASE);
  await page.waitForSelector('.led .row');
  await shot('s05-fog');
  await clockTo(jst('2026-11-12T18:05:00'));
  await page.goto(BASE);
  await page.waitForSelector('.judging');
  await page.selectOption(`[data-rep-opt="${target.id}"]`, String(o));
  await page.fill(`[data-rep-ev="${target.id}"]`, '中継で見た。最初は「いやー」');
  await shot('s06-report');
  await page.click(`[data-rep="${target.id}"]`);
  await page.waitForSelector('text=報告ありがとうございます');
  for (const p of players.slice(5, 9)) await p.post('/api/report', { data: { odaiId: target.id, option: o, evidence: TARGET.note } });
  await players[9]!.post('/api/report', { data: { odaiId: target.id, option: 0, evidence: '「最高です」と聞こえた' } });
  say('締切、報告');

  await page.goto(`${BASE}/admin`);
  await page.fill('[data-t]', TOKEN);
  await page.click('[data-in]');
  await page.waitForSelector(`[data-confirm="${target.id}"]`);
  await page.fill(`[data-note="${target.id}"]`, TARGET.note);
  await shot('s07-admin-confirm');
  await page.click(`[data-confirm="${target.id}"]`);
  await page.waitForSelector(`[data-confirm="${target.id}"]`, { state: 'detached' });
  say('運営が確定');

  await page.goto(`${BASE}/r/${target.id}`);
  await page.waitForTimeout(1300);
  await shot('s08-reveal');
  await page.waitForFunction(() => document.querySelectorAll('.step.wait').length === 0, null, { timeout: 10000 });
  await page.waitForTimeout(800);
  await shot('s09-result');
  await shot('s09-result-full', true);
  await page.click('text=カードにする');
  await page.waitForSelector('.card-prev img');
  await shot('s10-card-page');
  await saveCard('c01-mine-fuse');
  await page.click('[data-fuse="0"]');
  await page.waitForTimeout(600);
  await saveCard('c02-mine-open');
  writeFileSync(`${OUT}/share-text.txt`, await page.inputValue('textarea.share-text'));
  const og = await fetch(`${BASE}/og/${target.id}/masaka.png`);
  writeFileSync(`${OUT}/c03-og-masaka.png`, new Uint8Array(await og.arrayBuffer()));
  say('結果とカード');

  await page.goto(`${BASE}/feedback?odai=${target.id}`);
  await page.click('[data-c="お題が面白かった"]');
  await page.click('[data-c="結果をシェアしたくなった"]');
  await shot('s19-feedback');
  await page.click('[data-send]');
  await page.waitForURL(`${BASE}/`);

  for (const [path, name] of [[`/room/${code}`, 's11-room'], ['/trends', 's12-trends'], ['/rank', 's13-rank'], ['/rank?tab=authors', 's14-authors'], ['/box', 's15-box'], [`/r/${voidId}`, 's17-void'], ['/help', 's20-help']] as const) {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('.res-head, .booth');
    await shot(name);
  }
  // 管理画面の数字（模擬運用の数字）
  await page.goto(`${BASE}/admin`);
  await page.waitForSelector('text=お試し運用の数字');
  await page.locator('text=お試し運用の数字').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await page.screenshot({ path: `${OUT}/s18-admin-metrics.png` });
  await page.locator('text=先の予定（21日）').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await page.screenshot({ path: `${OUT}/s21-admin-calendar.png` });

  // 次のお題（お題箱から採用した、出題者の名前つきのお題）
  await clockTo(jst('2026-11-12T21:10:00'));
  await page.goto(BASE);
  await page.waitForSelector('.led .row');
  await shot('s16-next');
  say('次のお題（お題箱から採用）');

  await browser.close();
  for (const p of players) await p.dispose();
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n--- サーバー ---\n${log}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
  process.exit();
}
