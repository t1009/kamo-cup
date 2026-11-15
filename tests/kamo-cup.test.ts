/**
 * 毎晩21時の KAMO CUP（D125）のテスト。組の分け方・レーティング・出走表・締切・21時の一斉発走・記録・予想・人が足りない夜の G1。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { CUP_MIN, MAIN_SIZE, eloUpdate, planNight } from '../src/core/duckcup.ts';
import { newCareer, raceOptions, type Career, type Rival } from '../src/core/duckrace.ts';
import { careerHead, playTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 60_000 });

const WEEK = '2026-11-09';
const day = (k: number) => new Date(Date.parse(`${WEEK}T00:00:00Z`) + k * 86400e3).toISOString().slice(0, 10);

function setup() {
  const { ctx, clock } = makeCtx(`${WEEK}T10:00:00+09:00`);
  const app = createApp({
    ctx, adminToken: 'x', salt: 'salt', publicOrigin: 'https://kamo.example',
    deflate: async (raw) => new Uint8Array(deflateSync(raw)),
    duckHtml: async () => '<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>',
    getIp: () => '203.0.113.5', rateLimitPerMin: 10_000,
  });
  return { app, ctx, clock };
}

/** そのプレイヤー（番号を決めた cookie）の端末。 */
function browser(app: ReturnType<typeof setup>['app'], pid: string) {
  const cookie = `kc_pid=${pid}`;
  return async (path: string, body?: unknown) => app.request(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** 読みきった選び方（本当の能力から、合うレース・いちばん長い区間の調教・好物・先行）。G1 に早く届くカモを探すのに使う。 */
function pick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) => opts[k]!.course.segments.reduce((s, g) => s + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

/** ちょうど at 戦目（1から）で G1 に上がるプレイヤーの番号を n 人さがす。 */
async function findPlayers(n: number, at: number): Promise<Array<{ pid: string; key: string; turns: TurnChoice[] }>> {
  const out: Array<{ pid: string; key: string; turns: TurnChoice[] }> = [];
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

/** 月曜から1日1戦ずつ走らせる（at 戦目まで）。 */
async function raceUp(s: ReturnType<typeof setup>, ps: Array<{ pid: string; turns: TurnChoice[] }>): Promise<void> {
  const days = Math.max(...ps.map((p) => p.turns.length));
  for (let k = 0; k < days; k++) {
    s.clock.set(`${day(k)}T10:00:00+09:00`);
    for (const p of ps) {
      const b = browser(s.app, p.pid);
      await b('/api/kamo/season');
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: p.turns[k] })).status).toBe(200);
    }
  }
}

type Season = { turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace>; slots: Array<{ slot: number; how: string }>; finished: boolean; todayFree: boolean };

