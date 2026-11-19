/**
 * KAMO CUP のサーバー（手順を再現して結果を決める。D068）のテスト。
 */
import { describe, expect, it, vi } from 'vitest';

// サーバーがゴースト500羽と比べる（約3秒）ので、ほかのテストと並んで重いときも間に合うように
vi.setConfig({ testTimeout: 30_000 });
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { careerScore, closeSeason, newCareer, raceOptions, type Career, type Rival } from '../src/core/duckrace.ts';
import { applyStartItems } from '../src/core/duckshop.ts';
import { HANDICAP_BACK, HCAP_LABEL, handicapStep } from '../src/core/duckversus.ts';
import { credit } from '../src/server/kamowallet.ts';
import { careerHead, playTurn, quizHits, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';
import { weekStart } from '../src/core/duckevent.ts';

const START = '2026-11-13T10:00:00+09:00';

/** テスト用のサーバー（時計を動かせる。送りすぎの制限はゆるめる）。 */
function setup() {
  const { ctx, clock } = makeCtx(START);
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: async (raw) => new Uint8Array(deflateSync(raw)),
    duckHtml: async () => '<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>',
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
    // 今日の卵（D147）は1日のうちに続けて走るので、同じ1分に送る数が多い
    rateLimitPerMin: 10_000,
  });
  return { app, ctx, clock };
}

/** 1つのブラウザのふり。cookie を引き継いで、GET か POST を送る。 */
function browser(app: ReturnType<typeof setup>['app'], ip = '203.0.113.5') {
  let cookie = '';
  return async (path: string, body?: unknown, raw?: string) => {
    const res = await app.request(path, {
      method: body === undefined && raw === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return res;
  };
}

/** 画面と同じように、鍵を使って引退まで遊ぶ。 */
function playLocally(key: string, date: string, name = 'ガー子'): { c: Career; turns: TurnChoice[] } {
  let c: Career = { ...newCareer(date, key), name };
  const turns: TurnChoice[] = [];
  for (let k = 0; c.stage !== 'retired'; k++) {
    const t: TurnChoice = {
      option: raceOptions(c, key).length - 1,
      training: (['run', 'swim', 'fly', 'rest'] as const)[k % 4]!,
      food: 'pan',
      ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}),
    };
    turns.push(t);
    c = playTurn(c, key, t).career;
  }
  return { c, turns };
}

const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;

/** その週（月曜の日付）の日曜の日付。 */
const sundayOf = (week: string) => new Date(Date.parse(`${week}T00:00:00Z`) + 6 * 86400e3).toISOString().slice(0, 10);

/** その手順の次の1戦（画面と同じ選び方。いちばん下のレース・調教は順番・エサはパン・作戦は差し）。 */
function defaultChoice(c: Career, key: string, k: number): { turn: TurnChoice; rivals?: Rival[] } {
  return {
    turn: {
      option: raceOptions(c, key).length - 1,
      training: (['run', 'swim', 'fly', 'rest'] as const)[k % 4]!,
      food: 'pan',
      ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}),
    },
  };
}

/** サーバーに残ったシーズンから、画面と同じようにカモを作りなおす（自動マッチングの相手と、21時の G1 の組もふくむ）。 */
function replaySeason(
  key: string,
  week: string,
  name: string,
  v: { turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace> },
): Career {
  let c: Career = { ...newCareer(week, key), name };
  for (const t of v.turns) c = playTurn(c, key, t, false, t.match ? (v.matches[String(t.match)] ?? []) : [], t.cup ? v.cups[String(t.cup)] : undefined).career;
  return c;
}

/** その週の初めから k 日目の日付。 */
const dayOf = (week: string, k: number) => new Date(Date.parse(`${week}T00:00:00Z`) + k * 86400e3).toISOString().slice(0, 10);

/**
 * 今日の卵（D147）を、画面と同じように続けて走る。G1 に上がって夜を待つことになったら、21時5分にして、夜の KAMO CUP をサーバーが走らせる。
 * 今夜の出走表が決まったあとに G1 に上がったら、その場で CPU の G1 を走る（画面と同じ）。時計は元に戻す。最後に、引退の記録を送る run() を返す。
 * play を渡すと、その手順をそのまま送る（はねられたらそこまで）。そのときは、出走表が決まったあと（20時40分）に走るので、G1 はその場の CPU の G1。
 */
async function season(
  s: ReturnType<typeof setup>,
  b: ReturnType<typeof browser>,
  opt: {
    name?: string;
    choose?: (c: Career, key: string, k: number) => { turn: TurnChoice; rivals?: Rival[] };
    play?: (key: string, week: string) => { c: Career; turns: TurnChoice[] };
    map?: (t: TurnChoice, k: number) => TurnChoice;
  } = {},
) {
  const me = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
  const week = me.today;
  const name = opt.name ?? 'ガー子';
  const saved = s.clock.t;
  let c: Career = { ...newCareer(week, me.key), name };
  let turns: TurnChoice[] = [];
  const fixed = opt.play ? opt.play(me.key, week) : null;
  if (fixed) {
    s.clock.set(`${week}T20:40:00+09:00`);
    await b('/api/kamo/season');
    for (const [k, t0] of fixed.turns.entries()) {
      const t = opt.map ? opt.map(t0, k) : t0;
      await b('/api/kamo/season/slot', { kind: 'free' });
      if ((await b('/api/kamo/season/turn', { week, name, turn: t })).status !== 200) break;
      turns.push(t);
    }
  } else {
    s.clock.set(`${week}T10:00:00+09:00`);
    for (let guard = 0; guard < 14 && c.stage !== 'retired'; guard++) {
      if (c.stage === 'kessho') {
        const v0 = (await (await b('/api/kamo/season')).json()) as { g1Wait: boolean };
        if (v0.g1Wait) {
          // 21時の KAMO CUP（ひとりの夜は、足りない分を埋めた G1）。発走のあとに開くと、サーバーが走らせて残す
          s.clock.set(`${week}T21:05:00+09:00`);
          const v = (await (await b('/api/kamo/season')).json()) as { turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace> };
          turns = v.turns;
          c = replaySeason(me.key, week, name, v);
          continue;
        }
      }
      const pick = (opt.choose ?? defaultChoice)(c, me.key, turns.length);
      const t = opt.map ? opt.map(pick.turn, turns.length) : pick.turn;
      await b('/api/kamo/season/slot', { kind: 'free' });
      if ((await b('/api/kamo/season/turn', { week, name, turn: t })).status !== 200) break;
      turns.push(t);
      c = playTurn(c, me.key, t, false, pick.rivals ?? []).career;
    }
  }
  s.clock.t = saved;
  if (fixed) c = fixed.c;
  // 終わらなかったカモは、次の日に「走った分で終える」形で送る（日が終わったカモと同じ。D147）
  const stuck = !fixed && c.stage !== 'retired';
  if (stuck) c = closeSeason(c);
  const run = async (extra: Record<string, unknown> = {}) => {
    const now = s.clock.t;
    if (stuck) s.clock.set(`${dayOf(week, 1)}T10:00:00+09:00`);
    const res = await b('/api/kamo/run', { date: week, eggNo: 0, name, turns, quiz: QUIZ, ...extra });
    s.clock.t = now;
    return res;
  };
  return { ...me, week, c, turns, run };
}

