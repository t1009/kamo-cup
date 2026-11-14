/**
 * 今週のシーズンを、決勝まで行くカモで最後まで遊んで、勝ち上がり・作戦・決勝の予想・引退カードの画面を撮る（確認用）。
 * 決勝まで行くカモは、手順を先に計算して探す（プレイヤーの番号から鍵が決まるので、決勝まで行く番号を選んで、その番号で画面を開く）。
 * 使い方: npm run build してから tsx scripts/duck-season-shots.ts [出力先]
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { weekStart } from '../src/core/duckevent.ts';

const OUT = process.argv[2] ?? 'docs/sample/duck';
const PORT = 8794;
const BASE = `http://localhost:${PORT}`;
const SALT = 'shots';
const NAME = 'ガー子';
const W = Number(process.env.DUCK_W ?? 390);
const LANG = process.env.DUCK_LANG ? `?lang=${process.env.DUCK_LANG}` : '';
mkdirSync(OUT, { recursive: true });
const say = (m: string) => process.stdout.write(`- ${m}\n`);

/** 1戦の手順（何番目のレース・調教・エサ）。画面でも同じものを押す。作戦は差し。 */
interface Step { o: number; t: 'run' | 'swim' | 'fly' | 'rest'; f: 'pan' | 'sakana' | 'aona' }
const TS = ['run', 'swim', 'fly', 'rest'] as const;
const FS = ['pan', 'sakana', 'aona'] as const;
function choiceAt(c: Career, key: string, st: Step): TurnChoice {
  const n = raceOptions(c, key).length;
  return { option: st.o % n, training: st.t, food: st.f, ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}) };
}

/** 決勝まで行く（できれば優勝する）プレイヤーの番号を探す。 */
function findPlayer(week: string): { pid: string; champion: boolean; stages: string[]; steps: Step[] } {
  // 今週の卵とレース表は全員おなじ（D116）なので、人だけでなく手順もでたらめに変えて探す
  let best: { pid: string; champion: boolean; stages: string[]; steps: Step[] } | null = null;
  for (let i = 0; i < 6000; i++) {
    const pid = randomBytes(16).toString('hex');
    const key = createHash('sha256').update(`kamo:${SALT}:${pid}`).digest('hex').slice(0, 16);
    const steps: Step[] = Array.from({ length: 7 }, () => ({ o: Math.floor(Math.random() * 3), t: TS[Math.floor(Math.random() * 4)]!, f: FS[Math.floor(Math.random() * 3)]! }));
    let c: Career = { ...newCareer(week, key, 0), name: NAME };
    const stages: string[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      stages.push(c.stage);
      c = playTurn(c, key, choiceAt(c, key, steps[k]!)).career;
    }
    const final = stages.includes('kessho');
    const champion = c.endReason === 'kanso';
    if (champion) return { pid, champion, stages, steps };
    if (final && !best) best = { pid, champion, stages, steps };
  }
  if (!best) throw new Error('決勝まで行くカモが見つかりませんでした');
  return best;
}

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: SALT, RATE_LIMIT_PER_MIN: '1000' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