/** サーバーのシーズンから、画面と同じようにカモを作りなおす。 */
function replay(key: string, v: Season): Career {
  let c: Career = { ...newCareer(WEEK, key), name: 'ガー子' };
  for (const t of v.turns) c = playTurn(c, key, t, false, t.match ? v.matches[String(t.match)] ?? [] : [], t.cup ? v.cups[String(t.cup)] : undefined).career;
  return c;
}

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

  it('6人が金曜に G1 へ: 土曜の夜は6羽の KAMO CUP 本戦。締切まで決められ、21時を過ぎて開くと全員のシーズンに1戦として残る', async () => {
    const s = setup();
    const ps = await findPlayers(6, 5);
    await raceUp(s, ps);
    // 土曜の朝: 出走表が決まる（6人・1組）
    s.clock.set(`${day(5)}T10:00:00+09:00`);
    const a = browser(s.app, ps[0]!.pid);
    const m = (await (await a('/api/kamo/cup')).json()) as { kind: string; heat: number | null; heatName: string; field: Array<{ lane: number; me: boolean; owner: string }>; prepClosed: boolean };
    expect(m.kind).toBe('cup');
    expect(m.heat).toBe(0);
    expect(m.heatName).toBe('本戦');
    expect(m.field).toHaveLength(6);
    expect(m.field.filter((e) => e.me)).toHaveLength(1);
    // G1 のあいだは、画面から枠を取れない・1戦を送れない
    expect((await a('/api/kamo/season/slot', { kind: 'free' })).status).toBe(400);
    expect((await a('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: { option: 0, training: 'run', food: 'pan', tactic: 'senko' } })).status).toBe(400);
    // 調教・エサ・作戦は 20時50分まで
    s.clock.set(`${day(5)}T12:00:00+09:00`);
    expect((await a('/api/kamo/cup/prep', { training: 'swim', food: 'sakana', tactic: 'sashi' })).status).toBe(200);
    s.clock.set(`${day(5)}T20:55:00+09:00`);
    expect((await a('/api/kamo/cup/prep', { training: 'run', food: 'pan', tactic: 'senko' })).status).toBe(400);
    // 出ない人は、メインレース（本戦）を予想する（枠は1〜6）
    const viewer = browser(s.app, 'f'.repeat(32));
    s.clock.set(`${day(5)}T18:00:00+09:00`);
    const before = (await (await viewer('/api/kamo/final')).json()) as { kind: string; entries: unknown[]; closed: boolean; heatName: string };
    expect([before.kind, before.entries.length, before.closed, before.heatName]).toEqual(['cup', 6, false, '本戦']);
    expect((await viewer('/api/kamo/final/bet', { date: day(5), lane: 7 })).status).toBe(400);
    expect((await viewer('/api/kamo/final/bet', { date: day(5), lane: 3 })).status).toBe(200);
    // 21時を過ぎて開く: 走らせて残す
    s.clock.set(`${day(5)}T21:05:00+09:00`);
    const heads: string[] = [];
    let winners = 0;
    for (const p of ps) {
      const v = (await (await browser(s.app, p.pid)('/api/kamo/season')).json()) as Season;
      expect(v.turns).toHaveLength(6);
      const last = v.turns[5]!;
      expect(last.cup).toBeGreaterThan(0);
      expect(v.slots.find((x) => x.slot === 5)?.how).toBe('cup');
      // 自分で決めた人はその手順、決めなかった人はおまかせ
      if (p === ps[0]) expect([last.training, last.food, last.tactic]).toEqual(['swim', 'sakana', 'sashi']);
      const c = replay(p.key, v);
      expect(c.races).toHaveLength(6);
      expect(c.races[5]!.cup).toBe(0);
      if (c.stage === 'retired') {
        winners++;
        heads.push(careerHead(c));
        expect(v.finished).toBe(true);
      } else expect(c.stage).toBe('kessho');
    }
    // 1組なので、優勝は1羽だけ（本戦の1着 = KAMO CUP 優勝）
    expect(winners).toBe(1);
    expect(heads).toEqual(['KAMO CUP 優勝']);
    // レーティングが6人分動いた
    const rated = await s.ctx.db.all<{ rating: number }>('SELECT rating FROM kamo_rating');
    expect(rated).toHaveLength(6);
    expect(rated.some((r) => Number(r.rating) > 1000)).toBe(true);
    // 二度開いても、二重に残らない
    const again = (await (await browser(s.app, ps[1]!.pid)('/api/kamo/season')).json()) as Season;
    expect(again.turns.filter((t) => t.cup)).toHaveLength(1);
    // 予想した人: 結果のレースと、的中なら pt
    const after = (await (await viewer('/api/kamo/final')).json()) as { closed: boolean; race: { field: Array<{ lane: number }>; order: number[] } | null; winnerLane: number; mine: number };
    expect(after.closed).toBe(true);
    expect(after.race!.field).toHaveLength(6);
    expect(after.winnerLane).toBe(after.race!.field[after.race!.order[0]!]!.lane);
    await viewer('/api/kamo/wallet');
    const log = await s.ctx.db.get<{ amount: number }>("SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'final' AND ref = ?", 'f'.repeat(32), day(5));
    expect(log).toBeDefined();
    expect(Number(log!.amount) > 0).toBe(after.winnerLane === 3);
    // 日曜の夜: 負けた5羽で、もう一度 KAMO CUP
    s.clock.set(`${day(6)}T10:00:00+09:00`);
    const sun = (await (await browser(s.app, ps.find((p) => p.pid !== '')!.pid)('/api/kamo/final')).json()) as { kind: string; entries: unknown[] };
    expect(sun.kind).toBe('cup');
    expect(sun.entries).toHaveLength(5);
  });

  it('人が足りない夜（2人）は、CPU で6羽にそろえた G1 メインレース。上がったその日の夜は出ない', async () => {
    const s = setup();
    const ps = await findPlayers(2, 5);
    await raceUp(s, ps);
    // 金曜（上がった日）: 今夜は出ない（出走表は朝に決まっている）
    s.clock.set(`${day(4)}T12:00:00+09:00`);
    const fri = (await (await browser(s.app, ps[0]!.pid)('/api/kamo/cup')).json()) as { heat: number | null; kind: string };
    expect(fri.heat).toBeNull();
    expect(fri.kind).toBe('final');
    // 土曜: 2人 + CPU 4羽
    s.clock.set(`${day(5)}T10:00:00+09:00`);
    const sat = (await (await browser(s.app, ps[0]!.pid)('/api/kamo/final')).json()) as { kind: string; entries: Array<{ owner: string }>; heatName: string };
    expect(sat.kind).toBe('main');
    expect(sat.heatName).toBe('メインレース');
    expect(sat.entries).toHaveLength(MAIN_SIZE);
    expect(sat.entries.filter((e) => e.owner === '')).toHaveLength(MAIN_SIZE - 2);
    s.clock.set(`${day(5)}T21:05:00+09:00`);
    for (const p of ps) {
      const v = (await (await browser(s.app, p.pid)('/api/kamo/season')).json()) as Season;
      const c = replay(p.key, v);
      expect(c.races).toHaveLength(6);
      // メインレースは KAMO CUP の名がつかない（組の番号なし・レース名はメインレース）
      expect(c.races[5]!.cup).toBeUndefined();
      expect(c.races[5]!.title).toBe(-1);
      if (c.stage === 'retired') expect(careerHead(c)).toBe('G1 優勝');
    }
    // 人が足りない夜は、レーティングを動かさない
    expect(await s.ctx.db.all('SELECT * FROM kamo_rating')).toHaveLength(0);
  });
});
