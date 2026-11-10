/**
 * 完成イメージの資料（docs/sample/）用に、遊んでいる途中の村を作ってスクリーンショットを撮る。
 * 仮の参加者40人が数日遊んだあと、「モチ子は何を焦がす？」の日に、少数派の答えを当てて「まさか当て」になる流れを撮る。
 *
 * 使い方: npm run build してから tsx scripts/sample-shots.ts
 * 出力: docs/sample/img/
 */
import { chromium, request, type APIRequestContext, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const PORT = 8798;
const BASE = `http://localhost:${PORT}`;
const TOKEN = 'sample-token';
const OUT = 'docs/sample/img';
const DB = 'data/sample.db';
const DAY = 24 * 3600e3;

mkdirSync(OUT, { recursive: true });
mkdirSync('data', { recursive: true });
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) if (existsSync(f)) rmSync(f);

const offset = Date.parse('2026-11-17T12:00:00+09:00') - Date.now();
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: DB, ADMIN_TOKEN: TOKEN, HASH_SALT: 'sample', ALLOW_CLOCK: '1', MIN_RANK_DAYS: '1', RATE_LIMIT_PER_MIN: '100000', PUBLIC_ORIGIN: 'https://masaka-mura.example', CLOCK_OFFSET_MS: String(offset) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));
const say = (m: string) => process.stdout.write(`- ${m}\n`);