describe('KAMO CUP のサーバー', () => {
  it('鍵と今日の日付をくれる。同じ人には同じ鍵', async () => {
    const s = setup();
    const b = browser(s.app);
    const a = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    expect(a.today).toBe('2026-11-13');
    expect(a.key).toMatch(/^[0-9a-f]{16}$/);
    const again = (await (await b('/api/kamo/me')).json()) as { key: string };
    expect(again.key).toBe(a.key);
    const other = (await (await browser(s.app)('/api/kamo/me')).json()) as { key: string };
    expect(other.key).not.toBe(a.key);
  });

  it('送った手順をサーバーが再現し、画面と同じ結果を保存する', async () => {
    const s = setup();
    const b = browser(s.app);
    const { c, run } = await season(s, b);
    const res = await run();
    expect(res.status).toBe(200);
    const row = (await res.json()) as { id: number; head: string; score: number; read_hits: number; player_id?: string };
    expect(row.head).toBe(careerHead(c));
    expect(row.score).toBeCloseTo(careerScore(c));
    expect(row.read_hits).toBe(quizHits(c, QUIZ));
    expect(row.player_id).toBeUndefined();
    // 二重に送っても、同じ記録が返る
    const again = (await (await run()).json()) as { id: number };
    expect(again.id).toBe(row.id);
    const pub = (await (await b(`/api/kamo/run/${row.id}`)).json()) as { name: string; player_id?: string };
    expect(pub.name).toBe('ガー子');
    expect(pub.player_id).toBeUndefined();
  });

  it('すべてのレースをヒントなしで選んだときだけ「自力読み」が残る（結果は同じ）', async () => {
    const s = setup();
    const b = browser(s.app);
    const { c, run } = await season(s, b, { map: (t) => ({ ...t, nohint: true }) });
    const row = (await (await run()).json()) as { nohint: number; score: number };
    expect(row.nohint).toBe(1);
    expect(row.score).toBeCloseTo(careerScore(c));
    // 1つでもヒントありのレースがあれば付かない（別の人で確かめる）
    const b2 = browser(s.app);
    const p2 = await season(s, b2, { map: (t, k) => (k === 0 ? t : { ...t, nohint: true }) });
    const row2 = (await (await p2.run()).json()) as { nohint: number };
    expect(row2.nohint).toBe(0);
  });

  it('ほかの人の鍵で遊んだ手順は、その人の結果にならない（鍵はサーバーが決める）', async () => {
    const s = setup();
    const b = browser(s.app);
    const { key, week, turns, run } = await season(s, b, { play: (_k, w) => playLocally('someone-elses-key', w) });
    const res = await run();
    // サーバーは、送った人の鍵（サーバーが決めた鍵）で再現する。途中で終わる・続くなどで合わなければエラー
    let mine: Career | null = { ...newCareer(week, key), name: 'ガー子' };
    try {
      for (const t of turns) {
        if (mine.stage === 'retired') throw new Error('多すぎる');
        // G1 に上がったら、その先は21時の KAMO CUP（画面から送った手順は受け付けない。D125）
        if (mine.stage === 'kessho') throw new Error('G1');
        mine = playTurn(mine, key, t).career;
      }
      if (mine.stage !== 'retired') throw new Error('引退していない');
    } catch {
      mine = null;
    }
    if (mine) {
      expect(res.status).toBe(200);
      expect(((await res.json()) as { score: number }).score).toBeCloseTo(careerScore(mine), 6);
    } else expect(res.status).toBe(400);
  });

  it('おかしな中身ははねる（古い日付・引退していない・名前の NG・大きすぎる）', async () => {
    const s = setup();
    const b = browser(s.app);
    const { turns, run } = await season(s, b);
    expect((await run({ date: '2026-10-26' })).status).toBe(400);
    expect((await run({ turns: turns.slice(0, 1) })).status).toBe(400);
    expect((await run({ name: 'abc1' })).status).toBe(400);
    expect((await run({ quiz: null })).status).toBe(400);
    expect((await b('/api/kamo/run', undefined, '{"x":"' + 'a'.repeat(20_000) + '"}')).status).toBe(413);
    expect((await b('/api/kamo/run', undefined, 'not json')).status).toBe(400);
  });
});

