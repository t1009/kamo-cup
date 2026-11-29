/**
 * 予想をどこでも（D217）のサーバーのテスト。持ち主の「pt の予想は21時の回だけ。どうにかなりませんか」「着せ替えはレースにも反映させたい」。
 * - 毎時の予想レース: 毎時0分に10羽。発走までに1人1羽（出し直すと置きかわる）。発走のあとは受け付けない。的中は 20pt × 倍率（1回だけ）。21時はない。
 * - 昼の KAMO CUP（SG）: 組が決まってから発走まで予想できる。的中は 100pt × 倍率。夜21時の予想は前のまま 100pt × 倍率。
 * - 着せ替え: ゴースト・KAMO CUP の出走表には持ち主のかぶりものの見た目が入り、図鑑（kamo_seen）には生まれつきの見た目だけが入る。
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { credit } from '../src/server/kamowallet.ts';
import { makeCtx } from './helpers.ts';
import { CUP_PICK_PT, HOURLY_PICK_PT, HOURLY_SIZE, SG_SIZE, sgQualified } from '../src/core/duckcup.ts';
import { dressedLook, lookParts, newCareer, raceOptions, type Career, type Entrant, type Rival } from '../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

/** 版2の日（今日の卵の日付）。 */
// 11-22（版2）の決まりで確かめる（版3の 11-23 からは、21時の回と昼の KAMO CUP（SG）がない。D227）
const DAY = '2026-11-21';
const PREP = { training: 'swim', food: 'sakana', tactic: 'sashi' } as const;

