/**
 * カモ杯の試作を動かして、画面とレースの途中を撮る（確認用）。
 * 使い方: npm run build してから tsx scripts/duck-shots.ts [出力先]
 */
import { chromium } from 'playwright';
import { waitDotFont } from './dot-font.ts';
import { foodChipOn } from './food-chip.ts';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] ?? 'docs/sample/duck';
const PORT = 8796;
const BASE = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ':memory:', ADMIN_TOKEN: 'x', HASH_SALT: 'x', ALLOW_CLOCK: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
/** 進み具合を1行ずつ書き出す。 */
const say = (m: string) => process.stdout.write(`- ${m}\n`);
const errors: string[] = [];
/** この回に撮った画面の名前。 */
const taken = new Set<string>();
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/duck.html`)).ok) break;
    } catch {
      /* 起動中 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({
    channel: 'msedge',
    args: ['--host-resolver-rules=MAP pagead2.googlesyndication.com 127.0.0.1, MAP *.googlesyndication.com 127.0.0.1'],
  });
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.DUCK_W ?? 390), height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  const shot = (name: string) => {
    taken.add(name);
    return page.screenshot({ path: `${OUT}/${name}.png` });
  };
  /** 2戦目からの出走前は、はじめは「おまかせで出走」だけ（D314）。はじめての回だけ撮ってから、「自分で選ぶ」で開く。 */
  const openManual = async () => {
    const manual = await page.$('[data-manual]:visible');
    if (!manual) return;
    if (!taken.has('d11-simple-paddock')) await shot('d11-simple-paddock');
    await manual.click();
    // レースが選べるときはレースの札が、1つだけのときは調教の札が出る
    await page.waitForSelector('[data-o]:visible, [data-t]:visible');
  };
  /** 出走前の手順（レースを選ぶ → 調教 → エサ）。アニメが終わるのを待つ。 */
  const prepare = async (t: string, f: string, shots = false) => {
    await page.waitForSelector('[data-t]', { state: 'attached' });
    // デビュー戦も2戦目からと同じ（D364）。はじめての人が通る「おまかせで出走」で走る（出走まで進むので、呼んだ側は出走を押さない）
    if (await page.locator('[data-auto]:visible').count()) {
      if (shots) await shot('d03-first-paddock');
      await page.click('[data-auto]');
      return;
    }
    await openManual();
    if (await page.$('[data-o="1"]:visible')) await page.click('[data-o="1"]');
    if (shots) await shot('d03-race-pick');
    await page.click(`[data-t="${t}"]`);
    await page.click('[data-t-ok]');
    if (shots) {
      await page.waitForTimeout(700);
      await page.locator('[data-stage]').scrollIntoViewIfNeeded();
      await shot('d03b-training-anim');
    }
    await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 8000 });
    if (shots) await shot('d03c-training-feel');
    await page.click(await foodChipOn(page, f));
    await page.click('[data-f-ok]');
    if (shots) {
      await page.waitForTimeout(1200);
      await page.locator('[data-stage]').scrollIntoViewIfNeeded();
      await shot('d03d-food-anim');
    }
    await page.waitForSelector('[data-feel-food] .feel-mark', { timeout: 8000 });
    await page.waitForSelector('[data-start]:not([disabled])');
    if (shots) {
      await page.locator('.entries').scrollIntoViewIfNeeded();
      await shot('d03e-entries');
    }
  };

  // 日付はサーバーの今日（記録とシェアの着地ページまで通すため）
  await page.goto(`${BASE}/duck.html${process.env.DUCK_LANG ? `?lang=${process.env.DUCK_LANG}` : ''}`);
  await waitDotFont(page);
  await page.waitForTimeout(400);
  await shot('d01-egg');
  // 読みもののページ（遊び方・利用規約）
  await page.click('[data-page="how"]');
  await page.waitForSelector('.sheet');
  await shot('d00a-how');
  await page.click('[data-close]');
  await page.click('[data-page="terms"]');
  await shot('d00b-terms');
  await page.click('[data-close]');
  await page.click('[data-page="stream"]');
  await page.waitForSelector('.sheet');
  await shot('d00c-stream');
  // 広い画面（パソコン。D229 で配信モードのかわりに、自動で大きく出す）で、レースの絵まで撮る
  {
    const wide = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, locale: 'ja-JP' });
    const w = await wide.newPage();
    w.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    await w.goto(`${BASE}/duck.html`);
    await w.waitForSelector('[data-egg]');
    for (let k = 0; k < 8 && !(await w.$('.intro')); k++) {
      await w.click('[data-egg]').catch(() => undefined);
      await w.waitForTimeout(150);
    }
    await w.waitForSelector('.intro');
    await w.click('[data-go]');
    // デビュー戦は「おまかせで出走」の1回で走る（D364）
    await w.click('[data-auto]', { timeout: 20_000 });
    await w.waitForSelector('canvas');
    await w.waitForTimeout(4000);
    await w.screenshot({ path: `${OUT}/d21-stream-race.png` });
    taken.add('d21-stream-race');
    await wide.close();
  }
  await page.click('[data-close]');
  // 音をありにして最後まで遊ぶ（鳴らす処理でエラーが出ないことも確かめる）
  // BGM と効果音のボタンを両方入れる（D195。音楽をつけたまま最後まで遊ぶ）
  await page.click('[data-menu]');
  await page.click('[data-bgm]');
  await page.click('[data-se]');
  await page.keyboard.press('Escape');
  await page.locator('.top').screenshot({ path: `${OUT}/d01d-sound-on.png` });
  for (let k = 0; k < 3; k++) await page.click('[data-egg]');
  await shot('d01b-egg-crack');
  for (let k = 0; k < 4 && !(await page.$('.intro')); k++) {
    await page.click('[data-egg]').catch(() => undefined);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(400);
  await shot('d01c-hatched');
  await page.waitForSelector('.intro');
  await shot('d02-intro');
  await page.click('[data-go]');
  await prepare('swim', 'sakana', true);
  await page.waitForSelector('canvas');
  // レースの途中（実時間で撮る）
  for (const [ms, name] of [
    [1200, 'd04-race-start'],
    [3000, 'd05-race-a'],
    [3000, 'd06-race-b'],
    [3000, 'd07-race-c'],
    [3000, 'd08-race-d'],
    [3000, 'd09-race-finish'],
  ] as const) {
    await page.waitForTimeout(ms);
    await shot(name);
    if (await page.$('[data-next]')) break;
  }
  await page.waitForSelector('[data-next]', { timeout: 30_000 });
  await shot('d10-result');
  if (await page.$('.review')) {
    await page.locator('.review').scrollIntoViewIfNeeded();
    await shot('d10b-review');
  }
  say('1レース目');

  // 現役生活を最後まで（2倍速、結果へ飛ばしながら）
  let tacticShot = false;
  let kotsuRowShot = false;
  const kotsuShot = new Set<string>();
  const foods = ['pan', 'pan', 'pan', 'aona', 'sakana', 'pan', 'pan', 'aona'];
  for (let k = 0; k < 40; k++) {
    if (await page.$('.retire, [data-progress]')) break;
    const next = await page.$('[data-next]');
    if (next) {
      await next.click();
      await page.waitForTimeout(300);
    }
    // お別れの場面（D459。読み当ての前）。撮って、読み当てへ
    if (await page.$('[data-ending]')) {
      await page.click('[data-end-skip]');
      await page.waitForTimeout(300);
      await shot('d12c-farewell');
      await page.click('[data-end-next]');
      await page.waitForTimeout(300);
    }
    // 引退の前の読み当て
    if (await page.$('[data-qs]')) {
      await page.click('[data-qs="swim"]');
      await page.click('[data-qw="ame"]');
      await page.click('[data-qt]');
      await shot('d12a-quiz');
      await page.click('[data-answer]');
      await page.click('[data-end-skip]');
      await page.click('[data-end-next]');
      break;
    }
    // 勝ち上がりの画面（勝ち上がったときだけ出る）
    if (await page.$('[data-go]')) {
      await shot('d11c-stage-up');
      await page.click('[data-go]');
      // 未勝利を脱出したあとは、区切りの広告の枠（D223）。撮って、消えるまで待つ
      if (await page.waitForSelector('[data-ad-break]', { timeout: 1000 }).catch(() => null)) {
        if (!taken.has('d11g-ad-break')) await shot('d11g-ad-break');
        await page.waitForSelector('[data-ad-break]', { state: 'detached', timeout: 10_000 });
      }
    }
    // 今週のシーズンの画面（D106）: 今日の1戦・休んだ日の取り戻し（広告）・明日の前倒し（広告）
    if (await page.waitForSelector('.season-box', { timeout: 1500 }).catch(() => null)) {
      if (!taken.has('d17-season')) {
        await page.waitForTimeout(300);
        await shot('d17-season');
        await page.screenshot({ path: `${OUT}/d17-season-full.png`, fullPage: true });
      }
      if (await page.$('[data-quiz]')) {
        await page.click('[data-quiz]');
        continue;
      }
      const b = (await page.$('[data-run]'))
        ? '[data-run]'
        : (await page.$('[data-catchup]'))
          ? '[data-catchup]'
          : (await page.$('[data-advance]'))
            ? '[data-advance]'
            : null;
      if (!b) break;
      await page.click(b);
      await page.waitForSelector('[data-t]');
    }
    if (await page.$('[data-t]')) {
      if (k === 0) {
        // 2レース目の出走前（読みメモが埋まり、レースの合いそう度が出る）
        await openManual();
        await page.waitForSelector('.memo');
        await page.locator('.memo').scrollIntoViewIfNeeded();
        await shot('d11a-memo');
        if (await page.$('[data-o="0"]')) await page.click('[data-o="0"]');
        await page.locator('[data-train-hint]').scrollIntoViewIfNeeded();
        await shot('d11b-train-hint');
      }
      // コツのつかみかけ（下見所のわざの行。出たときだけ撮る）
      if (!kotsuRowShot && (await page.$('.tag.kotsu'))) {
        kotsuRowShot = true;
        await page.locator('[data-waza-row]').scrollIntoViewIfNeeded();
        await shot('d11f-kotsu-row');
      }
      // 同じ調教を続けると、コツがそろいやすい（見本のため、走りこみを続ける）
      await prepare(k < 3 ? 'run' : ['run', 'swim', 'fly', 'rest'][k % 4]!, foods[k % foods.length]!);
      // 調教のコツ（出たときだけ撮る）
      if (!kotsuShot.has('learned') && (await page.$('div.kotsu.learned'))) {
        kotsuShot.add('learned');
        await page.locator('[data-feel-train]').scrollIntoViewIfNeeded();
        await shot('d11e-kotsu-learned');
      } else if (!kotsuShot.has('got') && (await page.$('div.kotsu'))) {
        kotsuShot.add('got');
        await page.locator('[data-feel-train]').scrollIntoViewIfNeeded();
        await shot('d11e-kotsu');
      }
    }
    if (k === 0 && (await page.$('.result-hero'))) await shot('d10c-result-hero');
    // トーナメントの作戦（最初の1回だけ撮る）
    if (!tacticShot && (await page.$('[data-tac]'))) {
      tacticShot = true;
      await page.click('[data-tac="sashi"]');
      await page.locator('[data-tac]').first().scrollIntoViewIfNeeded();
      await shot('d11d-tactic');
    }
    if (await page.$('[data-b]')) {
      await shot('d11-final-bet');
      await page.click('[data-b="1"]');
    }
    if (await page.$('[data-start]')) {
      await page.click('[data-start]');
      await page.waitForSelector('canvas');
      await page.click('[data-skip]');
      await page.waitForSelector('[data-next]');
    }
  }
  await page.waitForTimeout(800);
  await shot('d12b-progress');
  await page.waitForSelector('.card-png', { timeout: 60_000 });
  await page.waitForTimeout(300);
  await shot('d12-retire');
  await page.screenshot({ path: `${OUT}/d12-retire-full.png`, fullPage: true });
  say('引退カード');
  // シェアの着地ページ（記録の番号が出ていれば）
  const savedText = (await page.textContent('[data-saved]')) ?? '';
  const no = /No\.(\d+)/.exec(savedText)?.[1];
  if (no) {
    const p3 = await ctx.newPage();
    await p3.goto(`${BASE}/k/${no}`);
    await p3.waitForSelector('[data-play]');
    await p3.waitForTimeout(500);
    await p3.screenshot({ path: `${OUT}/d16-landing.png` });
    await p3.close();
    say('着地ページ');
  }
  // 今日のカモの画面（終わったカモ）→ お店（D103）
  await page.click('[data-home]');
  await page.waitForSelector('[data-album]');
  await page.click('[data-shop]');
  await page.waitForSelector('.shop-pt');
  await page.waitForTimeout(200);
  await shot('d22-shop');
  await page.screenshot({ path: `${OUT}/d22-shop-full.png`, fullPage: true });
  await page.click('[data-back]');
  // 終わった今週のシーズンと、今週の順位
  await page.waitForSelector('.season-box');
  await page.waitForTimeout(300);
  await shot('d17c-season-done');
  await page.click('[data-week]');
  await page.waitForSelector('.week-table, .frame .muted');
  await shot('d18-week');
  await page.click('[data-back]');
  await page.waitForSelector('[data-album]');
  await page.click('[data-album]');
  await page.waitForSelector('.album-grid');
  await shot('d14-album');
  await page.screenshot({ path: `${OUT}/d14-album-full.png`, fullPage: true });
  say('図鑑');
  // 今日の決勝（みんなのカモ）を予想して見る
  await page.click('[data-back]');
  // 予想の画面（D217: 毎時・昼の SG・夜21時）から、夜21時の欄へ
  await page.click('[data-predict]');
  // 毎時の予想レースの札（版3の日は21時の回がないので、夜21時の欄は出ない。D227・D247）
  await page.waitForSelector('[data-pk], [data-final]');
  await page.waitForTimeout(300);
  await shot('d15c-predict');
  if (await page.$('[data-final]')) {
    await page.click('[data-final]');
    await page.waitForSelector('[data-b]');
    if (!(await page.$('[data-see]'))) {
      // 締切の前: 予想する → サーバーの時計を締切のあとへ進める → もう一度ひらいて、結果のレースを見る
      await page.click('[data-b="2"]');
      await page.waitForSelector('[data-b="2"][aria-pressed="true"]');
      await shot('d15-final');
      const f = (await (await fetch(`${BASE}/api/kamo/final`)).json()) as { closeAt: string };
      await fetch(`${BASE}/api/admin/clock`, {
        method: 'POST',
        headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
        body: JSON.stringify({ addMs: Date.parse(f.closeAt) - Date.now() + 60_000 }),
      });
      await page.click('[data-back]');
      await page.waitForSelector('[data-final]');
      await page.click('[data-final]');
    }
    await page.waitForSelector('[data-see]');
    await shot('d15a-final-closed');
    await page.click('[data-see]');
    await page.waitForSelector('canvas');
    await page.click('[data-skip]');
    await page.waitForSelector('[data-next]');
    await page.screenshot({ path: `${OUT}/d15b-final-result.png`, fullPage: true });
  }
  say('今日の決勝');

  await ctx.close();

  // レースだけを大きく撮る（デスクトップ幅・3倍）
  const ctx2 = await browser.newContext({ viewport: { width: 640, height: 900 }, deviceScaleFactor: 1, locale: 'ja-JP' });
  const p2 = await ctx2.newPage();
  // サーバーにつながらないときの練習の決勝（すぐにレースが見られる）
  await p2.route('**/api/kamo/**', (r) => r.abort());
  await p2.goto(`${BASE}/duck.html?date=2026-11-14`);
  // つながらないときの練習の決勝は D207 で外した（「つながっていません」の画面）。ないときは、大きなレースの絵は撮らない
  if (!(await p2.waitForSelector('[data-final]', { timeout: 5000 }).catch(() => null))) {
    await browser.close();
    say('（大きなレースの絵は、練習の決勝がないので撮らない。広い画面のレースは d21-stream-race）');
  } else {
    await p2.click('[data-final]');
    await p2.click('[data-b="3"]');
    await p2.click('[data-start]');
    await p2.waitForSelector('canvas');
    for (const [ms, name] of [
      [2500, 'r1'],
      [3000, 'r2'],
      [3000, 'r3'],
      [3000, 'r4'],
      [2500, 'r5'],
    ] as const) {
      await p2.waitForTimeout(ms);
      const c = await p2.$('.race-wrap');
      await c?.screenshot({ path: `${OUT}/${name}.png` });
    }
    await browser.close();
  }
  if (errors.length) throw new Error(`画面のエラー: ${errors.join('\n')}`);
  // 勝ち上がらなかった回は、トーナメントの画面が撮れない（古い画像が残るので、知らせる）
  const missed = ['d17-season', 'd11c-stage-up', 'd11d-tactic', 'd11-final-bet', 'd11e-kotsu', 'd11f-kotsu-row'].filter((n) => !taken.has(n));
  if (missed.length) say(`撮れなかった画面（前の画像のまま）: ${missed.join(' ')}`);
  say('完了');
} catch (e) {
  process.stderr.write(`${(e as Error).stack}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
  process.exit();
}