describe('同じ卵の全員の中の順位（R3）', () => {
  /** ほかの人の記録を、点だけ決めて入れる。 */
  async function others(ctx: ReturnType<typeof setup>['ctx'], date: string, scores: number[], net?: string) {
    for (const [i, sc] of scores.entries()) {
      await ctx.db.run(
        `INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at)
         VALUES (?, ?, ?, 0, 'カモ', 1, ?, '決勝 1着', 'kanso', '[]', 0, 0, 0, '[]', '2026-11-13T00:00:00Z')`,
        `p${i}`,
        net ?? `n${i}`,
        date,
        sc,
      );
    }
  }

  it('30人に届かないうちは topPercent を出さない（画面がゴーストで補う）', async () => {
    const s = setup();
    const b = browser(s.app);
    await others(s.ctx, '2026-11-13', [1, 2, 3]);
    const { run } = await season(s, b);
    const row = (await (await run()).json()) as { rank: { total: number; topPercent: number | null } };
    expect(row.rank.total).toBe(4);
    expect(row.rank.topPercent).toBeNull();
  });

  it('30人以上なら、本物の人数の中の上位%を返す', async () => {
    const s = setup();
    const b = browser(s.app);
    const { c, week, run } = await season(s, b);
    const mine = careerScore(c);
    // 自分より上が10人、下が29人
    await others(s.ctx, week, [...Array<number>(10).fill(mine + 50), ...Array<number>(29).fill(mine - 50)]);
    const row = (await (await run()).json()) as { id: number; rank: { total: number; better: number; topPercent: number } };
    expect(row.rank).toEqual({ total: 40, better: 10, topPercent: 28 });
    // あとから読んでも、そのときの順位が出る
    const pub = (await (await b(`/api/kamo/run/${row.id}`)).json()) as { rank: { total: number } };
    expect(pub.rank.total).toBe(40);
  });

  it('同じ回線のまとまりからは3人までしか数えない（低い点を足して順位を上げるずるを防ぐ）', async () => {
    const s = setup();
    const b = browser(s.app);
    const { c, week, run } = await season(s, b);
    // 同じ回線から、自分より低い点を50人分
    await others(s.ctx, week, Array<number>(50).fill(careerScore(c) - 50), 'same-net');
    const row = (await (await run()).json()) as { rank: { total: number }; network_key?: string; turns?: string };
    expect(row.rank.total).toBe(4);
    // 中の印（回線の符号・手順）は外に出さない
    expect(row.network_key).toBeUndefined();
    expect(row.turns).toBeUndefined();
  });

  it('おかわりの卵は順位に入らない', async () => {
    const s = setup();
    const b = browser(s.app);
    const { key, today } = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    let c: Career = { ...newCareer(today, key, 1), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      const t: TurnChoice = { option: 0, training: 'rest', food: 'aona', ...(c.stage !== 'maiden' ? { tactic: 'jizai' as const } : {}) };
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    const row = (await (await b('/api/kamo/run', { date: today, eggNo: 1, name: 'ガー子', turns, quiz: QUIZ })).json()) as { rank: unknown };
    expect(row.rank).toBeNull();
    // おかわりの卵は1日1個まで（D145）: 2個目は受け付けない
    expect((await b('/api/kamo/run', { date: today, eggNo: 2, name: 'ガー子', turns, quiz: QUIZ })).status).toBe(400);
  });
});

describe('シェアの着地ページと OGP 画像（R4）', () => {
  it('引退したときの順位を残し、/k/番号 に OGP、/og/k/番号.png に絵を出す', async () => {
    const s = setup();
    const b = browser(s.app);
    const { run } = await season(s, b, { name: 'ポチャ丸' });
    const row = (await (await run()).json()) as { id: number; top_percent: number; trials: number; rank_kind: string };
    // 人が少ないので、ゴースト500羽と比べた順位が残る（D129）
    expect(row.rank_kind).toBe('ghost');
    expect(row.trials).toBe(500);
    expect(row.top_percent).toBeGreaterThanOrEqual(1);
    const page = await b(`/k/${row.id}`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain(`https://kamo.example/og/k/${row.id}.png`);
    expect(html).toContain('<title>ポチャ丸：');
    expect(html).toContain(`上位${row.top_percent}%`);
    const png = await b(`/og/k/${row.id}.png`);
    expect(png.status).toBe(200);
    expect(png.headers.get('content-type')).toBe('image/png');
    const bytes = new Uint8Array(await png.arrayBuffer());
    expect([...bytes.slice(1, 4)].map((x) => String.fromCharCode(x)).join('')).toBe('PNG');
  }, 60000);

  it('どこでやめているかを、1人1日1回の人数で数え、管理用に割合つきで返す（決まった名前だけ）', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    for (const br of [a, b]) {
      await br('/api/kamo/me');
      expect((await br('/api/kamo/ev', { name: 'hatch' })).status).toBe(200);
    }
    // 同じ人の2回目は数えない。2人のうち1人だけが2戦目へ
    await a('/api/kamo/ev', { name: 'hatch' });
    await a('/api/kamo/ev', { name: 'race1' });
    await b('/api/kamo/ev', { name: 'race1' });
    await a('/api/kamo/ev', { name: 'race2' });
    // 決まっていない名前ははねる
    expect((await a('/api/kamo/ev', { name: 'secret' })).status).toBe(400);
    // 管理のトークンがないと見られない
    expect((await a('/api/admin/kamo/counts')).status).toBe(401);
    const res = await s.app.request('/api/admin/kamo/counts?days=2', { headers: { authorization: 'Bearer x' } });
    expect(res.status).toBe(200);
    const rep = (await res.json()) as { date: string; counts: Record<string, number>; rates: Record<string, number | null> }[];
    expect(rep).toHaveLength(2);
    expect(rep[0]!.counts.hatch).toBe(2);
    expect(rep[0]!.counts.race1).toBe(2);
    expect(rep[0]!.counts.race2).toBe(1);
    expect(rep[0]!.rates['1戦目→2戦目']).toBe(50);
    expect(rep[1]!.counts.hatch).toBe(0);
  });

  it('英語で遊んだ人のシェアは、着地ページの説明もカードの絵も英語。英字の名前でも描ける', async () => {
    const s = setup();
    const b = browser(s.app);
    const { run } = await season(s, b, { name: 'Gary' });
    const row = (await (await run({ lang: 'en' })).json()) as { id: number; lang: string; top_percent: number };
    expect(row.lang).toBe('en');
    const html = await (await b(`/k/${row.id}`)).text();
    expect(html).toContain('<title>Gary: ');
    expect(html).toContain(`Top ${row.top_percent}%`);
    expect((await b(`/og/k/${row.id}.png`)).status).toBe(200);
    // 言語を送らなければ日本語
    const b2 = browser(s.app, '198.51.100.7');
    const p2 = await season(s, b2);
    const row2 = (await (await p2.run({ lang: 'xx' })).json()) as { lang: string };
    expect(row2.lang).toBe('ja');
  }, 60000);

  it('ない番号でも着地ページは開き（遊ぶ入口として）、絵は 404', async () => {
    const s = setup();
    const b = browser(s.app);
    const page = await b('/k/999');
    expect(page.status).toBe(200);
    // 絵はサイトのカード（D173。1200×630 の大きな絵）
    const html = await page.text();
    expect(html).toContain('kamo-cup-og.png');
    expect(html).toContain('summary_large_image');
    expect((await b('/og/k/999.png')).status).toBe(404);
  });
});

describe('今日の決勝（R5）', () => {
  interface Final {
    closed: boolean;
    counts: number[];
    odds: number[];
    mine: number | null;
    seed: number | null;
    winnerLane: number | null;
    closeAt: string;
  }

  it('締切（21時）までは種を隠し、予想は1人1つ（出し直すと置きかわる）', async () => {
    const s = setup();
    // 予想は、今夜の出走表が決まる20時30分から（D147）
    s.clock.set('2026-11-13T20:35:00+09:00');
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    const f0 = (await (await a('/api/kamo/final')).json()) as Final;
    expect(f0.closed).toBe(false);
    expect(f0.seed).toBeNull();
    expect(f0.winnerLane).toBeNull();
    expect(f0.closeAt).toBe('2026-11-13T12:00:00.000Z');
    let f = (await (await a('/api/kamo/final/bet', { date: '2026-11-13', lane: 2 })).json()) as Final;
    expect(f.mine).toBe(2);
    f = (await (await a('/api/kamo/final/bet', { date: '2026-11-13', lane: 5 })).json()) as Final;
    expect(f.mine).toBe(5);
    f = (await (await b('/api/kamo/final/bet', { date: '2026-11-13', lane: 5 })).json()) as Final;
    expect(f.counts).toEqual([0, 0, 0, 0, 2, 0]);
    // 同じ回線から何人予想しても、数えるのは3人まで
    for (let i = 0; i < 6; i++)
      await s.ctx.db.run(
        "INSERT INTO kamo_bet (player_id, date, lane, network_key, created_at) VALUES (?, '2026-11-13', 1, 'one-net', '2026-11-13T01:00:00Z')",
        `x${i}`,
      );
    f = (await (await b('/api/kamo/final')).json()) as Final;
    expect(f.counts[0]).toBe(3);
    // 予想の多い枠ほど倍率が低い（1番3人・5番2人）
    expect(f.odds[0]).toBeLessThan(f.odds[4]!);
  });

  it('締切のあとは予想できず、種と1着が公開される（だれが見ても同じ）', async () => {
    const s = setup();
    s.clock.set('2026-11-13T20:35:00+09:00');
    const a = browser(s.app);
    await a('/api/kamo/final/bet', { date: '2026-11-13', lane: 3 });
    s.clock.set('2026-11-13T21:00:00+09:00');
    expect((await a('/api/kamo/final/bet', { date: '2026-11-13', lane: 1 })).status).toBe(400);
    const f = (await (await a('/api/kamo/final')).json()) as Final;
    expect(f.closed).toBe(true);
    expect(typeof f.seed).toBe('number');
    expect(f.winnerLane).toBeGreaterThanOrEqual(1);
    expect(f.mine).toBe(3);
    const g = (await (await browser(s.app, '192.0.2.9')('/api/kamo/final')).json()) as Final;
    expect(g.seed).toBe(f.seed);
    expect(g.mine).toBeNull();
  });

  it('おかしな予想ははねる（ほかの日・枠の番号）', async () => {
    const s = setup();
    s.clock.set('2026-11-13T20:35:00+09:00');
    const a = browser(s.app);
    expect((await a('/api/kamo/final/bet', { date: '2026-11-12', lane: 1 })).status).toBe(400);
    expect((await a('/api/kamo/final/bet', { date: '2026-11-13', lane: 7 })).status).toBe(400);
    expect((await a('/api/kamo/final/bet', { date: '2026-11-13', lane: 'x' })).status).toBe(400);
  });
});

describe('図鑑・連続日数・引き継ぎ（R6）', () => {
  interface Album {
    days: string[];
    raised: { name: string; strip: string }[];
    seen: number[];
  }

  it('引退すると、遊んだ日・育てたカモ・一緒に走ったカモがサーバーに残る', async () => {
    const s = setup();
    const b = browser(s.app);
    const { c, week, turns, run } = await season(s, b);
    await run();
    const al = (await (await b('/api/kamo/album')).json()) as Album;
    // 今日の卵（D147）は1日で走るので、遊んだ日は今日だけ
    turns;
    expect(al.days).toEqual([week]);
    expect(al.raised).toHaveLength(1);
    expect(al.raised[0]!.strip).toBe(c.races.map((r) => r.place).join('-'));
    // 1レース6羽（重なりあり）。自分のカモも入る
    expect(al.seen.length).toBeGreaterThanOrEqual(6);
    expect(al.seen).toContain(c.look);
  });

  it('引き継ぎコードで、別の端末が同じ人になる（コードは1回だけ・24時間）', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const { key, run } = await season(s, a);
    await run();
    const { code } = (await (await a('/api/kamo/transfer', {})).json()) as { code: string };
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    const other = browser(s.app, '198.51.100.7');
    const r = (await (await other('/api/kamo/transfer/redeem', { code: code.toLowerCase() })).json()) as { key: string };
    expect(r.key).toBe(key);
    expect(((await (await other('/api/kamo/album')).json()) as Album).raised).toHaveLength(1);
    // 2回目は使えない
    expect((await browser(s.app)('/api/kamo/transfer/redeem', { code })).status).toBe(400);
    // 期限切れ
    const { code: c2 } = (await (await a('/api/kamo/transfer', {})).json()) as { code: string };
    s.clock.add(25 * 3600e3);
    expect((await browser(s.app)('/api/kamo/transfer/redeem', { code: c2 })).status).toBe(400);
  });
});

