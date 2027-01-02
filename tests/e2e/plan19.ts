/**
 * 出走前の3枚の札（D397）と巣の卵（D396）の e2e。どちらも 2026-12-26 の卵から。時計をその日まで進めるので、前の版の日を試す流れのあと（いちばん最後）に流す。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { nestEggOf, starsOf } from '../../src/core/ducknest.ts';
import { newCareer, type Career } from '../../src/core/duckrace.ts';
import { AIM_RULES, rulesFrom } from '../../src/core/duckrules.ts';
import { playTurn, type TurnChoice } from '../../src/core/duckturn.ts';
import { kamoKey } from '../../src/server/kamo.ts';
import { favoriteFlow } from './favorite20.ts';
import { yesterdayFlow } from './yesterday.ts';
import { answerQuiz, sayGoodbye } from './farewell.ts';
import { hatch } from './first-visit.ts';
import { planPick } from './picks.ts';
import { numbersShown } from './race-clock.ts';
import { addClock, BASE, jstDay, launchBrowser, noOverflow, runFrom, say } from './kit.ts';
import { inviteBackFlow, midnightFlow, retireHeadFlow } from './midnight.ts';
import { leaveQuizFlow } from './quiz-leave.ts';
import { slowLineFlow } from './slow-line.ts';
import { raceFits } from './race-fit.ts';

/** 札の数。 */
const CARDS = 3;
/** きたえる区間のボタンの数（陸・水・空）と、指で押しやすい高さ（px）。 */
const SECTION_BUTTONS = 3;
const TOUCH_MIN = 44;
/** 出走表の相手の数（6羽立ての、自分のほか）。 */
const RIVALS = 5;
/** 着順のわけの行の数（D392。版29からスタミナも。D428）。 */
const WHY_ROWS = 4;
/** 走らせるカモを探す数の上限。 */
const SEARCH_MAX = 3000;

