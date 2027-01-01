/**
 * 今日の卵を、決勝まで行くカモで最後まで遊んで、勝ち上がり・作戦・決勝の予想・引退カードの画面を撮る（確認用）。
 * 決勝まで行くカモは、手順を先に計算して探す（プレイヤーの番号から鍵が決まるので、決勝まで行く番号を選んで、その番号で画面を開く）。
 * その日のうちに続けて走る（D147。次の日の10時から）。G1 は毎晩21時の KAMO CUP なので、調教などを決めて21時5分に結果を見る。
 * 使い方: npm run build してから tsx scripts/duck-season-shots.ts [出力先]
 */
import { chromium, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { foodChipOn } from './food-chip.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

const OUT = process.argv[2] ?? 'docs/sample/duck';
const PORT = 8794;
const BASE = `http://localhost:${PORT}`;
const SALT = 'shots';
const NAME = 'ガー子';
const W = Number(process.env.DUCK_W ?? 390);
const LANG = process.env.DUCK_LANG ? `?lang=${process.env.DUCK_LANG}` : '';
mkdirSync(OUT, { recursive: true });
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);

/** 1戦の手順（何番目のレース・調教・エサ）。画面でも同じものを押す。作戦は差し。 */
interface Step {
  o: number;
  t: 'run' | 'swim' | 'fly' | 'rest';
  f: 'pan' | 'sakana' | 'aona';
}
const TS = ['run', 'swim', 'fly', 'rest'] as const;
const FS = ['pan', 'sakana', 'aona'] as const;
/** 手順の1戦を、そのときのレースの数に合わせて画面の選び方にする（未勝利戦のあとは作戦を差しに）。 */
function choiceAt(c: Career, key: string, st: Step): TurnChoice {
  const n = raceOptions(c, key).length;
  return { option: st.o % n, training: st.t, food: st.f, ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}) };
}