describe('本番の設定（R12）', () => {
  it('トップページで KAMO CUP を開き（OGP つき）、安全のためのヘッダーが付く', async () => {
    const s = setup();
    const res = await s.app.request('/');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('og:url" content="https://kamo.example/"');
    expect(html).toContain('<title>KAMO CUP カモカップ</title>');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBeTruthy();
  });

  it('知らない API は 404（古いお題の API はもうない）', async () => {
    const s = setup();
    expect((await s.app.request('/api/today')).status).toBe(404);
    expect((await s.app.request('/s/1/invite')).status).toBe(404);
  });

  it('回線のまとまり: IPv6 の省略形と、IPv4 を IPv6 で表した形も正しくまとめる', async () => {
    const { ipPrefix } = await import('../src/server/app.ts');
    expect(ipPrefix('203.0.113.77')).toBe('203.0.113');
    expect(ipPrefix('::ffff:203.0.113.77')).toBe('203.0.113');
    expect(ipPrefix('2001:db8::1')).toBe(ipPrefix('2001:db8:0:0:abcd::9'));
  });
});

describe('広告の差し込み口（R13）', () => {
  it('既定は広告なし。設定すると画面に「枠を見せる」と伝える', async () => {
    const s = setup();
    expect(((await (await browser(s.app)('/api/kamo/me')).json()) as { ad: string }).ad).toBe('off');
    const { ctx } = makeCtx(START);
    const app = createApp({
      ctx,
      adminToken: 'x',
      salt: 'salt',
      publicOrigin: 'https://kamo.example',
      kamoAd: 'placeholder',
      deflate: async (raw) => new Uint8Array(deflateSync(raw)),
      duckHtml: async () => '',
      getIp: () => '203.0.113.5',
    });
    expect(((await (await app.request('/api/kamo/me')).json()) as { ad: string }).ad).toBe('placeholder');
  });
});

describe('自動マッチング（D078）', () => {
  it('G1 のカモが足りなければ、重賞のカモ（代わりのカモ）で埋める。同じクラスのカモがいれば先に入る（D116）', async () => {
    const s = setup();
    const b = browser(s.app);
    const me = (await (await b('/api/kamo/me')).json()) as { today: string };
    const week = me.today;
    const ghost = (owner: string, stage: string, name: string) =>
      s.ctx.db.run(
        'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
        week,
        stage,
        owner,
        JSON.stringify({
          name,
          look: 1,
          ability: { run: 5, swim: 5, fly: 5, stamina: 5, quirk: 'majime', weather: 'hare' },
          cond: 0,
          tactic: 'jizai',
          owner: 'x',
        }),
        '2026-11-10T00:00:00Z',
      );
    await ghost('g1owner', 'kessho', 'ジーワン');
    for (let i = 0; i < 6; i++) await ghost(`gr${i}`, 'junkessho', `ジュウショウ${i}`);
    const m = (await (await b('/api/kamo/match', { date: week, eggNo: 0, raceNo: 5, stage: 'kessho' })).json()) as { rivals: { name: string }[] };
    // G1 は10羽（相手は9羽まで。D126）。候補が7羽しかいないので7羽
    expect(m.rivals).toHaveLength(7);
    expect(m.rivals[0]!.name).toBe('ジーワン');
    expect(m.rivals.slice(1).every((r) => r.name.startsWith('ジュウショウ'))).toBe(true);
  });

  type Rival = import('../src/core/duckrace.ts').Rival;
  interface Match {
    id: number;
    rivals: Rival[];
  }

  it('ほかの人が走ったカモと組まれ、一度決めた相手は変わらない。その相手で走った手順をサーバーが同じように再現する', async () => {
    const s = setup();
    // A さんが引退まで遊ぶ（A さんのカモが、ほかの人の相手として残る）
    const a = browser(s.app, '203.0.113.5');
    await (await season(s, a, { name: 'エー子' })).run();

    // B さん: 1レース目の相手を決めてもらう
    const b = browser(s.app, '198.51.100.7');
    const mb = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    const week = mb.today;
    const m1 = (await (await b('/api/kamo/match', { date: week, eggNo: 0, raceNo: 0, stage: 'maiden' })).json()) as Match;
    expect(m1.rivals.length).toBe(1);
    expect(m1.rivals[0]!.name).toBe('エー子');
    expect(m1.rivals[0]!.owner).toBeTruthy();
    // もう一度聞いても同じ相手（引き直せない）
    const again = (await (await b('/api/kamo/match', { date: week, eggNo: 0, raceNo: 0, stage: 'maiden' })).json()) as Match;
    expect(again).toEqual(m1);

    // B さんが、1レース目はその相手で、2レース目からは CPU だけで遊ぶ
    const { c, run } = await season(s, b, {
      name: 'ビー太',
      choose: (c, key, k) => {
        const t: TurnChoice = {
          option: 0,
          training: 'swim',
          food: 'pan',
          ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}),
          ...(k === 0 ? { match: m1.id } : {}),
        };
        if (k === 0) expect(playTurn(c, key, t, false, m1.rivals).prep.field.some((e) => e.name === 'エー子' && e.owner)).toBe(true);
        return { turn: t, rivals: k === 0 ? m1.rivals : [] };
      },
    });
    const row = (await (await run()).json()) as { score: number; head: string };
    expect(row.score).toBeCloseTo(careerScore(c));
    expect(row.head).toBe(careerHead(c));
  });

  it('ほかの人の相手の番号や、ちがうレースの番号では再現しない', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const ma = (await (await a('/api/kamo/me')).json()) as { key: string; today: string };
    const week = ma.today;
    const ms = (await (await a('/api/kamo/match', { date: week, eggNo: 0, raceNo: 1, stage: 'maiden' })).json()) as Match;
    // 1レース目に、2レース目の相手の番号をつける（1戦目から受け付けない）
    const { turns, run } = await season(s, a, { map: (t, k) => (k === 0 ? { ...t, match: ms.id } : t) });
    // 1戦目からはねられて、何も残らない
    expect(turns).toHaveLength(0);
    expect((await run()).status).toBe(400);
    // おかしな段・レースの番号
    expect((await a('/api/kamo/match', { date: week, eggNo: 0, raceNo: 0, stage: 'retired' })).status).toBe(400);
    expect((await a('/api/kamo/match', { date: week, eggNo: 0, raceNo: 99, stage: 'maiden' })).status).toBe(400);
  });
});

