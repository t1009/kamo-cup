/**
 * 毎晩21時の KAMO CUP（D125）のテスト。組の分け方・レーティング・出走表・締切・21時の一斉発走・記録・予想・人が足りない夜の G1。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { CUP_MAX, CUP_MIN, MAIN_SIZE, cupOption, eloUpdate, formNote, planNight } from '../src/core/duckcup.ts';
import { LAST_RACE_TITLE, newCareer, raceOptions, raceTitle, type Career, type Rival } from '../src/core/duckrace.ts';
import { careerHead, careerTag, playTurn, prepareTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 60_000 });

/** 今日の卵の日付（D147。名前は前のまま WEEK）。 */
const WEEK = '2026-11-10';

/** テスト用のサーバー（時計を動かせる）。 */
function setup() {
  const { ctx, clock } = makeCtx(`${WEEK}T10:00:00+09:00`);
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

/** そのプレイヤー（番号を決めた cookie）の端末。 */
function browser(app: ReturnType<typeof setup>['app'], pid: string) {
  const cookie = `kc_pid=${pid}`;
  return async (path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

/** 読みきった選び方（本当の能力から、合うレース・いちばん長い区間の調教・好物・先行）。G1 に早く届くカモを探すのに使う。 */
function pick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) =>
    opts[k]!.course.segments.reduce((s, g) => s + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

/** ちょうど at 戦目（1から）で G1 に上がるプレイヤーの番号を n 人さがす。 */
async function findPlayers(n: number, at: number): Promise<{ pid: string; key: string; turns: TurnChoice[] }[]> {
  const out: { pid: string; key: string; turns: TurnChoice[] }[] = [];
  for (let i = 1; out.length < n && i < 4000; i++) {
    const pid = i.toString(16).padStart(32, '0');
    const key = await kamoKey('salt', pid);
    let c: Career = { ...newCareer(WEEK, key), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    while (c.stage !== 'kessho' && c.stage !== 'retired' && turns.length < at) {
      const t = pick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho' && turns.length === at) out.push({ pid, key, turns });
  }
  expect(out).toHaveLength(n);
  return out;
}

/** 今日の卵（D147）を、朝10時に続けて走らせる（at 戦目まで）。 */
async function raceUp(s: ReturnType<typeof setup>, ps: { pid: string; turns: TurnChoice[] }[]): Promise<void> {
  s.clock.set(`${WEEK}T10:00:00+09:00`);
  for (const p of ps) {
    const b = browser(s.app, p.pid);
    await b('/api/kamo/season');
    for (const t of p.turns) {
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: t })).status).toBe(200);
    }
  }
}

interface Season {
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  cups: Record<string, FixedRace>;
  slots: { slot: number; how: string }[];
  finished: boolean;
  todayFree: boolean;
}

/** サーバーのシーズンから、画面と同じようにカモを作りなおす。 */
function replay(key: string, v: Season): Career {
  let c: Career = { ...newCareer(WEEK, key), name: 'ガー子' };
  for (const t of v.turns) c = playTurn(c, key, t, false, t.match ? (v.matches[String(t.match)] ?? []) : [], t.cup ? v.cups[String(t.cup)] : undefined).career;
  return c;
}

describe('出走表の短評と、古いファイナルレースの記録', () => {
  it('短評（D141）: 前走の着順と、いちばん速かった区間', () => {
    expect(formNote([])).toBe('');
    expect(formNote([{ place: 3, clues: { sectionRanks: [2, 1, 0] } }])).toBe('前走 3着・水の区間1番');
    expect(formNote([{ place: 1, clues: { sectionRanks: [1, 3, 1] } }])).toBe('前走 1着・陸の区間1番');
    expect(formNote([{ place: 5 }])).toBe('前走 5着');
  });

  it('ファイナルレース（D130。D207 で外した）の古い記録: 1着なら L をとばして重賞へ。名前とひとことも読める', () => {
    const key = 'k-last';
    const first: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
    const c: Career = { ...newCareer(WEEK, key), name: 'ガー子' };
    const me = prepareTurn(c, key, first).field.find((e) => e.isPlayer)!;
    const { course, weather } = cupOption(WEEK);
    const solo: FixedRace = { field: [{ ...me, isPlayer: false, lane: 1 }], me: 0, seed: 1, course, weather };
    const won = playTurn(c, key, first, false, [], { ...solo, title: LAST_RACE_TITLE }).career;
    expect(won.stage).toBe('junkessho');
    expect(raceTitle(won.races[0]!.stage, won.races[0]!.title)).toBe('ファイナルレース');
    expect(careerTag(won.races, won.endReason, 1)).toBe('ファイナルで一発逆転');
    expect(playTurn(c, key, first, false, [], solo).career.stage).toBe('yosen');
  });
});

describe('毎晩21時の KAMO CUP（D125）', () => {
  it('組の分け方: 0人はみんなのカモ、CUP_MIN 未満は人の G1、それ以上はレーティング順に10羽までの組（できるだけ同じ頭数）', () => {
    const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ playerId: `p${i}`, rating: 1000 + i, prize: 0 }));
    expect(planNight([])).toEqual({ kind: 'final', heats: [] });
    expect(planNight(seats(CUP_MIN - 1)).kind).toBe('main');
    const five = planNight(seats(CUP_MIN));
    expect(five.kind).toBe('cup');
    expect(five.heats.map((h) => h.length)).toEqual([CUP_MIN]);
    expect(planNight(seats(10)).heats.map((h) => h.length)).toEqual([10]);
    expect(planNight(seats(11)).heats.map((h) => h.length)).toEqual([6, 5]);
    const big = planNight(seats(23));
    expect(big.heats.map((h) => h.length)).toEqual([8, 8, 7]);
    // いちばん上の組（本戦）は、レーティングの高い人たち
    expect(big.heats[0]).toContain('p22');
    expect(big.heats[2]).toContain('p0');
  });

  it('レーティング: 勝てば上がり、負ければ下がる。強い相手に勝つほど大きく動く', () => {
    const [a, b, c] = eloUpdate([1000, 1000, 1000], [0, 1, 2]);
    expect(a).toBeGreaterThan(1000);
    expect(c).toBeLessThan(1000);
    expect(b).toBeCloseTo(1000, 0);
    const upset = eloUpdate([900, 1100], [0, 1]);
    const normal = eloUpdate([1100, 900], [0, 1]);
    expect(upset[0]! - 900).toBeGreaterThan(normal[0]! - 1100);
  });

  it('今日の卵（D147）: 6人が昼に G1 へ → 20時30分に出走表（人の6羽に4羽を足して、10羽立ての KAMO CUP 本戦。D150）→ 21時を過ぎて開くと全員の1戦として残り、勝っても負けても引退', async () => {
    const s = setup();
    const ps = await findPlayers(6, 5);
    await raceUp(s, ps);
    const a = browser(s.app, ps[0]!.pid);
    // 昼: 出走表はまだ（20時30分に決まる）。今のところ6羽なので KAMO CUP の見込み
    const m0 = (await (await a('/api/kamo/cup')).json()) as { kind: string; planned: boolean; heat: number | null; entrants: number };
    expect([m0.kind, m0.planned, m0.heat, m0.entrants]).toEqual(['cup', false, 0, 6]);
    // G1 のあいだは、画面から1戦を送れない
    expect((await a('/api/kamo/season/slot', { kind: 'free' })).status).toBe(400);
    expect((await a('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: { option: 0, training: 'run', food: 'pan', tactic: 'senko' } })).status).toBe(
      400,
    );
    // 調教・エサ・作戦は 20時30分まで
    s.clock.set(`${WEEK}T12:00:00+09:00`);
    expect((await a('/api/kamo/cup/prep', { training: 'swim', food: 'sakana', tactic: 'sashi' })).status).toBe(200);
    // 出ない人の予想は、出走表が決まってから
    const viewer = browser(s.app, 'f'.repeat(32));
    s.clock.set(`${WEEK}T18:00:00+09:00`);
    const early = (await (await viewer('/api/kamo/final')).json()) as { open: boolean };
    expect(early.open).toBe(false);
    expect((await viewer('/api/kamo/final/bet', { date: WEEK, lane: 3 })).status).toBe(400);
    s.clock.set(`${WEEK}T20:35:00+09:00`);
    expect((await a('/api/kamo/cup/prep', { training: 'run', food: 'pan', tactic: 'senko' })).status).toBe(400);
    const m = (await (await a('/api/kamo/cup')).json()) as {
      kind: string;
      planned: boolean;
      heat: number | null;
      heatName: string;
      field: { me: boolean; owner: string; places: number[] }[];
    };
    expect([m.kind, m.planned, m.heat, m.heatName]).toEqual(['cup', true, 0, '本戦']);
    expect(m.field).toHaveLength(CUP_MAX);
    // 足した4羽は前の夜の記録がないので、名物のカモと CPU（今日の着順がない）
    expect(m.field.filter((e) => e.places.length > 0)).toHaveLength(6);
    expect(m.field.filter((e) => e.me)).toHaveLength(1);
    const before = (await (await viewer('/api/kamo/final')).json()) as { kind: string; entries: unknown[]; closed: boolean; heatName: string; open: boolean };
    expect([before.kind, before.entries.length, before.closed, before.heatName, before.open]).toEqual(['cup', CUP_MAX, false, '本戦', true]);
    expect((await viewer('/api/kamo/final/bet', { date: WEEK, lane: CUP_MAX + 1 })).status).toBe(400);
    expect((await viewer('/api/kamo/final/bet', { date: WEEK, lane: 3 })).status).toBe(200);
    // 21時を過ぎて開く: 走らせて残す。今日の卵は、G1 の1戦で引退（勝てば優勝）
    s.clock.set(`${WEEK}T21:05:00+09:00`);
    const heads: string[] = [];
    for (const p of ps) {
      const v = (await (await browser(s.app, p.pid)('/api/kamo/season')).json()) as Season;
      expect(v.turns).toHaveLength(6);
      const last = v.turns[5]!;
      expect(last.cup).toBeGreaterThan(0);
      if (p === ps[0]) expect([last.training, last.food, last.tactic]).toEqual(['swim', 'sakana', 'sashi']);
      const c = replay(p.key, v);
      expect(c.races).toHaveLength(6);
      expect(c.races[5]!.cup).toBe(0);
      expect(c.stage).toBe('retired');
      expect(v.finished).toBe(true);
      heads.push(careerHead(c));
    }
    // 1組なので、優勝は多くて1羽（本戦の1着 = KAMO CUP 優勝。足した名物のカモが1着なら、その夜は人の優勝なし。D150）。ほかは G1 の着順（3着以内だけ）か、重賞の勝ちか「G1 出走」（D423）
    const heat = await s.ctx.db.get<{ players: string; places: string }>('SELECT players, places FROM kamo_cup_heat WHERE date = ? AND heat = 0', WEEK);
    const humanWon = (JSON.parse(heat!.players) as (string | null)[])[(JSON.parse(heat!.places) as number[])[0]!] !== null;
    expect(heads.filter((h) => h === 'KAMO CUP 優勝')).toHaveLength(humanWon ? 1 : 0);
    expect(heads.filter((h) => /^(G1 ([1-3]着|出走)|G[23] 勝ち)$/.test(h))).toHaveLength(humanWon ? 5 : 6);
    // レーティングは人のカモのあいだだけで動く（足した4羽は数えない）
    const rated = await s.ctx.db.all<{ rating: number }>('SELECT rating FROM kamo_rating');
    expect(rated).toHaveLength(6);
    const again = (await (await browser(s.app, ps[1]!.pid)('/api/kamo/season')).json()) as Season;
    expect(again.turns.filter((t) => t.cup)).toHaveLength(1);
    const after = (await (await viewer('/api/kamo/final')).json()) as {
      closed: boolean;
      race: { field: { lane: number }[]; order: number[] } | null;
      winnerLane: number;
    };
    expect(after.closed).toBe(true);
    expect(after.winnerLane).toBe(after.race!.field[after.race!.order[0]!]!.lane);
    await viewer('/api/kamo/wallet');
    const log = await s.ctx.db.get<{ amount: number }>(
      "SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'final' AND ref = ?",
      'f'.repeat(32),
      WEEK,
    );
    expect(Number(log!.amount) > 0).toBe(after.winnerLane === 3);
  });

  it('人が足りない夜（2人）は、名物のカモで8羽にそろえた G1 メインレース。出走表のあとに G1 へ上がったカモは、その場で CPU の G1', async () => {
    const s = setup();
    const ps = await findPlayers(3, 5);
    await raceUp(s, ps.slice(0, 2));
    s.clock.set(`${WEEK}T20:35:00+09:00`);
    const sat = (await (await browser(s.app, ps[0]!.pid)('/api/kamo/final')).json()) as { kind: string; entries: { owner: string }[]; heatName: string };
    expect(sat.kind).toBe('main');
    expect(sat.heatName).toBe('メインレース');
    expect(sat.entries).toHaveLength(MAIN_SIZE);
    expect(sat.entries.filter((e) => e.owner === '')).toHaveLength(MAIN_SIZE - 2);
    // 出走表のあと（20時40分）に G1 へ上がった3人目は、夜を待たずに走れる
    s.clock.set(`${WEEK}T20:40:00+09:00`);
    const late = browser(s.app, ps[2]!.pid);
    await late('/api/kamo/season');
    for (const t of ps[2]!.turns) await late('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: t });
    const lv = (await (await late('/api/kamo/season')).json()) as Season & { g1Wait: boolean };
    expect(lv.g1Wait).toBe(false);
    expect(lv.todayFree).toBe(true);
    s.clock.set(`${WEEK}T21:05:00+09:00`);
    for (const p of ps.slice(0, 2)) {
      const v = (await (await browser(s.app, p.pid)('/api/kamo/season')).json()) as Season;
      const c = replay(p.key, v);
      expect(c.races).toHaveLength(6);
      expect(c.races[5]!.cup).toBeUndefined();
      expect(c.races[5]!.title).toBe(-1);
      expect(c.stage).toBe('retired');
      if (c.endReason === 'kanso') expect(careerHead(c)).toBe('G1 優勝');
    }
    expect(await s.ctx.db.all('SELECT * FROM kamo_rating')).toHaveLength(0);
  });
});