/** テスト用のサーバー（時計を動かせる。day の at 時から）。 */
function setup(at = '10:20', day = DAY) {
  const { ctx, clock } = makeCtx(`${day}T${at}:00+09:00`);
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

/** 予想の画面の1レース（src/server/kamopick.ts の PickRaceView）。 */
interface PickRace {
  race: string;
  kind: 'hourly' | 'sg';
  startAt: string;
  closed: boolean;
  base: number;
  entries: { lane: number; name: string; look: number; owner: string; me: boolean }[];
  counts: number[];
  odds: number[];
  mine: number | null;
  result: { field: Entrant[]; seed: number; order: number[]; winnerLane: number } | null;
  payout: number | null;
}
/** 予想の画面（src/server/kamopick.ts の PredictHub）。 */
interface Hub {
  next: PickRace;
  last: PickRace | null;
  cups: PickRace[];
  night: { startAt: string; open: boolean; closed: boolean; mine: number | null; payout: number | null };
}

/** 試験のプレイヤーの番号（n 番目）。 */
const pidN = (n: number) => (0xb0000 + n).toString(16).padStart(32, '0');
/** 予想の画面を開く。 */
const hubOf = async (s: S, pid: string) => (await (await browser(s, pid)('/api/kamo/predict')).json()) as Hub;
/** 1羽を予想する。 */
const pick = (s: S, pid: string, race: string, lane: number) => browser(s, pid)('/api/kamo/predict/pick', { race, lane });
/** 手もちの pt（財布を開くと、的中も足される）。 */
const ptOf = async (s: S, pid: string) => ((await (await browser(s, pid)('/api/kamo/wallet')).json()) as { pt: number }).pt;

describe('毎時の予想レース（D217）', () => {
  it('次のレースは次の0分。10羽の出走表。発走までは1人1羽（出し直すと置きかわる）。まだ開いていないレースには予想できない', async () => {
    const s = setup('10:20');
    const a = pidN(1);
    const h = await hubOf(s, a);
    expect(h.next.race).toBe(`h:${DAY}:11`);
    expect(Date.parse(h.next.startAt)).toBe(Date.parse(`${DAY}T11:00:00+09:00`));
    expect([h.next.kind, h.next.closed, h.next.base, h.next.mine]).toEqual(['hourly', false, HOURLY_PICK_PT, null]);
    expect(h.next.entries).toHaveLength(HOURLY_SIZE);
    expect(h.next.result).toBeNull();
    expect((await pick(s, a, h.next.race, 3)).status).toBe(200);
    expect((await hubOf(s, a)).next.mine).toBe(3);
    // 出し直すと置きかわる（1レースに1つ）
    const again = (await (await pick(s, a, h.next.race, 5)).json()) as Hub;
    expect(again.next.mine).toBe(5);
    expect(again.next.counts.reduce((x, y) => x + y, 0)).toBe(1);
    expect(await s.ctx.db.all('SELECT * FROM kamo_pick WHERE player_id = ?', a)).toHaveLength(1);
    // 次の次（12時）のレースは、まだ予想できない。枠の番号がおかしいのもだめ
    expect((await pick(s, a, `h:${DAY}:12`, 1)).status).toBe(400);
    expect((await pick(s, a, h.next.race, 11)).status).toBe(400);
    expect((await pick(s, a, 'x', 1)).status).toBe(400);
    // 出走表は、開き直しても変わらない
    expect((await hubOf(s, pidN(2))).next.entries).toEqual(h.next.entries.map((e) => ({ ...e, me: false })));
  });

  it('発走のあとは予想できない。結果が出て、当てた人だけに 20pt × 倍率。何度開いても1回だけ', async () => {
    const s = setup('10:20');
    const race = `h:${DAY}:11`;
    const ps = Array.from({ length: HOURLY_SIZE }, (_, i) => pidN(10 + i));
    for (const [i, p] of ps.entries()) expect((await pick(s, p, race, i + 1)).status).toBe(200);
    s.clock.set(`${DAY}T11:01:00+09:00`);
    expect((await pick(s, ps[0]!, race, 2)).status).toBe(400);
    const h = await hubOf(s, ps[0]!);
    expect(h.next.race).toBe(`h:${DAY}:12`);
    const last = h.last!;
    expect(last.race).toBe(race);
    expect(last.closed).toBe(true);
    expect(last.result).not.toBeNull();
    const win = last.result!.winnerLane;
    expect(last.result!.field[last.result!.order[0]!]!.lane).toBe(win);
    for (const [i, p] of ps.entries()) {
      const want = i + 1 === win ? Math.floor(HOURLY_PICK_PT * last.odds[win - 1]!) : 0;
      expect(await ptOf(s, p)).toBe(want);
      expect((await hubOf(s, p)).last!.payout).toBe(want);
    }
    // もう一度開いても増えない
    for (const p of ps) await hubOf(s, p);
    expect(await ptOf(s, ps[win - 1]!)).toBe(Math.floor(HOURLY_PICK_PT * last.odds[win - 1]!));
    expect(await s.ctx.db.all("SELECT * FROM kamo_pt_log WHERE kind = 'pick'")).toHaveLength(HOURLY_SIZE);
  });

  it('21時は夜の KAMO CUP なので、毎時のレースはない（20時のあとは22時）', async () => {
    const s = setup('19:30');
    expect((await hubOf(s, pidN(30))).next.race).toBe(`h:${DAY}:20`);
    s.clock.set(`${DAY}T20:10:00+09:00`);
    const h = await hubOf(s, pidN(30));
    expect(h.next.race).toBe(`h:${DAY}:22`);
    expect((await pick(s, pidN(30), `h:${DAY}:22`, 1)).status).toBe(200);
    expect((await pick(s, pidN(30), `h:${DAY}:21`, 1)).status).toBe(400);
    // 23時のあとは、次の日の0時
    s.clock.set(`${DAY}T23:30:00+09:00`);
    expect((await hubOf(s, pidN(30))).next.race).toBe('h:2026-11-22:00');
  });

  it('夜21時の予想は前のまま 100pt × 倍率', async () => {
    const s = setup('20:35');
    const ps = Array.from({ length: 6 }, (_, i) => pidN(40 + i));
    for (const [i, p] of ps.entries()) expect((await browser(s, p)('/api/kamo/final/bet', { date: DAY, lane: i + 1 })).status).toBe(200);
    expect((await hubOf(s, ps[0]!)).night).toMatchObject({ open: true, closed: false, mine: 1 });
    s.clock.set(`${DAY}T21:05:00+09:00`);
    const f = (await (await browser(s, ps[0]!)('/api/kamo/final')).json()) as { winnerLane: number; odds: number[] };
    for (const [i, p] of ps.entries()) expect(await ptOf(s, p)).toBe(i + 1 === f.winnerLane ? Math.floor(CUP_PICK_PT * f.odds[i]!) : 0);
    expect((await hubOf(s, ps[f.winnerLane - 1]!)).night.payout).toBe(Math.floor(CUP_PICK_PT * f.odds[f.winnerLane - 1]!));
  });
});

// ---------------------------------------------------------------- 昼の KAMO CUP（SG）と着せ替え

interface Player {
  pid: string;
  key: string;
  turns: TurnChoice[];
}

/** 読みきった選び方。G1 クラスでは G1 の札を選ぶ（G1 を勝つカモを探す）。 */
function choose(c: Career, key: string): TurnChoice {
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

/** G1 を勝って KAMO CUP（SG）に出られるカモを n 羽探す。 */
async function findQualified(n: number): Promise<Player[]> {
  const q: Player[] = [];
  for (let i = 1; q.length < n && i < 6000; i++) {
    const pid = (0x5a000 + i).toString(16).padStart(32, '0');
    const key = await kamoKey('salt', pid);
    let c: Career = { ...newCareer(DAY, key), name: 'ガー子' };
    const turns: TurnChoice[] = [];
    while (!sgQualified(c) && c.stage !== 'retired' && turns.length < 16) {
      const t = choose(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho' && sgQualified(c)) q.push({ pid, key, turns });
  }
  expect(q).toHaveLength(n);
  return q;
}

let qualified: Player[];
beforeAll(async () => {
  qualified = await findQualified(SG_SIZE);
});

describe('昼の KAMO CUP（SG）の予想と、着せ替えをレースにも（D217）', () => {
  it('組が決まってから発走まで予想できる。的中は 100pt × 倍率。出走表とゴーストは持ち主のかぶりもの、図鑑は生まれつきの見た目', async () => {
    const s = setup('10:00');
    const ps = qualified;
    // 1人目は王冠（5番）をかぶってから走る
    const dressed = ps[0]!;
    await browser(s, dressed.pid)('/api/kamo/season');
    await credit(s.ctx, dressed.pid, 'test', '1', 1000);
    expect((await browser(s, dressed.pid)('/api/kamo/shop/buy', { id: 'hat5' })).status).toBe(200);
    const born = newCareer(DAY, dressed.key).look;
    for (const p of ps) {
      const b = browser(s, p.pid);
      await b('/api/kamo/season');
      for (const t of p.turns) {
        expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
        expect((await b('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: t })).status).toBe(200);
      }
    }
    // ゴースト（ほかの人の相手）は、かぶりものをかぶった見た目
    const ghosts = await s.ctx.db.all<{ rival: string }>('SELECT rival FROM kamo_ghost WHERE owner_player_id = ?', dressed.pid);
    expect(ghosts.length).toBeGreaterThan(0);
    for (const g of ghosts) expect((JSON.parse(g.rival) as Rival).look).toBe(dressedLook(born, 5));
    // 組が決まる前は、昼の KAMO CUP の予想はない
    s.clock.set(`${DAY}T12:00:00+09:00`);
    for (const p of ps.slice(0, -1)) expect((await browser(s, p.pid)('/api/kamo/cup/enter', PREP)).status).toBe(200);
    const viewers = Array.from({ length: SG_SIZE }, (_, i) => pidN(60 + i));
    expect((await hubOf(s, viewers[0]!)).cups).toHaveLength(0);
    expect((await browser(s, ps[SG_SIZE - 1]!.pid)('/api/kamo/cup/enter', PREP)).status).toBe(200);
    const h = await hubOf(s, viewers[0]!);
    expect(h.cups).toHaveLength(1);
    const cup = h.cups[0]!;
    expect([cup.kind, cup.closed, cup.base, cup.entries.length]).toEqual(['sg', false, CUP_PICK_PT, SG_SIZE]);
    expect(cup.race).toMatch(/^sg:\d+$/);
    // 出走表のかぶりもの
    const de = cup.entries.find((e) => e.owner && lookParts(e.look).hat === 5 && e.look >= 1000);
    expect(de).toBeDefined();
    for (const [i, v] of viewers.entries()) expect((await pick(s, v, cup.race, i + 1)).status).toBe(200);
    // 発走のあとは受け付けない。走らせた組の出走表もかぶりもの、的中は 100pt × 倍率
    s.clock.set(`${DAY}T12:16:00+09:00`);
    expect((await pick(s, viewers[0]!, cup.race, 2)).status).toBe(400);
    const after = (await hubOf(s, viewers[0]!)).cups[0]!;
    expect(after.closed).toBe(true);
    const win = after.result!.winnerLane;
    expect(after.result!.field.some((e) => e.look === dressedLook(born, 5))).toBe(true);
    for (const [i, v] of viewers.entries()) expect(await ptOf(s, v)).toBe(i + 1 === win ? Math.floor(CUP_PICK_PT * after.odds[win - 1]!) : 0);
    const heat = await s.ctx.db.get<{ field: string }>("SELECT field FROM kamo_cup_heat WHERE kind = 'sg'");
    expect((JSON.parse(heat!.field) as Entrant[]).some((e) => e.look === dressedLook(born, 5))).toBe(true);
    // 図鑑（一緒に走った見た目）は生まれつきの番号だけ。かぶった1羽も、生まれつきの番号で数える
    expect(await s.ctx.db.all('SELECT * FROM kamo_seen WHERE look >= 1000')).toEqual([]);
    const seen = await s.ctx.db.all<{ player_id: string }>('SELECT player_id FROM kamo_seen WHERE look = ?', born);
    expect(seen.length).toBeGreaterThanOrEqual(SG_SIZE);
  });
});

describe('21時の回がない日（版3。D227・D348）', () => {
  it('21時の予想（/api/kamo/final/bet）は、20時30分を過ぎても受け付けない（入口は画面にないが、API に直接送れていた）', async () => {
    const night = '2026-11-30';
    const r = await browser(setup('20:40', night), pidN(900))('/api/kamo/final/bet', { date: night, lane: 1 });
    expect(r.status).toBe(400);
  });
});