describe('先週の殿堂（D081・D106）', () => {
  it('前の日の今日の卵で、点の高い3羽を、持ち主の呼び名つきで返す（D147）', async () => {
    const s = setup();
    for (const [i, sc] of [10, 300, 250, 120, 300].entries()) {
      await s.ctx.db.run(
        `INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, top_percent)
         VALUES (?, 'n', '2026-11-12', 0, ?, 1, ?, '決勝 1着', 'kanso', '[]', 0, 0, 0, '[]', '2026-11-12T10:00:00Z', 5)`,
        `p${i}`,
        `カモ${i}`,
        sc,
      );
    }
    // おかわりは入らない
    await s.ctx.db
      .run(`INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at)
      VALUES ('px', 'n', '2026-11-12', 1, 'おかわり', 1, 999, '決勝 1着', 'kanso', '[]', 0, 0, 0, '[]', '2026-11-12T10:00:00Z')`);
    const h = (await (await browser(s.app)('/api/kamo/hall')).json()) as { date: string; entries: { name: string; owner: string }[] };
    expect(h.date).toBe('2026-11-12');
    expect(h.entries.map((e) => e.name)).toEqual(['カモ1', 'カモ4', 'カモ2']);
    expect(h.entries[0]!.owner).toBeTruthy();
  });
});

describe('留守のあいだの成績と宿敵（D082）', () => {
  type Rival = import('../src/core/duckrace.ts').Rival;
  interface Match {
    id: number;
    rivals: Rival[];
  }
  interface News {
    lastId: number;
    races: number;
    wins: number;
    recent: { ghostName: string; racer: string }[];
    nemesis: { nick: string; losses: number } | null;
  }

  it('ほかの人のレースで走った自分のカモの結果が、次に開いたときに届く。宿敵のカモは先に組まれる', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    await (await season(s, a, { name: 'エー子' })).run();
    expect(((await (await a('/api/kamo/news')).json()) as News).races).toBe(0);

    // B さんが、A さんのカモと1レース目を走って引退する
    const b = browser(s.app, '198.51.100.7');
    const mb = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    const m1 = (await (await b('/api/kamo/match', { date: mb.today, eggNo: 0, raceNo: 0, stage: 'maiden' })).json()) as Match;
    expect(m1.rivals[0]!.gid).toBeGreaterThan(0);
    await (
      await season(s, b, {
        name: 'ビー太',
        choose: (c, _key, k) => ({
          turn: {
            option: 0,
            training: 'run',
            food: 'pan',
            ...(c.stage !== 'maiden' ? { tactic: 'jizai' as const } : {}),
            ...(k === 0 ? { match: m1.id } : {}),
          },
          rivals: k === 0 ? m1.rivals : [],
        }),
      })
    ).run();

    // A さんに「留守のあいだに1レース」が届き、見たところから先だけが次に届く
    const n1 = (await (await a('/api/kamo/news')).json()) as News;
    expect(n1.races).toBe(1);
    expect(n1.recent[0]!.ghostName).toBe('エー子');
    expect(n1.recent[0]!.racer).toBeTruthy();
    expect(((await (await a(`/api/kamo/news?since=${n1.lastId}`)).json()) as News).races).toBe(0);

    // B さんが A さんに何度も負けていれば、A さんが宿敵になり、次のマッチングで先に組まれる
    await s.ctx.db.run("UPDATE kamo_versus SET losses = 5, wins = 0 WHERE player_id = (SELECT player_id FROM kamo_season WHERE name = 'ビー太')");
    const nb = (await (await b('/api/kamo/news')).json()) as News;
    expect(nb.nemesis?.losses).toBe(5);
    const m2 = (await (await b('/api/kamo/match', { date: mb.today, eggNo: 1, raceNo: 0, stage: 'maiden' })).json()) as Match;
    expect(m2.rivals[0]!.nemesis).toBe(true);
    expect(m2.rivals[0]!.name).toBe('エー子');
  });
});