async function admin(path: string, body: unknown) {
  const r = await fetch(`${BASE}${path}`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
  return r.json();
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
  const db = new DatabaseSync(DB);
  const q = <T>(sql: string, ...p: Array<string | number>) => db.prepare(sql).all(...p) as T[];

  // 仮の参加者40人（端末・ブラウザの特徴を変える）
  const players: APIRequestContext[] = [];
  for (let i = 0; i < 40; i++) {
    const rc = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { 'user-agent': `sample-${i}`, 'x-device': `sample-dev-${i}`, 'x-client': `${360 + i}x800x2xAsia/Tokyox8` } });
    await rc.get('/api/today');
    players.push(rc);
  }
  for (let i = 0; i < 14; i++) await players[i]!.post('/api/nameplate', { data: { prefix: i % 10, core: (i * 3) % 10 } });

  // モチ子の「焦がす」お題の日まで、毎日みんなで遊ぶ
  const target = q<{ date: string }>("SELECT date FROM odai WHERE template = 'mochiko-koge' AND date > '2026-11-17' ORDER BY date LIMIT 1")[0];
  if (!target) throw new Error('作り置きにモチ子のお題がありません');
  say(`見本の日: ${target.date}`);
  let rng = 7;
  const rand = () => (rng = (rng * 9301 + 49297) % 233280) / 233280;
  for (;;) {
    const today = (await (await players[0]!.get('/api/today')).json()) as { odai: { id: number; date: string; options: unknown[] } };
    if (today.odai.date === target.date) break;
    const n = today.odai.options.length;
    const order = [0, 1, 2, 3].slice(0, n).sort(() => rand() - 0.5);
    for (const p of players.slice(0, 32)) {
      const r = rand();
      const pick = order[r < 0.55 ? 0 : r < 0.85 ? 1 : Math.min(2, n - 1)]!;
      await p.post('/api/bet', { data: { odaiId: today.odai.id, option: pick, stake: 10 * (1 + Math.floor(rand() * 10)) } });
    }
    await admin('/api/admin/clock', { addMs: DAY });
    if (today.odai.date.endsWith('22')) {
      // 日曜特番は運営が判定する
      const judging = q<{ id: number }>("SELECT id FROM odai WHERE status = 'judging'");
      for (const j of judging) await admin(`/api/admin/judge/${j.id}`, { outcome: 1, note: '見本のため仮の値で判定' });
    }
    say(`${today.odai.date} を遊んだ`);
  }

  // お題箱に投稿と票
  const boxes = [
    { title: '月曜の正午、福岡の気温の小数点以下は？', options: ['0〜3', '4〜6', '7〜9'], judgeMethod: '気象庁のアメダス「福岡」の月曜12時の気温を見る', genre: '天気' },
    { title: '月曜の正午、那覇の湿度の一の位は奇数？偶数？', options: ['奇数', '偶数', 'ちょうど0'], judgeMethod: '気象庁のアメダス「那覇」の月曜12時の湿度を見る', genre: '数字' },
    { title: '月曜の正午、札幌の気温はプラス？マイナス？', options: ['マイナス', '0〜2.9度', '3度以上'], judgeMethod: '気象庁のアメダス「札幌」の月曜12時の気温を見る', genre: '季節' },
  ];
  const sundayClose = Date.parse(`${target.date}T21:00:00+09:00`) + 6 * DAY;
  for (let i = 0; i < boxes.length; i++) {
    const r = await players[i]!.post('/api/box', { data: { ...boxes[i], resultAt: new Date(sundayClose + 15 * 3600e3).toISOString() } });
    const body = (await r.json()) as { id: number };
    for (let v = 5; v < 5 + (12 - i * 4); v++) await players[v]!.post(`/api/box/${body.id}/vote`);
  }

  // 本番の日: 答えを DB から読み、ほかの人は多くが外れる側に賭ける
  const odai = q<{ id: number; outcome: number }>('SELECT id, outcome FROM odai WHERE date = ?', target.date)[0]!;
  const o = odai.outcome;
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: 'sample-main', locale: 'ja-JP' });
  const page = await ctx.newPage();
  const shot = async (name: string, full = false) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  };

  // 名札とルーム（友だち3人）
  await page.goto(`${BASE}/rank`);
  await page.waitForSelector('[data-plate]');
  await page.selectOption('[data-p]', '0');
  await page.selectOption('[data-c]', '6');
  await page.click('[data-plate]');
  await page.waitForTimeout(500);
  await page.goto(`${BASE}/room`);
  await page.click('[data-new]');
  await page.waitForSelector('[data-copy]');
  const code = page.url().split('/').pop()!;
  for (const f of [1, 2, 3]) await players[f]!.post(`/api/rooms/${code}/join`);

  const plan: number[] = [];
  for (let i = 0; i < 40; i++) plan.push(i < 4 ? o : i < 26 ? (o + 1) % 3 : (o + 2) % 3);
  plan[1] = (o + 1) % 3; // 部屋の友だちは外れる
  plan[2] = (o + 2) % 3;
  plan[3] = (o + 1) % 3;
  plan[4] = o;
  for (let i = 0; i < 40; i++) await players[i]!.post('/api/bet', { data: { odaiId: odai.id, option: plan[i], stake: 10 * (2 + (i % 9)) } });

  await page.goto(BASE);
  await page.waitForSelector('.opt');
  await shot('s01-home');
  await shot('s01-home-full', true);
  await page.click(`[data-opt="${o}"]`);
  await page.click('[data-a="7"]');
  await page.click('[data-r="天気がそう言ってる"]').catch(() => page.click('[data-r]'));
  await shot('s02-choose');
  await page.click('[data-go]');
  await page.waitForSelector('.ticket');
  await page.waitForTimeout(2800); // 「受け取りました」の表示が消えるのを待つ
  await shot('s03-ticket');
  say('賭けた');

  await admin('/api/admin/clock', { addMs: 8.5 * 3600e3 });
  await page.goto(BASE);
  await page.waitForSelector('.opt');
  await shot('s04-fog');
  await admin('/api/admin/clock', { addMs: 0.5 * 3600e3 + 1000 });
  say('締切・集計');

  await page.goto(`${BASE}/r/${odai.id}`);
  await page.waitForTimeout(1300);
  await shot('s05-reveal-mist');
  await page.waitForFunction(() => document.querySelectorAll('.step.wait').length === 0, null, { timeout: 10000 });
  await page.waitForTimeout(800);
  await shot('s06-result');
  await shot('s06-result-full', true);

  await page.click('text=カードにする');
  await page.waitForSelector('.card-prev img');
  await shot('s07-card-page');
  const saveImg = async (name: string) => {
    const b64 = await page.evaluate(async () => {
      const src = (document.querySelector('.card-prev img') as HTMLImageElement).src;
      const buf = await (await fetch(src)).arrayBuffer();
      let s = '';
      new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
      return btoa(s);
    });
    writeFileSync(`${OUT}/${name}.png`, Buffer.from(b64, 'base64'));
  };
  await saveImg('c01-mine-fuse');
  await page.click('[data-fuse="0"]');
  await page.waitForTimeout(600);
  await saveImg('c02-mine-open');
  const shareText = await page.inputValue('textarea.share-text');
  writeFileSync(`${OUT}/share-text.txt`, shareText);
  const og = await fetch(`${BASE}/og/${odai.id}/masaka.png`);
  writeFileSync(`${OUT}/c03-og-masaka.png`, new Uint8Array(await og.arrayBuffer()));
  say('結果とカード');

  for (const [path, name] of [[`/room/${code}`, 's08-room'], ['/diary', 's09-diary'], ['/rank', 's10-rank'], ['/box', 's11-box']] as const) {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('.res-head');
    await shot(name);
  }
  await page.goto(`${BASE}/verify/${odai.id}`);
  await page.waitForSelector('text=一致しました');
  await shot('s12-verify');
  // 次の日のお題
  await page.goto(BASE);
  await page.waitForSelector('.opt');
  await shot('s13-next');

  await browser.close();
  db.close();
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n--- サーバー ---\n${log}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
}
