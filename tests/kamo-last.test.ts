/**
 * 毎晩21時15分のファイナルレース（D130）のテスト。未勝利のカモだけが申し込める・申し込むと今日の1戦がファイナルレース・
 * 締切で出走表が決まる（人が足りない組は埋める）・21時15分に走らせてシーズンに残す・画面と同じに再現できる・1着なら L をとばして重賞へ。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { LAST_SIZE, LAST_TITLE, formNote, lastOption, planLast } from '../src/core/duckcup.ts';
import { newCareer, raceTitle, type Career, type Rival } from '../src/core/duckrace.ts';
import { careerTag, playTurn, prepareTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 60_000 });

const WEEK = '2026-11-09';
/** 今週の初めから k 日目の日付。 */
const day = (k: number) => new Date(Date.parse(`${WEEK}T00:00:00Z`) + k * 86400e3).toISOString().slice(0, 10);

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

/** pid のプレイヤーのブラウザのふり。GET か POST を送る。 */
function browser(app: ReturnType<typeof setup>['app'], pid: string) {
  const cookie = `kc_pid=${pid}`;
  return async (path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

const FIRST: TurnChoice = { option: 0, training: 'rest', food: 'pan' };

/** 1戦目に負けて未勝利のままのプレイヤー（maiden）か、勝って L に上がったプレイヤー（winner）を探す。 */
async function findPlayer(want: 'maiden' | 'winner', from: number): Promise<{ pid: string; key: string }> {
  for (let i = from; i < from + 400; i++) {
    const pid = i.toString(16).padStart(32, '0');
    const key = await kamoKey('salt', pid);
    const c = playTurn({ ...newCareer(WEEK, key), name: 'ガー子' }, key, FIRST).career;
    if ((c.stage === 'maiden') === (want === 'maiden')) return { pid, key };
  }
  throw new Error('見つかりません');
}

interface Season {
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  cups: Record<string, FixedRace>;
  todayFree: boolean;
  lastEntry: boolean;
  slots: { slot: number; how: string }[];
  races: number;
}
interface LastMine {
  canEnter: boolean;
  why: string | null;
  entered: boolean;
  entrants: number;
  closed: boolean;
  settled: boolean;
  heats: number;
  heat: number | null;
  heatName: string | null;
  field: { lane: number; me: boolean; owner: string }[];
}

describe('ファイナルレースの決まり（D130）', () => {
  it('短評（D141）: 前走の着順と、いちばん速かった区間', () => {
    expect(formNote([])).toBe('');
    expect(formNote([{ place: 3, clues: { sectionRanks: [2, 1, 0] } }])).toBe('前走 3着・水の区間1番');
    expect(formNote([{ place: 1, clues: { sectionRanks: [1, 3, 1] } }])).toBe('前走 1着・陸の区間1番');
    expect(formNote([{ place: 5 }])).toBe('前走 5着');
  });

  it('組は6羽まで、できるだけ同じ頭数。日付で決まり、同じ人は2回入らない', () => {
    const ps = Array.from({ length: 13 }, (_, i) => `p${i}`);
    const h = planLast('2026-11-10', ps);
    expect(h.map((x) => x.length)).toEqual([5, 4, 4]);
    expect(new Set(h.flat()).size).toBe(13);
    expect(planLast('2026-11-10', [...ps].reverse())).toEqual(h);
    expect(planLast('2026-11-10', [])).toEqual([]);
    expect(planLast('2026-11-10', ps.slice(0, 6))).toHaveLength(1);
    expect(planLast('2026-11-10', ps.slice(0, 7)).map((x) => x.length)).toEqual([4, 3]);
  });

  it('1着なら L をとばして重賞へ（いつもの未勝利戦の1着は L）。引退カードのひとことは「ファイナルで一発逆転」', () => {
    const key = 'k-last';
    const c: Career = { ...newCareer(WEEK, key), name: 'ガー子' };
    const me = prepareTurn(c, key, FIRST).field.find((e) => e.isPlayer)!;
    const { course, weather } = lastOption(day(1));
    const solo: FixedRace = { field: [{ ...me, isPlayer: false, lane: 1 }], me: 0, seed: 1, course, weather };
    const won = playTurn(c, key, FIRST, false, [], { ...solo, title: LAST_TITLE }).career;
    expect(won.stage).toBe('junkessho');
    expect(won.races[0]!.title).toBe(LAST_TITLE);
    expect(raceTitle(won.races[0]!.stage, won.races[0]!.title)).toBe('ファイナルレース');
    expect(careerTag(won.races, won.endReason)).toBe('ファイナルで一発逆転');
    expect(playTurn(c, key, FIRST, false, [], solo).career.stage).toBe('yosen');
  });
});

describe('ファイナルレース（D130）', () => {
  it('申し込み → 今日の1戦は止まる → やめられる → 締切で出走表 → 21時15分に走ってシーズンに残る', async () => {
    const s = setup();
    const a = await findPlayer('maiden', 1);
    const w = await findPlayer('winner', 1);
    const A = browser(s.app, a.pid);
    const W = browser(s.app, w.pid);
    // 月曜: 2人とも1戦目
    for (const b of [A, W]) {
      await b('/api/kamo/season');
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: FIRST })).status).toBe(200);
    }
    // 今日の卵（D147）: 1戦走ったあとでも、未勝利のうちは同じ日の夜のファイナルレースに申し込める
    s.clock.set(`${WEEK}T10:00:00+09:00`);
    const m0 = (await (await A('/api/kamo/last')).json()) as LastMine;
    expect(m0.canEnter).toBe(true);
    // L に上がったカモ・まだ卵を割っていない人は申し込めない
    const wm = (await (await W('/api/kamo/last')).json()) as LastMine;
    expect(wm.canEnter).toBe(false);
    expect(wm.why).toMatch(/未勝利/);
    expect((await W('/api/kamo/last/entry', { training: 'run', food: 'pan' })).status).toBe(400);
    const nobody = browser(s.app, 'f'.repeat(32));
    expect((await nobody('/api/kamo/last/entry', { training: 'run', food: 'pan' })).status).toBe(400);
    expect((await A('/api/kamo/last/entry', { training: 'nope', food: 'pan' })).status).toBe(400);
    // 申し込む → 今日の1戦は走れない
    const m1 = (await (await A('/api/kamo/last/entry', { training: 'run', food: 'pan' })).json()) as LastMine;
    expect(m1.entered).toBe(true);
    expect(m1.entrants).toBe(1);
    let v = (await (await A('/api/kamo/season')).json()) as Season;
    expect(v.todayFree).toBe(false);
    expect(v.lastEntry).toBe(true);
    expect((await A('/api/kamo/season/slot', { kind: 'free' })).status).toBe(400);
    // やめる → 走れる。もう一度申し込む（調教を変える）
    await A('/api/kamo/last/cancel', {});
    v = (await (await A('/api/kamo/season')).json()) as Season;
    expect(v.todayFree).toBe(true);
    await A('/api/kamo/last/entry', { training: 'swim', food: 'sakana' });
    // 20時55分: 締切。出走表は6羽（人が足りない分は CPU）。あとから申し込めない・やめられない
    s.clock.set(`${WEEK}T20:55:00+09:00`);
    const m2 = (await (await A('/api/kamo/last')).json()) as LastMine;
    expect(m2.closed).toBe(true);
    expect(m2.heats).toBe(1);
    expect(m2.heatName).toBe('ファイナルレース');
    expect(m2.field).toHaveLength(LAST_SIZE);
    expect(m2.field.filter((e) => e.me)).toHaveLength(1);
    // 短評（D141）: 人のカモは前走の着順と区間
    expect((m2.field.find((e) => e.me) as { note?: string }).note).toMatch(/^前走 [0-9]+着/);
    expect((await A('/api/kamo/last/cancel', {})).status).toBe(400);
    // 21時10分: まだ走らない
    s.clock.set(`${WEEK}T21:10:00+09:00`);
    v = (await (await A('/api/kamo/season')).json()) as Season;
    expect(v.races).toBe(1);
    // 21時20分: 走らせて、シーズンに2戦目として残る（枠は last）
    s.clock.set(`${WEEK}T21:20:00+09:00`);
    v = (await (await A('/api/kamo/season')).json()) as Season;
    expect(v.races).toBe(2);
    expect(v.lastEntry).toBe(false);
    // 今日の卵（D147）: 1日の枠はなくなった
    const t = v.turns[1]!;
    expect(t.cup).toBeGreaterThan(0);
    expect(t.training).toBe('swim');
    const fixed = v.cups[String(t.cup)]!;
    expect(fixed.title).toBe(LAST_TITLE);
    expect(fixed.field).toHaveLength(LAST_SIZE);
    // 画面と同じ手順で再現すると、サーバーのクラスと同じ
    let c: Career = { ...newCareer(WEEK, a.key), name: 'ガー子' };
    for (const x of v.turns)
      c = playTurn(c, a.key, x, false, x.match ? (v.matches[String(x.match)] ?? []) : [], x.cup ? v.cups[String(x.cup)] : undefined).career;
    expect(c.races[1]!.title).toBe(LAST_TITLE);
    const row = await s.ctx.db.get<{ stage: string }>('SELECT stage FROM kamo_season WHERE player_id = ? AND week = ?', a.pid, WEEK);
    expect(row!.stage).toBe(c.stage);
    expect(c.stage).toBe(c.races[1]!.place === 1 ? 'junkessho' : 'maiden');
    // もう一度読んでも二重にならない
    v = (await (await A('/api/kamo/season')).json()) as Season;
    expect(v.races).toBe(2);
    // 次の日は、またいつもどおり走れる
    s.clock.set(`${day(2)}T10:00:00+09:00`);
    v = (await (await A('/api/kamo/season')).json()) as Season;
    expect(v.todayFree).toBe(true);
  });

  it('だれも見に来なかった夜も、次の日に開いたときに走らせる', async () => {
    const s = setup();
    const a = await findPlayer('maiden', 50);
    const A = browser(s.app, a.pid);
    await A('/api/kamo/season');
    await A('/api/kamo/season/slot', { kind: 'free' });
    await A('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: FIRST });
    s.clock.set(`${WEEK}T12:00:00+09:00`);
    expect((await A('/api/kamo/last/entry', { training: 'fly', food: 'aona' })).status).toBe(200);
    // 次の日に開くと、前の夜のファイナルレースが走っていて、前の日のカモ（last）に2戦目として残っている
    s.clock.set(`${day(1)}T08:00:00+09:00`);
    const v = (await (await A('/api/kamo/season')).json()) as Season & { last: { turns: TurnChoice[] } | null };
    expect(v.last?.turns).toHaveLength(2);
  });

  it('予想（D131）: 申し込みのない夜も6羽のファイナルレースがある。20時30分から21時15分まで1人1つ、当たれば倍率ぶんの pt', async () => {
    const s = setup();
    const V = browser(s.app, 'e'.repeat(32));
    s.clock.set(`${day(2)}T20:00:00+09:00`);
    // 出走表が決まる前は予想できない
    let r = (await (await V('/api/kamo/last/race')).json()) as { open: boolean; entries: unknown[] };
    expect(r.open).toBe(false);
    expect((await V('/api/kamo/last/bet', { date: day(2), lane: 1 })).status).toBe(400);
    // 20時55分: 申し込みが0羽でも、6羽の出走表
    s.clock.set(`${day(2)}T20:55:00+09:00`);
    const open = (await (await V('/api/kamo/last/race')).json()) as {
      open: boolean;
      entrants: number;
      entries: { lane: number }[];
      counts: number[];
      heatName: string;
    };
    expect(open.open).toBe(true);
    expect(open.entrants).toBe(0);
    expect(open.entries).toHaveLength(LAST_SIZE);
    expect(open.heatName).toBe('ファイナルレース');
    expect((await V('/api/kamo/last/bet', { date: day(2), lane: 7 })).status).toBe(400);
    const bet = (await (await V('/api/kamo/last/bet', { date: day(2), lane: 3 })).json()) as { mine: number; counts: number[] };
    expect(bet.mine).toBe(3);
    expect(bet.counts[2]).toBe(1);
    // 21時15分を過ぎたら締切。結果が出て、当たっていれば pt
    s.clock.set(`${day(2)}T21:16:00+09:00`);
    expect((await V('/api/kamo/last/bet', { date: day(2), lane: 2 })).status).toBe(400);
    r = (await (await V('/api/kamo/last/race')).json()) as { open: boolean; entries: unknown[] };
    const done = r as unknown as { closed: boolean; race: { field: unknown[]; order: number[] } | null; winnerLane: number | null; odds: number[] };
    expect(done.closed).toBe(true);
    expect(done.race?.field).toHaveLength(LAST_SIZE);
    expect(done.winnerLane).not.toBeNull();
    await V('/api/kamo/wallet');
    const log = await s.ctx.db.get<{ amount: number }>(
      "SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'last' AND ref = ?",
      'e'.repeat(32),
      day(2),
    );
    expect(log!.amount).toBe(done.winnerLane === 3 ? Math.floor(100 * done.odds[2]!) : 0);
    // 二重に足さない
    await V('/api/kamo/wallet');
    const n = await s.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_pt_log WHERE player_id = ? AND kind = 'last'", 'e'.repeat(32));
    expect(n!.n).toBe(1);
  });
  it('セルフレビュー（D135）: 1人の記録が再現できなくても、ほかの人の画面と夜のレースは止まらない。締切の直前の申し込み・やめるは断る', async () => {
    const s = setup();
    const a = await findPlayer('maiden', 120);
    const b = await findPlayer('maiden', a.pid === '' ? 0 : parseInt(a.pid, 16) + 1);
    const A = browser(s.app, a.pid);
    const B = browser(s.app, b.pid);
    for (const x of [A, B]) {
      await x('/api/kamo/season');
      await x('/api/kamo/season/slot', { kind: 'free' });
      await x('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: FIRST });
    }
    s.clock.set(`${WEEK}T12:00:00+09:00`);
    expect((await A('/api/kamo/last/entry', { training: 'run', food: 'pan' })).status).toBe(200);
    expect((await B('/api/kamo/last/entry', { training: 'swim', food: 'pan' })).status).toBe(200);
    // A の記録が再現できなくなった（名前に描けない文字）
    await s.ctx.db.run("UPDATE kamo_season SET name = 'ガー子龘' WHERE player_id = ? AND week = ?", a.pid, WEEK);
    // 出走表が先に決まったあとの、締切の直前の申し込み・やめるは断る（出走表の行を先に作って、同じ時に来たのをまねる）
    const c = await findPlayer('maiden', parseInt(b.pid, 16) + 1);
    const C = browser(s.app, c.pid);
    await C('/api/kamo/season');
    await C('/api/kamo/season/slot', { kind: 'free' });
    await C('/api/kamo/season/turn', { week: WEEK, name: 'ガー子', turn: FIRST });
    s.clock.set(`${WEEK}T20:29:00+09:00`);
    await s.ctx.db.run(
      "INSERT INTO kamo_last_night (date, heats, fill, state, created_at) VALUES (?, '[[]]', '[]', 'open', ?)",
      WEEK,
      new Date().toISOString(),
    );
    expect((await C('/api/kamo/last/entry', { training: 'run', food: 'pan' })).status).toBe(400);
    expect((await B('/api/kamo/last/cancel', {})).status).toBe(400);
    await s.ctx.db.run('DELETE FROM kamo_last_night WHERE date = ?', WEEK);
    // 21時20分: B の画面はふつうに開け、B のファイナルレースは走っている
    s.clock.set(`${WEEK}T21:20:00+09:00`);
    const res = await B('/api/kamo/season');
    expect(res.status).toBe(200);
    expect(((await res.json()) as Season).races).toBe(2);
    expect((await A('/api/kamo/me')).status).toBe(200);
  });
});