describe('今週のシーズンの順位（D083・D106）', () => {
  it('今日の卵（1戦ごとに残る）を点の順に並べ、前の日は入らない（D147）', async () => {
    const s = setup();
    const ins = (pid: string, week: string, stage: string, races: number, score: number) =>
      s.ctx.db.run(
        `INSERT INTO kamo_season (player_id, week, name, turns, stage, races, prize, score, updated_at) VALUES (?, ?, 'カモ', '[]', ?, ?, 0, ?, '2026-11-13T00:00:00Z')`,
        pid,
        week,
        stage,
        races,
        score,
      );
    await ins('p1', '2026-11-13', 'yosen', 3, 110);
    await ins('p2', '2026-11-13', 'junkessho', 4, 210);
    await ins('p3', '2026-11-12', 'kessho', 7, 999); // 前の日は入らない
    const w = (await (await browser(s.app)('/api/kamo/week')).json()) as { week: string; rows: { stage: string; races: number }[] };
    expect(w.week).toBe('2026-11-13');
    expect(w.rows.map((r) => [r.stage, r.races])).toEqual([
      ['重賞', 4],
      ['L', 3],
    ]);
  });

  it('夜おそくに出走して、送るのが0時を過ぎても、10分のあいだは前の日の1戦として受け付ける（D117・D147）', async () => {
    const s = setup();
    const b = browser(s.app);
    const me = (await (await b('/api/kamo/me')).json()) as { key: string; today: string; rules: number };
    expect(me.rules).toBeGreaterThanOrEqual(1);
    const week = me.today;
    const p = playLocally(me.key, week);
    s.clock.set(`${week}T23:58:00+09:00`);
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    // 月曜 0:05 に届いた: 前の週の1戦として残る
    s.clock.set(`${week}T23:58:00+09:00`);
    s.clock.t += 7 * 60_000;
    const ok = await b('/api/kamo/season/turn', { week, name: 'ガー子', turn: p.turns[0] });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { races: number }).races).toBe(1);
    // 0:20 には、もう受け付けない
    s.clock.t += 15 * 60_000;
    expect((await b('/api/kamo/season/turn', { week, name: 'ガー子', turn: p.turns[1] })).status).toBe(400);
  });

  it('今日の卵（D147）: 1日のうちに続けて走れる。引退したらもう走れない。日が変わると、新しい卵', async () => {
    const s = setup();
    const b = browser(s.app);
    const me = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    interface V {
      todayFree: boolean;
      races: number;
      finished: boolean;
      week: string;
    }
    const week = me.today;
    s.clock.set(`${week}T20:40:00+09:00`);
    // 画面と同じように開いて、今夜の出走表を決めておく（G1 に上がったら、その場で CPU の G1。開かないと出走表がなく、夜を待つことになる）
    await b('/api/kamo/season');
    const p = playLocally(me.key, week);
    for (const [k, t] of p.turns.entries()) {
      const v = (await (await b('/api/kamo/season/turn', { week, name: 'ガー子', turn: t })).json()) as V;
      expect(v.races).toBe(k + 1);
    }
    let v = (await (await b('/api/kamo/season')).json()) as V;
    expect(v.finished).toBe(true);
    expect(v.todayFree).toBe(false);
    expect(p.turns.length).toBeLessThanOrEqual(10);
    expect((await b('/api/kamo/season/turn', { week, name: 'ガー子', turn: p.turns[0] })).status).toBe(400);
    // 次の日は新しい卵（前の日のカモは、引退の記録にしていなければ last に出る）
    s.clock.set(`${dayOf(week, 1)}T09:00:00+09:00`);
    v = (await (await b('/api/kamo/season')).json()) as V & { last: unknown };
    expect(v.week).toBe(dayOf(week, 1));
    expect(v.races).toBe(0);
    expect(v.todayFree).toBe(true);
  });
});

describe('厩舎の引退したカモで対戦（D154）', () => {
  it('引退したカモが厩舎に入り、挑戦状と部屋に出せる（ハンデは段の差の分だけ後ろから）。ほかの人の厩舎のカモは使えない', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    const { key, today } = (await (await a('/api/kamo/me')).json()) as { key: string; today: string };
    let c: Career = { ...newCareer(today, key, 1), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      const t = defaultChoice(c, key, k).turn;
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    const rec = (await (await a('/api/kamo/run', { date: today, eggNo: 1, name: 'ガー子', turns, quiz: QUIZ })).json()) as { id: number; duck?: unknown };
    // 引退したときのカモ（隠れた能力をふくむ）は、記録の公開の形には出さない
    expect(rec.duck).toBeUndefined();
    expect(((await (await a(`/api/kamo/run/${rec.id}`)).json()) as { duck?: unknown }).duck).toBeUndefined();
    const step = handicapStep(c);
    const stable = (await (await a('/api/kamo/stable')).json()) as { id: number; name: string; hcap: number }[];
    expect(stable).toEqual([expect.objectContaining({ id: rec.id, name: 'ガー子', hcap: step })]);
    expect((await (await b('/api/kamo/stable')).json()) as unknown[]).toEqual([]);
    // ほかの人の厩舎のカモは使えない
    await b('/api/kamo/me');
    expect((await b('/api/kamo/duel', { name: 'ポチャ丸', run: rec.id })).status).toBe(404);
    // 厩舎のカモで挑戦状
    const made = (await (await a('/api/kamo/duel', { run: rec.id })).json()) as { code: string; duck: { name: string; stable: boolean } };
    expect(made.duck).toMatchObject({ name: 'ガー子', stable: true });
    const set = (await (await a(`/api/kamo/duel/${made.code}/set`, { prep: { training: 'run', food: 'pan', tactic: 'sashi' } })).json()) as {
      duck: { stage: string; hcap: number };
    };
    expect(set.duck.hcap).toBe(step);
    expect(set.duck.stage).toBe(HCAP_LABEL[step]);
    // 今日の卵を割ったばかりのカモ（段 0）で挑む: 厩舎のカモは段の差の分だけ後ろから
    const r = (await (await b(`/api/kamo/duel/${made.code}/run`, { prep: { training: 'swim', food: 'pan', tactic: 'senko' }, name: 'ポチャ丸' })).json()) as {
      field: { name: string; back?: number; hcap?: number }[];
      ownerAt: number;
      me: number;
    };
    expect(r.field[r.ownerAt]!.back ?? 0).toBe(HANDICAP_BACK[step]! - HANDICAP_BACK[0]!);
    expect(r.field[r.me]!.back).toBeUndefined();
    // 厩舎のカモで招待レース
    const room = (await (await a('/api/kamo/live/room', { run: rec.id })).json()) as { members: { me: boolean; duck: string; hcap: number }[] };
    expect(room.members.find((m) => m.me)).toMatchObject({ duck: 'ガー子', hcap: step });
  }, 60000);
});

describe('いっしょに走る調教（D160）', () => {
  it('相手は自分の厩舎のカモで、段が合っていること。ほかの人のカモ・ちがう段は走れない', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    const { key, today } = (await (await a('/api/kamo/me')).json()) as { key: string; today: string };
    let c: Career = { ...newCareer(today, key, 1), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      const t = defaultChoice(c, key, k).turn;
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    const rec = (await (await a('/api/kamo/run', { date: today, eggNo: 1, name: 'ガー子', turns, quiz: QUIZ })).json()) as { id: number };
    const step = handicapStep(c);
    const turn = (partner: unknown) => ({ week: today, name: 'ガーニ', turn: { option: 0, training: 'run', food: 'pan', partner } });
    await a('/api/kamo/season/slot', { kind: 'free' });
    expect((await a('/api/kamo/season/turn', turn({ id: rec.id, step: (step + 1) % 5 }))).status).toBe(400);
    const ok = await a('/api/kamo/season/turn', turn({ id: rec.id, step }));
    expect(ok.status, await ok.clone().text()).toBe(200);
    const v = (await (await a('/api/kamo/season')).json()) as { turns: TurnChoice[] };
    expect(v.turns[0]!.partner).toEqual({ id: rec.id, step });
    // ほかの人の厩舎のカモは使えない
    const bt = ((await (await b('/api/kamo/me')).json()) as { today: string }).today;
    await b('/api/kamo/season/slot', { kind: 'free' });
    expect(
      (await b('/api/kamo/season/turn', { week: bt, name: 'ポチャ丸', turn: { option: 0, training: 'run', food: 'pan', partner: { id: rec.id, step } } }))
        .status,
    ).toBe(400);
  }, 60000);
});