/** 決勝まで行く（できれば優勝する）プレイヤーの番号を探す。 */
function findPlayer(week: string): { pid: string; champion: boolean; stages: string[]; steps: Step[] } {
  // 今日の卵とレース表は全員おなじ（D116）なので、人だけでなく手順もでたらめに変えて探す
  let best: { pid: string; champion: boolean; stages: string[]; steps: Step[] } | null = null;
  for (let i = 0; i < 6000; i++) {
    const pid = randomBytes(16).toString('hex');
    const key = createHash('sha256').update(`kamo:${SALT}:${pid}`).digest('hex').slice(0, 16);
    const steps: Step[] = Array.from({ length: 10 }, () => ({
      o: Math.floor(Math.random() * 3),
      t: TS[Math.floor(Math.random() * 4)]!,
      f: FS[Math.floor(Math.random() * 3)]!,
    }));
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
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: SALT, RATE_LIMIT_PER_MIN: '1000', ALLOW_CLOCK: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

/** サーバーの時計を進める（進めたあとの時刻）。 */
async function addClock(ms: number): Promise<number> {
  const r = await fetch(`${BASE}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}
/** 時刻（ミリ秒）を日本時間の日付（YYYY-MM-DD）にする。 */
const jstDay = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
/** 今日（日本時間）の hh:mm へ。nextDay なら次の日の hh:mm へ。 */
async function toTime(hhmm: string, nextDay = false): Promise<void> {
  const now = await addClock(0);
  const d = jstDay(now + (nextDay ? 86_400e3 : 0));
  await addClock(Date.parse(`${d}T${hhmm}:00+09:00`) - now);
}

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
  await p.click('[data-t-ok]');
  await p.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  await p.click(await foodChipOn(p, st.f));
  await p.click('[data-f-ok]');
  await p.waitForSelector('[data-feel-food] .feel-mark', { timeout: 10_000 });
  // 作戦と決勝の予想の欄は、出走表ができてから出る
  await p.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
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
  await p.waitForSelector('[data-start]:not([disabled])', { timeout: 10_000 });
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
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  // 次の日の10時から（その日のうちに走りきる）
  await toTime('10:00', true);
  const found = findPlayer(jstDay(await addClock(0)));
  say(`プレイヤー ${found.pid.slice(0, 8)}…（G1 まで行く。${found.stages.join('→')}。G1 は21時の KAMO CUP なので、結果は走ってみるまで分からない）`);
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
  // 続けて走る。G1 に上がったら、調教などを決めて21時5分に結果を見る
  for (let k = 0, guard = 0; guard < 80; guard++) {
    await p.waitForTimeout(200);
    if (await p.$('[data-qs]')) break;
    if (await p.$('[data-ending]')) {
      await p.click('[data-end-skip]');
      await p.click('[data-end-next]');
      continue;
    }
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
    // 21時の KAMO CUP（D125）: 調教・エサ・作戦を決める → 21時5分に結果を見る
    if (await p.$('[data-cup-watch]')) {
      await p.click('[data-cup-watch]');
      await p.waitForSelector('canvas');
      if (!taken.has('d19-cup-race')) {
        await p.waitForTimeout(3500);
        await shot('d19-cup-race');
      }
      await p.click('[data-skip]');
      await p.waitForSelector('[data-next]');
      if (!taken.has('d19-cup-result')) await shot('d19-cup-result');
      continue;
    }
    if (await p.$('[data-cup-go]')) {
      await p.click('[data-ct="swim"]');
      await p.click('[data-cf="sakana"]');
      await p.click('[data-cc="sashi"]');
      // 言葉によらず、保存の返事を待つ（英語の画面でも撮れるように）
      await Promise.all([p.waitForResponse((r) => r.url().includes('/api/kamo/cup/prep')), p.click('[data-cup-go]')]);
      await p.waitForTimeout(300);
      if (!taken.has('d19-cup-prep')) {
        await p.locator('.cup-box').scrollIntoViewIfNeeded();
        await shot('d19-cup-prep');
        await p.screenshot({ path: `${OUT}/d19-cup-prep-full.png`, fullPage: true });
      }
      await toTime('21:05');
      await p.reload();
      await p.waitForSelector('[data-cup-watch], .season-box', { timeout: 10_000 });
      continue;
    }
    if ((await p.$('.cup-box')) && !(await p.$('[data-cup-go]')) && (await p.$('.season-box'))) {
      // 締め切った夜は、21時5分へ
      await toTime('21:05');
      await p.reload();
      await p.waitForSelector('.season-box, [data-qs], [data-quiz]', { timeout: 10_000 });
      continue;
    }
    if (await p.$('.season-box')) {
      if (k === 3 && !taken.has('d17d-season-mid')) {
        await p.waitForTimeout(300);
        await shot('d17d-season-mid');
      }
      if (await p.$('[data-cup]')) {
        await p.waitForSelector('.cup-box, [data-cup-go]', { timeout: 10_000 });
        continue;
      }
      if (!(await p.$('[data-run]'))) {
        // 今夜のレースを待っている: 21時5分へ
        await toTime('21:05');
        await p.reload();
        await p.waitForSelector('.season-box, [data-qs], [data-quiz]', { timeout: 10_000 });
        continue;
      }
      await p.click('[data-run]');
      await p.waitForSelector('[data-t]');
    }
  }
  await p.waitForSelector('[data-qs]');
  await p.click('[data-qs="swim"]');
  await p.click('[data-qw="ame"]');
  await p.click('[data-qt]');
  await p.click('[data-answer]');
  await p.click('[data-end-skip]');
  await p.click('[data-end-next]');
  await p.waitForSelector('.card-png', { timeout: 60_000 });
  await p.waitForTimeout(1500);
  // 優勝したかは KAMO CUP の結果しだい
  const champ = ((await p.textContent('body')) ?? '').includes('優勝') ? 'd12-retire-champion' : 'd12-retire-final';
  await shot(champ);
  await p.screenshot({ path: `${OUT}/${champ}-full.png`, fullPage: true });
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
