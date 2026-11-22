/**
 * KAMO CUP（SG）（D215）のサーバーのテスト。持ち主の「KAMO CUP は G1 の上の SG。G1 を勝ったカモだけ」
 * 「10羽そろうたびに開催（10羽目の15分後）。毎晩21時には、そろっていなくても必ず1回」「予想は21時のレースだけ」。
 * 決まりの版2の日（2026-11-21。版3の 11-23 からは、KAMO CUP は出走権をとったカモの最後の1戦。D227。tests/duckkamocup.test.ts）で確かめる（版1の日の夜の KAMO CUP は tests/kamo-cup.test.ts）。
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { SG_SIZE, SG_START_DELAY_MIN, sgQualified } from '../src/core/duckcup.ts';
import { newCareer, raceOptions, type Career, type Rival } from '../src/core/duckrace.ts';
import { playTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

/** 版2の日（今日の卵の日付）。 */
const DAY = '2026-11-21';
const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;
const PREP = { training: 'swim', food: 'sakana', tactic: 'sashi' } as const;

/** テスト用のサーバー（時計を動かせる）。 */
function setup() {
  const { ctx, clock } = makeCtx(`${DAY}T10:00:00+09:00`);
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 10_000,
  });
  return { app, ctx, clock };
}
type S = ReturnType<typeof setup>;

/** そのプレイヤー（番号を決めた cookie）の端末。 */
function browser(s: S, pid: string) {
  const cookie = `kc_pid=${pid}`;
  return async (path: string, body?: unknown) =>
    s.app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

interface Player {
  pid: string;
  key: string;
  turns: TurnChoice[];
}

interface Season {
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  cups: Record<string, FixedRace>;
  finished: boolean;
  todayFree: boolean;
  g1Wait: boolean;
  eggNo: number;
}

interface Sg {
  qualified: boolean;
  g1: boolean;
  state: 'none' | 'wait' | 'seated';
  waiting: number;
  size: number;
  open: boolean;
  nightPlanned: boolean;
  cup: { startAt: string; night: boolean; field: { me: boolean; places: number[] }[] } | null;
}

/** 読みきった選び方。G1 クラスでは G1 の札を選ぶ（G1 を勝つカモを探す）。 */
function pick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) =>
    opts[k]!.course.segments.reduce((a, g) => a + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  if (c.stage === 'kessho')
    best = Math.max(
      0,
      opts.findIndex((o) => o.grade === 'kessho'),
    );
  else for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

/** G1 を勝って KAMO CUP（SG）に出られるカモ（qualified）と、G1 クラスに上がったところのカモ（g1）を探す。 */
async function findPlayers(qualified: number): Promise<{ q: Player[]; g1: Player }> {
  const q: Player[] = [];
  let g1: Player | null = null;
  for (let i = 1; (q.length < qualified || !g1) && i < 6000; i++) {
    const pid = (0x5a000 + i).toString(16).padStart(32, '0');
    const key = await kamoKey('salt', pid);
    let c: Career = { ...newCareer(DAY, key), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    while (!sgQualified(c) && c.stage !== 'retired' && turns.length < 16) {
      if (c.stage === 'kessho' && !g1) g1 = { pid, key, turns: [...turns] };
      const t = pick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho' && sgQualified(c) && g1?.pid !== pid && q.length < qualified) q.push({ pid, key, turns });
  }
  expect(q).toHaveLength(qualified);
  return { q, g1: g1! };
}

/** 今日の卵を朝10時に走らせる（用意した手順のとおり）。 */
async function raceUp(s: S, ps: readonly Player[]): Promise<void> {
  s.clock.set(`${DAY}T10:00:00+09:00`);
  for (const p of ps) {
    const b = browser(s, p.pid);
    await b('/api/kamo/season');
    for (const t of p.turns) {
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: t })).status).toBe(200);
    }
  }
}