describe('仲間内リーグ（D084）', () => {
  type Rival = import('../src/core/duckrace.ts').Rival;
  interface League {
    code: string;
    name: string;
    members: number;
    rows: { duck: string | null; me: boolean }[];
  }

  it('リーグを作って招待コードで入ると、今日の卵の仲間の順位が見え、仲間のカモがマッチングで先に入る', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    const c3 = browser(s.app, '192.0.2.9');
    const { code } = (await (await a('/api/kamo/league', { name: 'カモ部' })).json()) as { code: string };
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect((await b(`/api/kamo/league/${code.toLowerCase()}/join`, {})).status).toBe(200);
    // 名前の NG・ない番号
    expect((await a('/api/kamo/league', { name: 'abc1' })).status).toBe(400);
    expect((await b('/api/kamo/league/ZZZZZZ/join', {})).status).toBe(404);

    // A さんと C さん（仲間ではない）が引退する
    for (const [br, name] of [
      [a, 'エー子'],
      [c3, 'シー助'],
    ] as const)
      await (await season(s, br, { name })).run();
    const la = (await (await a('/api/kamo/league')).json()) as League[];
    expect(la[0]!.name).toBe('カモ部');
    expect(la[0]!.members).toBe(2);
    expect(la[0]!.rows.map((r) => [r.duck, r.me])).toEqual([
      ['エー子', true],
      [null, false],
    ]);

    // B さんのマッチング: 仲間の A さんのカモが先頭で、仲間の印つき
    const mb = (await (await b('/api/kamo/me')).json()) as { today: string };
    const m = (await (await b('/api/kamo/match', { date: mb.today, eggNo: 0, raceNo: 0, stage: 'maiden' })).json()) as { rivals: Rival[] };
    expect(m.rivals[0]!.name).toBe('エー子');
    expect(m.rivals[0]!.mate).toBe(true);
    expect(m.rivals.find((r) => r.name === 'シー助')?.mate).toBeUndefined();
  });

  it('リーグの中だけの呼び名を付けられる（英字もよい。NG・記号ははねる。入っていないリーグは変えられない）', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    const { code } = (await (await a('/api/kamo/league', { name: 'リスナー' })).json()) as { code: string };
    interface Nicked {
      rows: { nick: string; me: boolean }[];
    }
    expect((await a(`/api/kamo/league/${code}/nick`, { nick: 'kamo_fan01' })).status).toBe(200);
    const la = (await (await a('/api/kamo/league')).json()) as Nicked[];
    expect(la[0]!.rows.find((r) => r.me)!.nick).toBe('kamo_fan01');
    expect((await a(`/api/kamo/league/${code}/nick`, { nick: 'バカ' })).status).toBe(400);
    expect((await a(`/api/kamo/league/${code}/nick`, { nick: 'http://x.example' })).status).toBe(400);
    expect((await a(`/api/kamo/league/${code}/nick`, { nick: 'あ'.repeat(13) })).status).toBe(400);
    // 入っていない人は変えられない
    expect((await b(`/api/kamo/league/${code}/nick`, { nick: 'よこどり' })).status).toBe(404);
    // 空にすると自動の呼び名に戻る
    const back = (await (await a(`/api/kamo/league/${code}/nick`, { nick: '' })).json()) as { nick: string };
    expect(back.nick).not.toBe('kamo_fan01');
    expect(back.nick.length).toBeGreaterThan(0);
  });
});