/** 出走前の手順を押して走り、結果まで。 */
async function race(p: Page, st: Step, shot: (n: string) => Promise<unknown>, taken: Set<string>): Promise<void> {
  await p.waitForSelector('[data-t]');
  const opt = await p.$$('[data-o]');
  // 重賞のレース選び（G3 と G2。D112）
  if (!taken.has('d11i-grade-pick') && (await p.$('.tag.grade'))) {
    await p.locator('.opts-list').scrollIntoViewIfNeeded();
    await shot('d11i-grade-pick');
  }
  if (opt.length > 1) await p.click(`[data-o="${st.o % opt.length}"]`);
  await p.click(`[data-t="${st.t}"]`);
  await p.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10000 });
  await p.click(`[data-f="${st.f}"]`);
  await p.waitForSelector('[data-feel-food] .feel-mark', { timeout: 10000 });
  // 作戦と決勝の予想の欄は、出走表ができてから出る
  await p.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
  if (await p.$('[data-tac]')) {
    await p.click('[data-tac="sashi"]');
    if (!taken.has('d11d-tactic')) {
      await p.locator('[data-tac]').first().scrollIntoViewIfNeeded();
      await shot('d11d-tactic');
    }
  }
  if (await p.$('[data-b]')) {
    await p.locator('[data-b]').first().scrollIntoViewIfNeeded();
    await shot('d11-final-bet');
    await p.click('[data-b="1"]');
  }
  await p.waitForSelector('[data-start]:not([disabled])', { timeout: 10000 });
  await p.click('[data-start]');
  await p.waitForSelector('canvas');
  if (!taken.has('d05-race-mine')) {
    await p.waitForTimeout(3500);
    await shot('d05-race-mine');
  }
  await p.click('[data-skip]');
  await p.waitForSelector('[data-next]');
}

try {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const found = findPlayer(weekStart(today));
  say(`プレイヤー ${found.pid.slice(0, 8)}…（${found.champion ? '優勝する' : '決勝まで行く'}。${found.stages.join('→')}）`);
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP' });
  await ctx.addCookies([{ name: 'kc_pid', value: found.pid, url: BASE }]);
  const p = await ctx.newPage();
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  const taken = new Set<string>();
  const shot = (n: string) => {
    taken.add(n);
    return p.screenshot({ path: `${OUT}/${n}.png` });
  };
  await p.goto(`${BASE}/duck.html${LANG}`);
  await p.waitForSelector('[data-egg]');
  for (let i = 0; i < 10 && !(await p.$('[data-name]')); i++) {
    await p.click('[data-egg]').catch(() => undefined);
    await p.waitForTimeout(150);
  }
  await p.fill('[data-name]', NAME);
  await p.click('[data-go]');
  // 1日1戦の枠は、今日の1戦・休んだ日の取り戻し・明日の前倒しで7戦まで（広告を出さない設定なので、すぐ走れる）
  for (let k = 0, guard = 0; guard < 60; guard++) {
    await p.waitForTimeout(200);
    if (await p.$('[data-qs]')) break;
    if (await p.$('[data-t]')) {
      await race(p, found.steps[k++]!, shot, taken);
      continue;
    }
    if (await p.$('[data-next]')) {
      await p.click('[data-next]');
      continue;
    }
    if (await p.$('[data-go]')) {
      if (!taken.has('d11c-stage-up')) await shot('d11c-stage-up');
      else if ((await p.textContent('.res-head'))?.includes('デビュー') && !taken.has('d11c-debut')) await shot('d11c-debut');
      await p.click('[data-go]');
      continue;
    }
    if (await p.$('[data-quiz]')) {
      await p.click('[data-quiz]');
      continue;
    }
    if (await p.$('.season-cal')) {
      if (k === 3 && !taken.has('d17d-season-mid')) {
        await p.waitForTimeout(300);
        await shot('d17d-season-mid');
      }
      const b = (await p.$('[data-run]')) ? '[data-run]' : (await p.$('[data-catchup]')) ? '[data-catchup]' : (await p.$('[data-advance]')) ? '[data-advance]' : null;
      if (!b) throw new Error('走れる1戦がないのに、シーズンが終わらない');
      await p.click(b);
      await p.waitForSelector('[data-t]');
    }
  }
  await p.waitForSelector('[data-qs]');
  await p.click('[data-qs="swim"]');
  await p.click('[data-qw="ame"]');
  await p.click('[data-qt]');
  await p.click('[data-answer]');
  await p.waitForSelector('.card-png', { timeout: 60000 });
  await p.waitForTimeout(1500);
  await shot(found.champion ? 'd12-retire-champion' : 'd12-retire-final');
  await p.screenshot({ path: `${OUT}/${found.champion ? 'd12-retire-champion' : 'd12-retire-final'}-full.png`, fullPage: true });
  say(`撮った画面: ${[...taken].join(' ')}`);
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