/** 今日の卵のようす。 */
const seasonOf = async (s: S, p: Player) => (await (await browser(s, p.pid)('/api/kamo/season')).json()) as Season;
/** KAMO CUP（SG）の申し込みのようす。 */
const sgOf = async (s: S, p: Player) => ((await (await browser(s, p.pid)('/api/kamo/cup')).json()) as { sg: Sg }).sg;
/** KAMO CUP（SG）に申し込む。 */
const enter = async (s: S, p: Player) => browser(s, p.pid)('/api/kamo/cup/enter', PREP);

/** 次の1戦（いちばん上の札）を送る。 */
async function oneMore(s: S, p: Player): Promise<Response> {
  return browser(s, p.pid)('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: { option: 0, training: 'run', food: 'pan', tactic: 'senko' } });
}

let players: { q: Player[]; g1: Player };
beforeAll(async () => {
  players = await findPlayers(11);
});

describe('KAMO CUP（SG）に出られるカモ（D215）', () => {
  it('G1 クラスでも、G1 を勝つまでは申し込めない。G1 の札は、いつでも走れる（夜を待たない）', async () => {
    const s = setup();
    const { g1, q } = players;
    await raceUp(s, [g1, q[0]!]);
    const sg = await sgOf(s, g1);
    expect([sg.qualified, sg.g1, sg.state]).toEqual([false, true, 'none']);
    expect((await enter(s, g1)).status).toBe(400);
    // G1 の札は待たずに走れる（D204 の「G1 は今夜21時の KAMO CUP のあと」をやめた）
    const v = await seasonOf(s, g1);
    expect([v.g1Wait, v.todayFree]).toEqual([false, true]);
    const opts = raceOptions(playTurnAll(g1), g1.key);
    const g1Card = opts.findIndex((o) => o.grade === 'kessho');
    expect(g1Card).toBeGreaterThanOrEqual(0);
    const b = browser(s, g1.pid);
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    expect(
      (await b('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: { option: g1Card, training: 'run', food: 'pan', tactic: 'senko' } })).status,
    ).toBe(200);
    // 未勝利のカモも申し込めない
    const fresh = { pid: 'e'.repeat(32), key: '', turns: [] };
    await browser(s, fresh.pid)('/api/kamo/season');
    expect((await enter(s, fresh)).status).toBe(400);
    // G1 を勝ったカモは申し込める。申し込んだら、ほかのレースは走れない
    expect((await sgOf(s, q[0]!)).qualified).toBe(true);
    expect((await enter(s, q[0]!)).status).toBe(200);
    const w = await sgOf(s, q[0]!);
    expect([w.state, w.waiting, w.size]).toEqual(['wait', 1, SG_SIZE]);
    const vq = await seasonOf(s, q[0]!);
    expect([vq.g1Wait, vq.todayFree]).toEqual([true, false]);
    expect((await browser(s, q[0]!.pid)('/api/kamo/season/slot', { kind: 'free' })).status).toBe(400);
    expect((await oneMore(s, q[0]!)).status).toBe(400);
  });

  it('組が決まる前なら取り消せる。取り消すと、また走れる', async () => {
    const s = setup();
    const p = players.q[1]!;
    await raceUp(s, [p]);
    expect((await enter(s, p)).status).toBe(200);
    expect((await browser(s, p.pid)('/api/kamo/cup/cancel', {})).status).toBe(200);
    const sg = await sgOf(s, p);
    expect([sg.state, sg.waiting]).toEqual(['none', 0]);
    expect((await seasonOf(s, p)).todayFree).toBe(true);
    expect((await browser(s, p.pid)('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    expect((await oneMore(s, p)).status).toBe(200);
  });
});

/** 用意した手順のとおりに走らせたカモ（手元で）。 */
function playTurnAll(p: Player): Career {
  let c: Career = { ...newCareer(DAY, p.key), name: 'ガー子' };
  for (const t of p.turns) c = playTurn(c, p.key, t).career;
  return c;
}

describe('10羽そろうたびに開催（D215）', () => {
  it('10羽目の申し込みの15分後に発走。走ると全員のシーズンに1戦として残り、賞金も入る。そのあとは、また申し込める', async () => {
    const s = setup();
    const ps = players.q.slice(0, SG_SIZE);
    await raceUp(s, ps);
    s.clock.set(`${DAY}T12:00:00+09:00`);
    for (const p of ps.slice(0, -1)) expect((await enter(s, p)).status).toBe(200);
    expect((await sgOf(s, ps[0]!)).waiting).toBe(SG_SIZE - 1);
    expect(await s.ctx.db.all('SELECT * FROM kamo_sg')).toHaveLength(0);
    // 10羽目: 組が決まる（15分後に発走）
    expect((await enter(s, ps[SG_SIZE - 1]!)).status).toBe(200);
    const sg = await sgOf(s, ps[0]!);
    expect(sg.state).toBe('seated');
    expect(sg.cup!.night).toBe(false);
    expect(Date.parse(sg.cup!.startAt)).toBe(Date.parse(`${DAY}T12:00:00+09:00`) + SG_START_DELAY_MIN * 60_000);
    expect(sg.cup!.field).toHaveLength(SG_SIZE);
    expect(sg.cup!.field.filter((e) => e.me)).toHaveLength(1);
    // 組が決まったら取り消せない
    expect((await browser(s, ps[0]!.pid)('/api/kamo/cup/cancel', {})).status).toBe(400);
    const before = await Promise.all(ps.map((p) => seasonOf(s, p)));
    // 発走の前は、まだ走っていない
    s.clock.set(`${DAY}T12:10:00+09:00`);
    expect((await seasonOf(s, ps[0]!)).turns).toHaveLength(before[0]!.turns.length);
    // 発走のあと: 全員のシーズンに1戦
    s.clock.set(`${DAY}T12:16:00+09:00`);
    for (const [i, p] of ps.entries()) {
      const v = await seasonOf(s, p);
      expect(v.turns).toHaveLength(before[i]!.turns.length + 1);
      const last = v.turns[v.turns.length - 1]!;
      expect(last.cup).toBeGreaterThan(0);
      expect(v.cups[String(last.cup)]!.cup).toBe(0);
      expect([last.training, last.food, last.tactic]).toEqual([PREP.training, PREP.food, PREP.tactic]);
      expect(v.g1Wait).toBe(false);
    }
    const heat = await s.ctx.db.get<{ kind: string; players: string; places: string }>("SELECT kind, players, places FROM kamo_cup_heat WHERE kind = 'sg'");
    const seated = JSON.parse(heat!.players) as (string | null)[];
    expect(seated.filter((x) => x !== null)).toHaveLength(SG_SIZE);
    // 1着の人には賞金が手もちの pt に入る（D210）
    const winner = ps.find((p) => p.pid === seated[(JSON.parse(heat!.places) as number[])[0]!])!;
    const wv = await seasonOf(s, winner);
    const credited = await s.ctx.db.get<{ amount: number }>(
      "SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'prize' AND ref = ?",
      winner.pid,
      `${DAY}:${wv.turns.length}`,
    );
    expect(Number(credited?.amount ?? 0)).toBeGreaterThan(0);
    // 走ったあとは、また申し込める（引退していなければ）
    const afters = await Promise.all(ps.map((p) => seasonOf(s, p)));
    const again = ps.find((_, i) => !afters[i]!.finished);
    if (again) {
      expect((await sgOf(s, again)).state).toBe('none');
      expect((await enter(s, again)).status).toBe(200);
    }
  });

  it('10羽に足りない申し込みは、21時の KAMO CUP（SG）へ。名物のカモで10羽にそろえる。予想は21時のレースだけ', async () => {
    const s = setup();
    const ps = players.q.slice(0, 3);
    await raceUp(s, ps);
    s.clock.set(`${DAY}T12:00:00+09:00`);
    for (const p of ps) expect((await enter(s, p)).status).toBe(200);
    const wait = await sgOf(s, ps[0]!);
    expect([wait.state, wait.waiting, wait.nightPlanned]).toEqual(['wait', 3, false]);
    const viewer = browser(s, 'f'.repeat(32));
    // 20時35分: 21時の組が決まる（3羽＋名物のカモ7羽）
    s.clock.set(`${DAY}T20:35:00+09:00`);
    const sg = await sgOf(s, ps[0]!);
    expect([sg.state, sg.nightPlanned, sg.cup?.night]).toEqual(['seated', true, true]);
    expect(Date.parse(sg.cup!.startAt)).toBe(Date.parse(`${DAY}T21:00:00+09:00`));
    expect(sg.cup!.field).toHaveLength(SG_SIZE);
    expect(sg.cup!.field.filter((e) => e.places.length > 0)).toHaveLength(3);
    const main = (await (await viewer('/api/kamo/final')).json()) as { kind: string; entries: unknown[]; open: boolean };
    expect([main.kind, main.entries.length, main.open]).toEqual(['cup', SG_SIZE, true]);
    expect((await viewer('/api/kamo/final/bet', { date: DAY, lane: 3 })).status).toBe(200);
    const before = await Promise.all(ps.map((p) => seasonOf(s, p)));
    // 21時5分: 走らせて、全員のシーズンに1戦
    s.clock.set(`${DAY}T21:05:00+09:00`);
    for (const [i, p] of ps.entries()) {
      const v = await seasonOf(s, p);
      expect(v.turns).toHaveLength(before[i]!.turns.length + 1);
      expect(v.turns[v.turns.length - 1]!.cup).toBeGreaterThan(0);
    }
    const after = (await (await viewer('/api/kamo/final')).json()) as { closed: boolean; winnerLane: number | null };
    expect(after.closed).toBe(true);
    expect(after.winnerLane).not.toBeNull();
  });

  it('申し込んだあとに引退させたカモ・次の卵を割ったカモは、組から外れる（組待ちでも、組が決まったあとでも）', async () => {
    const s = setup();
    const ps = players.q.slice(0, 11);
    await raceUp(s, ps);
    s.clock.set(`${DAY}T12:00:00+09:00`);
    const retire = async (p: Player) => {
      const v = await seasonOf(s, p);
      const r = await browser(s, p.pid)('/api/kamo/run', { date: DAY, eggNo: v.eggNo, name: 'ガー子', turns: v.turns, quiz: QUIZ, retire: true });
      expect(r.status).toBe(200);
      expect((await browser(s, p.pid)('/api/kamo/season/next-egg', {})).status).toBe(200);
    };
    // 組待ちのあいだに引退させて、次の卵を割った: 数に入らない
    const [a, b, ...rest] = ps;
    expect((await enter(s, a!)).status).toBe(200);
    await retire(a!);
    for (const p of [b!, ...rest.slice(0, 7)]) expect((await enter(s, p)).status).toBe(200);
    expect((await sgOf(s, b!)).waiting).toBe(8);
    expect((await enter(s, rest[7]!)).status).toBe(200);
    expect(await s.ctx.db.all('SELECT * FROM kamo_sg')).toHaveLength(0);
    expect((await enter(s, rest[8]!)).status).toBe(200);
    const cups = await s.ctx.db.all<{ seats: string }>('SELECT seats FROM kamo_sg');
    expect(cups).toHaveLength(1);
    expect(JSON.parse(cups[0]!.seats) as string[]).not.toContain(a!.pid);
    // 組が決まったあとに引退させて、次の卵を割った: その枠は空けて走る
    await retire(b!);
    s.clock.set(`${DAY}T12:16:00+09:00`);
    await seasonOf(s, rest[0]!);
    const heat = await s.ctx.db.get<{ players: string }>("SELECT players FROM kamo_cup_heat WHERE kind = 'sg'");
    const seated = JSON.parse(heat!.players) as (string | null)[];
    expect(seated).toHaveLength(SG_SIZE - 1);
    expect(seated).not.toContain(b!.pid);
    const bv = await seasonOf(s, b!);
    expect([bv.eggNo, bv.turns.length]).toEqual([1, 0]);
  });
});
