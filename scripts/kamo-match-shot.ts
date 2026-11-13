/**
 * 自動マッチングの見本を撮る（開発用）。ほかのプレイヤー5人に API で引退まで遊んでもらい、
 * 6人目が画面をひらいたときの出走表（ほかの人のカモが並ぶ）を撮る。
 * 使い方: npm run build してから tsx scripts/kamo-match-shot.ts → docs/sample/duck/d17-match.png
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

const PORT = 8795;
const BASE = `http://localhost:${PORT}`;
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x', RATE_LIMIT_PER_MIN: '1000' },
  stdio: 'ignore',
});
const NAMES = ['モモ', 'タロウ', 'ハナ', 'ソラ', 'コロ'];
/** 1人目のクッキー（あとで、その人として卵の画面を開き「留守のあいだに」を撮る）。 */
let firstCookie = '';
/** みんなのクッキー（仲間のリーグに入れるため）。 */
const cookies: string[] = [];
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  // ほかのプレイヤー（クッキーを覚えて、API だけで遊ぶ）
  for (const name of NAMES) {
    let cookie = '';
    const call = async (path: string, body?: unknown) => {
      const res = await fetch(`${BASE}${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0]!;
      return res.json() as Promise<Record<string, unknown>>;
    };
    const me = (await call('/api/kamo/me')) as { key: string; today: string };
    let c: Career = { ...newCareer(me.today, me.key), name };
    const turns: TurnChoice[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      const m = (await call('/api/kamo/match', { date: me.today, eggNo: 0, raceNo: k, stage: c.stage })) as { id: number; rivals: [] };
      const t: TurnChoice = { option: raceOptions(c, me.key).length - 1, training: (['run', 'swim', 'fly'] as const)[k % 3]!, food: 'pan', ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}), match: m.id };
      turns.push(t);
      c = playTurn(c, me.key, t, false, m.rivals).career;
    }
    await call('/api/kamo/run', { date: me.today, eggNo: 0, name, turns, quiz: { section: 'run', weather: 'hare', trait: 'majime' } });
    if (!firstCookie) firstCookie = cookie;
    cookies.push(cookie);
  }
  // 6人目が画面で遊ぶ
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP' })).newPage();
  await page.goto(`${BASE}/duck.html`);
  for (let i = 0; i < 10 && !(await page.$('.intro')); i++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.click('[data-go]');
  await page.click('[data-t="swim"]');
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
  await page.click('[data-f="sakana"]');
  // マッチング中 → 1羽ずつ見つかる → そろった → 出走表
  await page.waitForSelector('.matching', { timeout: 10000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'docs/sample/duck/d17a-matching.png' });
  await page.waitForSelector('.matching tr.found:nth-of-type(3), .matching tr.found ~ tr.found ~ tr.found', { timeout: 10000 }).catch(() => undefined);
  await page.screenshot({ path: 'docs/sample/duck/d17b-found.png' });
  await page.waitForSelector('text=そろいました！', { timeout: 10000 });
  await page.screenshot({ path: 'docs/sample/duck/d17c-ready.png' });
  await page.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
  await page.locator('.entries').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/sample/duck/d17-match.png' });
  // 1人目がリーグを作り、2・3人目が入る
  const post = async (cookie: string, path: string, body: unknown) => (await fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) })).json() as Promise<{ code: string }>;
  const { code } = await post(cookies[0]!, '/api/kamo/league', { name: 'カモ部' });
  for (const ck of cookies.slice(1, 3)) await post(ck, `/api/kamo/league/${code}/join`, {});
  // 1人目として卵の画面を開く（ほかの4人のレースで走った成績が届く）
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP' });
  const [k, v] = firstCookie.split('=');
  await ctx2.addCookies([{ name: k!, value: v!, url: BASE }]);
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/duck.html`);
  await p2.waitForSelector('.news', { timeout: 10000 });
  await p2.locator('.news').scrollIntoViewIfNeeded();
  await p2.screenshot({ path: 'docs/sample/duck/d18-news.png' });
  // 週間カップ
  await p2.click('[data-week]');
  await p2.waitForSelector('.week-table', { timeout: 10000 });
  await p2.screenshot({ path: 'docs/sample/duck/d19-week.png' });
  // 仲間のリーグ
  await p2.click('[data-back]');
  await p2.click('[data-league]');
  await p2.waitForSelector('.league', { timeout: 10000 });
  await p2.screenshot({ path: 'docs/sample/duck/d20-league.png' });
  await browser.close();
  process.stdout.write('docs/sample/duck/d17-match.png, d18-news.png\n');
} finally {
  server.kill();
}