/** 見本の画像を撮る（置き場所の E2E_SHOTS を渡したときだけ）。 */
async function shot(page: Page, name: string): Promise<void> {
  const width = page.viewportSize()?.width ?? 0;
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${String(width)}.png`, fullPage: true });
}

/** 札で区間を選べる版25（D415）の日の朝10時より前なら、そこへ時計を進める。 */
export async function toPlanDay(): Promise<void> {
  const from = Date.parse(`${rulesFrom(AIM_RULES)}T10:00:00+09:00`);
  await addClock(from - (await addClock(0)));
}

/** レースをとばして、結果の画面まで。 */
async function toResult(page: Page): Promise<void> {
  await page.click('[data-skip]', { timeout: 30_000 });
  await page.waitForSelector('[data-next]', { timeout: 15_000 });
  // 「次へ」は、下まで送らなくても押せる（画面の下にとまる。D400）
  const next = (await page.locator('[data-next]').boundingBox())!;
  assert.ok(next.y + next.height <= (page.viewportSize()?.height ?? 0), `「次へ」が画面の外にある: ${String(next.y)}`);
  await numbersShown(page);
}

/** 結果の「次へ」から、次のレースの札まで。昇級しても、同じ知らせの画面をはさまない（D449。区切りの「ひとやすみ」は、出たら進む）。 */
export async function toCards(page: Page): Promise<void> {
  await page.click('[data-next]');
  await page.waitForSelector('[data-plans], [data-go]:visible, [data-ad-skip]', { timeout: 20_000 });
  assert.equal(await page.isVisible('[data-go]'), false, '結果のあとに、勝ち上がりの画面がはさまる');
  if (await page.isVisible('[data-ad-skip]')) await page.click('[data-ad-skip]');
  await page.waitForSelector('[data-plans]');
}

/** 札を選んでから作戦の画面までの、いちばん長い時間（ミリ秒。ふつうの日は約2秒・うれしい知らせのある日は約3.5秒。前は7秒ほど。D449）。 */
const BOARD_WAIT_MS = 5500;
/** 札を押して、作戦の画面が出るまで。待たせすぎない。 */
async function chooseFast(page: Page, selector: string): Promise<void> {
  await page.click(selector);
  const from = Date.now();
  await page.waitForSelector('[data-race-go]', { timeout: 30_000 });
  const waited = Date.now() - from;
  assert.ok(waited < BOARD_WAIT_MS, `札を選んでから作戦の画面まで ${String(waited)} ミリ秒かかった`);
}

/** 作戦の画面が落ち着くまで待つ、いちばん長い時間（ミリ秒）。 */
const SETTLE_MS = 5000;
/** 並びの絵・作戦の板・出走表の場所（ブラウザの中で、同じ瞬間に読む。別々に読むと、落ち着く途中のかみ合わない値になる）。上から順に1画面に入っていれば ok。 */
function stacked(): { ok: boolean; at: number[] } {
  const [picture, sides, entries] = ['[data-stage][data-shot="lanes"] canvas', '[data-sides]', '[data-entries]'].map((x) =>
    document.querySelector(x)?.getBoundingClientRect(),
  );
  if (!picture || !sides || !entries) return { ok: false, at: [] };
  const screen = Math.min(entries.top, innerHeight);
  return {
    ok: scrollY === 0 && picture.top >= 0 && picture.bottom <= sides.top && sides.bottom <= screen,
    at: [picture.top, picture.bottom, sides.top, sides.bottom, screen],
  };
}

/** 作戦の画面: 並びの絵 → 出走表と作戦の板 → くわしい出走表 の順に、絵と、板の「走る」までが1画面に入る（D440・D443）。 */
export async function lanesAbove(page: Page): Promise<void> {
  await page.waitForFunction(`(${stacked.toString()})().ok`, undefined, { timeout: SETTLE_MS }).catch(async () => {
    const { at } = await page.evaluate(stacked);
    assert.fail(`並びの絵・作戦の板・出走表が、上から順に1画面に入っていない（絵の上・下、板の上・下、画面の下）: ${at.join(', ')}`);
  });
}

/** 列を押すと、自分の行がそこへ動くだけで、出走しない。「走る」の場所も変わらない（D443）。 */
export async function movesTo(page: Page): Promise<void> {
  assert.equal(await page.locator('[data-side="middle"] [data-me]').count(), 1, 'はじめに、自分が「まんなか」にいない');
  const top = (): Promise<number> => page.locator('[data-race-go]').evaluate((x) => (x as HTMLElement).offsetTop);
  const before = await top();
  for (const side of ['back', 'front', 'middle']) {
    await page.click(`[data-side="${side}"]`);
    assert.equal(await page.locator(`[data-side="${side}"][aria-pressed="true"] [data-me]`).count(), 1, `自分の行が、押した列（${side}）へ動かない`);
    assert.equal(await page.locator('[data-side-board] [data-me]').count(), 1, '自分の行が、2つの列にある');
    assert.equal(await top(), before, '列を押すと「走る」が動く');
  }
  assert.ok(await page.isVisible('[data-race-go]'), '列を押しただけで、出走した');
}

/** つながらないときの帯が出ても、「走る」にかぶらない（D400）。 */
export async function clearOfNetBar(page: Page): Promise<void> {
  await page.context().setOffline(true);
  const bar = (await page.locator('.net-bar.offline').boundingBox())!;
  const go = (await page.locator('[data-race-go]').boundingBox())!;
  assert.ok(go.y + go.height <= bar.y, `つながらないときの帯が、「走る」にかぶる: ${String(go.y + go.height)} > ${String(bar.y)}`);
  await page.context().setOffline(false);
  await page.waitForSelector('.net-bar.offline', { state: 'detached' });
}

/** 初めての人の1戦目（名前 → 出走！）と、2戦目（札を1枚 → どこを走るか → 走る）。 */
async function planFlow(width: number): Promise<void> {
  await toPlanDay();
  const browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto(`${BASE}/duck.html`);
  await page.waitForSelector('[data-egg]');
  await hatch(page);
  await page.click('[data-go]');
  // 1戦目: ボタン1つ。選ぶものは出さない
  await page.waitForSelector('[data-auto]');
  // デビュー戦（D405）: 相手のカモも、みんな初出走
  assert.match((await page.textContent('.res-head')) ?? '', /1戦目　デビュー戦/);
  assert.equal(await page.locator('[data-plan], [data-nest-strip], [data-manual]').count(), 0, '1戦目に、札か次の卵が出ている');
  await shot(page, 'plan-first');
  await page.click('[data-auto]');
  // 出走の前に、出走表で相手の戦績が見える
  await page.waitForFunction((rivals) => document.querySelectorAll('.entries tr:not(.me) [data-rec]').length === rivals, RIVALS, { timeout: 30_000 });
  const starts = await page.locator('.entries tr:not(.me) [data-rec]').allTextContents();
  assert.deepEqual(
    starts,
    Array.from({ length: RIVALS }, () => '初出走'),
    'デビュー戦に、走ったことのあるカモがいる',
  );
  await shot(page, 'plan-debut-field');
  await toResult(page);
  // 着順は絵の上に大きく。空は、勝ち負けで変わる（D440）
  assert.match((await page.textContent('[data-stage][data-shot="end"] .badge')) ?? '', /^\d+着$/, '結果の絵に、着順がない');
  // はじめは、わけの1行だけ。「くわしく見る」を開くと、4つの行（D400・D428）
  assert.ok(await page.isVisible('[data-reason] [data-why-sum]'), '結果の画面に「着順のわけ」がない');
  assert.equal(await page.locator('[data-why]:visible').count(), 0, '開く前から、わけの行が出ている');
  await shot(page, 'plan-result-first');
  await page.click('[data-more] > summary');
  assert.equal(await page.locator('[data-why]:visible').count(), WHY_ROWS, '「くわしく見る」に「着順のわけ」の行がない');
  await toCards(page);
  // 2戦目: 3枚の札に、勝ったら何がもらえるか・どの区間が伸びるかが、選ぶ前に見える
  assert.equal(await page.locator('[data-plan]').count(), CARDS);
  assert.equal(await page.locator('[data-t]:visible, [data-f]:visible, [data-o]:visible').count(), 0, 'レース・調教・エサの札が出ている');
  for (const text of await page.locator('[data-plan] [data-gain]').allTextContents()) assert.match(text, /勝つと/, `ごほうびの行がない: ${text}`);
  assert.ok(
    Number(await page.locator('[data-plan="drill"] [data-grow]').first().getAttribute('data-grow')) >
      Number(await page.getAttribute('[data-plan="win"] [data-grow]', 'data-grow')),
  );
  // 「勝ちやすさ」の目盛りが、どの札にも1本。「勝ちにいく」より多い札はない（D451。力のあるカモでは、同じ数になることもある。D456）
  const bars: number[] = [];
  for (const plan of ['win', 'drill', 'up']) bars.push(Number(await page.getAttribute(`[data-plan="${plan}"] [data-win-bars]`, 'data-win-bars')));
  assert.ok(bars[0]! >= Math.max(bars[1]!, bars[2]!), `勝ちやすさの目盛り: ${bars.join('・')}`);
  // 2戦目は、突発の出来事（コツの日か併せ鴨。D388）が必ず起きる
  const chances = await page.locator('[data-plan="drill"] [data-chance]').count();
  assert.equal(chances, 1, `「チャンス」の札は1つ（コツの区間か、先輩と練習の日の札の頭）のはず: ${String(chances)}`);
  // はじめての1羽の2戦目は軽くする（D417）: 今日の G1・仕上げ・次の卵・読みメモ・コースの状態の札は、まだ出さない
  assert.equal(await page.locator('[data-goal], [data-nest-strip], [data-memo], .plan-card .going').count(), 0, '2戦目の出走前に、あとから出すものが出ている');
  // きたえる区間のボタン（D415）
  assert.equal(await page.locator('[data-plan="drill"] [data-aim]').count(), SECTION_BUTTONS);
  for (const button of await page.locator('[data-aim]').all()) assert.ok((await button.boundingBox())!.height >= TOUCH_MIN, '区間のボタンが小さい');
  await noOverflow(page, `3枚の札（${String(width)}px）`);
  // 自分のカモの絵と、3枚の札の頭が、送らなくても見える（D440）
  const last = (await page.locator('[data-plan="up"] .pc-head').boundingBox())!;
  assert.ok(last.y + last.height <= 740, `3枚目の札が、画面の外にある: ${String(last.y)}`);
  assert.ok(await page.isVisible('[data-stage][data-shot="home"] [data-bubble]'), '出走前に、カモの絵がない');
  await shot(page, 'plan-cards');
  // きたえるの札そのものは、押しても決まらない。チャンスの付いた区間を押す
  await page.click('[data-plan="drill"] .pc-head');
  assert.equal(await page.locator('[data-plan]:visible').count(), CARDS);
  const kotsu = page.locator('[data-aim]:has([data-chance])');
  const chance = (await kotsu.count()) > 0 ? kotsu.first() : page.locator('[data-aim]').first();
  await chance.click();
  await page.waitForFunction(() => {
    const box = document.querySelector('[data-stage][data-shot="train"] canvas')?.getBoundingClientRect();
    return box !== undefined && box.top >= 0 && box.bottom <= window.innerHeight;
  });
  await page.waitForSelector('[data-feel-train] .feel-mark', { timeout: 10_000 });
  assert.match((await page.textContent('[data-feel-train]')) ?? '', /ぐんと伸びた/);
  assert.equal(await page.locator('[data-feel-train] [data-polish-news]').count(), 0, 'まだ見せていない G1 の仕上げの知らせが出ている');
  // 作戦: 3つの列（大逃げは、条件がそろったときだけ足す）。「走る」を押すまで走らない（D443）
  await page.waitForSelector('[data-sides]', { timeout: 30_000 });
  for (const side of ['front', 'middle', 'back']) assert.equal(await page.locator(`[data-side="${side}"]`).count(), 1);
  await noOverflow(page, `作戦の3つのボタン（${String(width)}px）`);
  await lanesAbove(page);
  await shot(page, 'plan-sides');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/plan-sides-view-${String(width)}.png` });
  await clearOfNetBar(page);
  await movesTo(page);
  await runFrom(page, 'front');
  await raceFits(page, false);
  await toResult(page);
  assert.equal(await page.locator('[data-boost]').count(), 1, '結果に、チャンスで伸びたことが出ない');
  await noOverflow(page, `札で走った結果（${String(width)}px）`);
  await shot(page, 'plan-result');
  await laterRaces(page, width);
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 1戦目はボタン1つ、2戦目は 札 → どこを走るか → 走る で走れて、ごほうびが選ぶ前に見える（D397）`);
}

/** はじめての1羽の3戦目と4戦目（D417）: 3戦目で読みメモ、4戦目で今日の G1・仕上げ・次の卵が出そろう。 */
async function laterRaces(page: Page, width: number): Promise<void> {
  await toCards(page);
  assert.equal(await page.locator('[data-memo]').count(), 1, '3戦目の出走前に、読みメモがない');
  await shot(page, 'plan-cards3');
  await chooseFast(page, '[data-plan="win"]');
  await runFrom(page, 'middle');
  await toResult(page);
  await toCards(page);
  // たまに、3戦目で6着以下になって、次で引退になりうるカモがいる（その日は、仕上げの話をしない。D454）
  const risky = (await page.locator('[data-retire-risk]').count()) > 0;
  assert.equal(await page.locator('[data-goal] [data-polish]').count(), risky ? 0 : 1, '4戦目の出走前に、最初の G1 がない（引退がかかった日は、出さない）');
  // 100羽に1羽ほどは、3戦目までに重賞を勝って、もう星がある（次の星のとり方が変わる。D418）
  const plain = (await page.getAttribute('[data-nest-strip]', 'data-nest-strip')) === '0';
  assert.match((await page.textContent('[data-nest-strip]')) ?? '', plain ? /次の卵.*重賞を勝つ/s : /次の卵.*次の星/s, '次の卵の帯がない');
  await noOverflow(page, `4戦目の札（${String(width)}px）`);
  await shot(page, 'plan-cards4');
}

/** 「勝ちにいく」だけで走って、重賞を勝って引退するカモ（すぐ引退しないカモも、読み当てまで進めるように引退まで走る）。 */
async function winnerOf(week: string, from: number): Promise<{ pid: string; turns: TurnChoice[]; career: Career }> {
  for (let k = 0; k < SEARCH_MAX; k++) {
    const pid = (from + k).toString(16).padStart(32, '0');
    const key = await kamoKey('e2e', pid);
    let career: Career = { ...newCareer(week, key), name: 'タマゴ丸' };
    const turns: TurnChoice[] = [];
    while (career.stage !== 'retired') {
      const turn = planPick(career, key);
      turns.push(turn);
      career = playTurn(career, key, turn).career;
    }
    if (starsOf(career.races) > 0) return { pid, turns, career };
  }
  throw new Error('重賞を勝つカモが見つからない');
}

/** 重賞を勝って引退したカモの卵が、すぐ巣に入り、次の卵として選んで割れる。 */
async function nestFlow(width: number): Promise<void> {
  await toPlanDay();
  const week = jstDay(await addClock(0));
  const { pid, turns, career } = await winnerOf(week, 0x3_96_00_00 + width * 10_000);
  const egg = nestEggOf(0, career);
  const name = { run: '陸の卵', swim: '水の卵', fly: '空の卵' }[egg.section];
  const post = (path: string, body: unknown): Promise<Response> =>
    fetch(`${BASE}${path}`, { method: 'POST', headers: { cookie: `kc_pid=${pid}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  for (const turn of turns) {
    await post('/api/kamo/season/slot', { kind: 'free' });
    const sent = await post('/api/kamo/season/turn', { week, name: 'タマゴ丸', turn });
    assert.equal(sent.status, 200, `札の手順を、サーバーが受け付けない: ${await sent.text()} ${JSON.stringify(turn)}`);
  }
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height: 740 }, locale: 'ja-JP' });
  await context.addCookies([{ name: 'kc_pid', value: pid, url: BASE }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto(`${BASE}/duck.html`);
  await page.click('[data-quiz]', { timeout: 20_000 });
  await sayGoodbye(page, width);
  await answerQuiz(page, width);
  // 引退カードの下: もらえる卵の絵・星・強さ
  await page.waitForSelector('[data-nest-gain]', { timeout: 30_000 });
  assert.equal(await page.getAttribute('[data-nest-gain]', 'data-nest-gain'), egg.section);
  assert.match(
    (await page.textContent('[data-nest-gain]')) ?? '',
    new RegExp(`${name}が巣に入りました.*すぐ使えます.*いちばん得意.*星${String(egg.stars)}つぶん`, 's'),
  );
  assert.equal(await page.locator('[data-goal-day="tomorrow"]').count(), 1, '引退のあとに、明日の G1 がない');
  await noOverflow(page, `もらえる卵（${String(width)}px）`);
  await shot(page, 'nest-gain');
  // その日のうちに、次の卵として割れる（D408）
  await page.click('[data-next-egg]');
  await page.waitForSelector('[data-nest]', { timeout: 30_000 });
  assert.equal(await page.locator('[data-goal-day="today"]').count(), 1, '次の卵を選ぶ画面に、今日の G1 がない');
  assert.ok(
    await page.evaluate(() => {
      const bar = document.querySelector('.today-bar');
      const nest = document.querySelector('[data-nest]');
      return !bar || (nest !== null && (bar.compareDocumentPosition(nest) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    }),
    '今日のお知らせが、卵を選ぶ欄より下にある',
  );
  // はじめは、星のいちばん多い巣の卵。ふつうの卵にも変えられる
  const picked = page.locator('[data-nest-egg][aria-pressed="true"]');
  assert.match((await picked.textContent()) ?? '', new RegExp(`${name}.*タマゴ丸が残した卵`, 's'));
  assert.match((await page.textContent('[data-egg-child]')) ?? '', new RegExp(`${name}：.がいちばん得意`));
  await noOverflow(page, `割る卵を選ぶ（${String(width)}px）`);
  await shot(page, 'nest-pick');
  // 残せなかったら、理由を出して、前に残した卵に戻る
  await page.route('**/api/kamo/season/nest', (route) => route.fulfill({ status: 400, json: { error: 'ためしの失敗' } }));
  await page.locator('[data-nest-egg]').last().click();
  await page.waitForFunction(() => document.querySelector('[data-nest-err]')?.textContent !== '');
  assert.match((await page.textContent('[data-egg-child]')) ?? '', new RegExp(name), '残せなかったのに、選んだ卵のまま');
  await page.unroute('**/api/kamo/season/nest');
  await page.locator('[data-nest-egg]').last().click();
  assert.match((await page.textContent('[data-egg-child]')) ?? '', /ふつうの卵/);
  await page.locator('[data-nest-egg]').first().click();
  await hatch(page);
  await page.waitForSelector('[data-name]');
  assert.equal(await page.inputValue('[data-name]'), 'タマゴ丸二世', '名前の案が、残したカモの名前を受け継がない');
  await page.click('[data-go]');
  await page.click('[data-auto]', { timeout: 20_000 });
  await toResult(page);
  await page.reload();
  await page.waitForSelector('.season-box', { timeout: 20_000 });
  assert.match((await page.textContent('.season-box')) ?? '', new RegExp(`${name}.*タマゴ丸が残した卵`, 's'), '画面とサーバーで、割った卵がちがう');
  await shot(page, 'nest-home');
  assert.deepEqual(errors, [], `画面のエラー: ${errors.join(' / ')}`);
  await browser.close();
  say(`${String(width)}px: 重賞を勝って引退すると${name}が残り、その日の次の卵として選んで割れる（D396・D408）`);
}

/** 札と巣の卵（D396・D397）と、今日の強敵（D399）と、読み当ての途中（D461）の通し。 */
export async function plan19Flows(): Promise<void> {
  for (const width of [390, 320]) await planFlow(width);
  for (const width of [390, 320]) await nestFlow(width);
  for (const width of [390, 320]) await favoriteFlow(width);
  for (const width of [390, 320]) await yesterdayFlow(width);
  await leaveQuizFlow(320);
  await slowLineFlow(390);
  await midnightFlow(390);
  await retireHeadFlow(320);
  await inviteBackFlow(390);
}