describe('pt の使い道（D103）', () => {
  /** そのブラウザのプレイヤーの番号（数える出来事を1つ送って、記録から読む）。 */
  async function pidOf(s: ReturnType<typeof setup>, b: ReturnType<typeof browser>): Promise<string> {
    await b('/api/kamo/ev', { name: 'open' });
    const rows = await s.ctx.db.all<{ player_id: string }>("SELECT player_id FROM kamo_count_seen WHERE name = 'open'");
    return rows[rows.length - 1]!.player_id;
  }
  interface W {
    pt: number;
    owned: string[];
    equip: { frame?: string; stage?: string };
    recent: { kind: string; amount: number }[];
  }

  it('引退すると賞金と珍しさ pt が入る（同じ記録は2回足さない）', async () => {
    const s = setup();
    const b = browser(s.app);
    const { run } = await season(s, b);
    const row = (await (await run()).json()) as { prize: number; top_percent: number };
    await run();
    const w = (await (await b('/api/kamo/wallet')).json()) as W;
    expect(w.pt).toBeGreaterThanOrEqual(row.prize + 20);
    expect(w.recent.filter((r) => r.kind === 'run')).toHaveLength(1);
  });

  it('pt 専用の飾りを買うと減り、つけた飾りが引退カード（シェアの絵）に残る。足りなければ買えない', async () => {
    const s = setup();
    const b = browser(s.app);
    await b('/api/kamo/me');
    expect((await b('/api/kamo/shop/buy', { id: 'frame-kin' })).status).toBe(400);
    // pt を持たせる（帳面に直接）
    await credit(s.ctx, await pidOf(s, b), 'test', '1', 2000);
    const w1 = (await (await b('/api/kamo/shop/buy', { id: 'frame-kin' })).json()) as W;
    expect(w1.pt).toBe(1400);
    expect(w1.owned).toEqual(['frame-kin']);
    expect(w1.equip.frame).toBe('frame-kin');
    expect((await b('/api/kamo/shop/buy', { id: 'frame-kin' })).status).toBe(400);
    expect((await b('/api/kamo/shop/equip', { slot: 'stage', id: 'stage-yuki' })).status).toBe(400);
    const row = (await (await (await season(s, b)).run()).json()) as { id: number; deco: string };
    expect(JSON.parse(row.deco)).toEqual({ frame: 'frame-kin' });
    expect((await b(`/og/k/${row.id}.png`)).status).toBe(200);
    // はずせる
    const w2 = (await (await b('/api/kamo/shop/equip', { slot: 'frame', id: null })).json()) as W;
    expect(w2.equip.frame).toBeUndefined();
  }, 60000);

  it('pt のエサ（D158）: 今日の卵で1日1つ。走ったときに pt が減る。足りなければ走れない。おかゆはやる気が下がっていないと選べない', async () => {
    const s = setup();
    const b = browser(s.app);
    const { today } = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    await credit(s.ctx, await pidOf(s, b), 'test', '1', 300);
    const turn = (food: string) => ({ week: today, name: 'ガー子', turn: { option: 0, training: 'run', food } });
    // やる気がふつうのときは、おかゆは選べない
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    expect((await b('/api/kamo/season/turn', turn('okayu'))).status).toBe(400);
    expect((await b('/api/kamo/season/turn', turn('gochiso'))).status).toBe(200);
    const w = (await (await b('/api/kamo/wallet')).json()) as W & { recent: { kind: string; amount: number; note?: string | null }[] };
    expect(w.pt).toBe(100);
    expect(w.recent.some((x) => x.kind === 'food' && x.amount === -200)).toBe(true);
    // 2つ目の pt のエサは、同じ日には選べない
    await b('/api/kamo/season/slot', { kind: 'free' });
    expect((await b('/api/kamo/season/turn', turn('protein'))).status).toBe(400);
    // サイダーはいつでも
    expect((await b('/api/kamo/season/turn', turn('cider'))).status).toBe(200);
    expect(((await (await b('/api/kamo/wallet')).json()) as W).pt).toBe(100);
    // pt が足りない人は走れない
    const p = browser(s.app, '198.51.100.7');
    const t2 = ((await (await p('/api/kamo/me')).json()) as { today: string }).today;
    await p('/api/kamo/season/slot', { kind: 'free' });
    const r = await p('/api/kamo/season/turn', { week: t2, name: 'ポチャ丸', turn: { option: 0, training: 'run', food: 'protein' } });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toContain('pt が足りません');
  });

  it('道具はおかわりの卵だけ・1つの卵に1つ。サーバーも同じ道具で再現する', async () => {
    const s = setup();
    const b = browser(s.app);
    const { key, today } = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    await credit(s.ctx, await pidOf(s, b), 'test', '1', 1000);
    expect((await b('/api/kamo/item/use', { date: today, eggNo: 0, item: 'kotsu' })).status).toBe(400);
    const w = (await (await b('/api/kamo/item/use', { date: today, eggNo: 1, item: 'kotsu' })).json()) as W;
    expect(w.pt).toBe(800);
    expect((await b('/api/kamo/item/use', { date: today, eggNo: 1, item: 'gochiso' })).status).toBe(400);
    // 画面と同じように、道具を足したカモで遊ぶ
    let c: Career = applyStartItems({ ...newCareer(today, key, 1), name: 'ガー子' }, ['kotsu'], key);
    expect(Object.keys(c.kotsu ?? {})).toHaveLength(1);
    const turns: TurnChoice[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      const t: TurnChoice = {
        option: 0,
        training: 'run',
        food: (['pan', 'sakana', 'aona'] as const)[k % 3]!,
        ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}),
      };
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    const row = (await (await b('/api/kamo/run', { date: today, eggNo: 1, name: 'ガー子', turns, quiz: QUIZ })).json()) as { score: number; head: string };
    expect(row.score).toBeCloseTo(careerScore(c));
    expect(row.head).toBe(careerHead(c));
  }, 60000);

  it('引退カードのリンクから来た人が今日の卵の1戦を走ると、シェアした人と来た人の両方に 100pt（D152。シェアのお礼 D104 はなくした）', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const v = browser(s.app, '198.51.100.7');
    // シェアした人: おかわりの卵を引退まで育てて、カードの記録を残す
    const { key, today } = (await (await a('/api/kamo/me')).json()) as { key: string; today: string };
    let c: Career = { ...newCareer(today, key, 1), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    for (let k = 0; c.stage !== 'retired'; k++) {
      const t = defaultChoice(c, key, k).turn;
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    const rec = (await (await a('/api/kamo/run', { date: today, eggNo: 1, name: 'ガー子', turns, quiz: QUIZ })).json()) as { id: number };
    const before = ((await (await a('/api/kamo/wallet')).json()) as W).pt;
    expect((await a('/api/kamo/share', {})).status).toBe(404);
    // 自分のカードから来ても数えない
    expect(((await (await a('/api/kamo/invite/land', { from: `k:${rec.id}` })).json()) as { invited: boolean }).invited).toBe(false);
    // 来た人: 着地 → 今日の卵の1戦
    const vm = (await (await v('/api/kamo/me')).json()) as { key: string; today: string };
    expect((await v('/api/kamo/invite/land', { from: 'x:1' })).status).toBe(400);
    expect(((await (await v('/api/kamo/invite/land', { from: 'k:99999' })).json()) as { invited: boolean }).invited).toBe(false);
    expect((await (await v('/api/kamo/invite/land', { from: `k:${rec.id}` })).json()) as { invited: boolean; pt: number }).toEqual({ invited: true, pt: 100 });
    const p = playLocally(vm.key, vm.today, 'ポチャ丸');
    expect((await v('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    const r1 = (await (await v('/api/kamo/season/turn', { week: vm.today, name: 'ポチャ丸', turn: p.turns[0] })).json()) as {
      races: number;
      invite?: { status: string; amount: number };
    };
    expect(r1.races).toBe(1);
    expect(r1.invite).toEqual({ status: 'paid', amount: 100 });
    // 2戦目からは何もしない
    await v('/api/kamo/season/slot', { kind: 'free' });
    const r2 = (await (await v('/api/kamo/season/turn', { week: vm.today, name: 'ポチャ丸', turn: p.turns[1] })).json()) as { invite?: unknown };
    expect(r2.invite).toBeUndefined();
    const wv = (await (await v('/api/kamo/wallet')).json()) as W;
    expect(wv.pt).toBe(100);
    expect(wv.recent.some((x) => x.kind === 'invited' && x.amount === 100)).toBe(true);
    expect(((await (await a('/api/kamo/wallet')).json()) as W).pt).toBe(before + 100);
    // 留守のあいだに: シェアした人には来た人数、来た人にはお礼
    const na = (await (await a('/api/kamo/news')).json()) as { invite: { total: number; paid: number; welcomedBy: string | null } };
    expect(na.invite).toEqual({ total: 1, paid: 1, welcomedBy: null });
    const nv = (await (await v('/api/kamo/news')).json()) as { invite: { total: number; welcomedBy: string | null } };
    expect(nv.invite.total).toBe(0);
    expect(typeof nv.invite.welcomedBy).toBe('string');
    // もう遊んだ人は、あとからリンクを開いても来た人にならない
    expect(((await (await v('/api/kamo/invite/land', { from: `k:${rec.id}` })).json()) as { invited: boolean }).invited).toBe(false);
  }, 60000);

  it('今日の決勝を当てると、締切のあとに 100pt × 倍率 が入る（外れは0。予想は無料）', async () => {
    const s = setup();
    s.clock.set('2026-11-13T20:35:00+09:00');
    const ips = ['203.0.113.5', '198.51.100.7', '192.0.2.9', '203.0.113.77', '198.51.100.88', '192.0.2.99'];
    const bs = ips.map((ip) => browser(s.app, ip));
    for (const [i, b] of bs.entries()) await b('/api/kamo/final/bet', { date: '2026-11-13', lane: i + 1 });
    s.clock.set('2026-11-13T21:00:00+09:00');
    const f = (await (await bs[0]!('/api/kamo/final')).json()) as { winnerLane: number };
    const pts = [];
    for (const b of bs) pts.push(((await (await b('/api/kamo/wallet')).json()) as W).pt);
    // 1羽に1人ずつ: 倍率は (600 + 600) ÷ (100 + 100) = 6.0倍 → 600pt
    expect(pts[f.winnerLane - 1]).toBe(600);
    expect(pts.filter((x) => x === 0)).toHaveLength(5);
    // 2回見ても増えない
    expect(((await (await bs[f.winnerLane - 1]!('/api/kamo/wallet')).json()) as W).pt).toBe(600);
  });
});
