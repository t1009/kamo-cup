/**
 * 巣の卵のサーバー（決まりの版18。D396）のテスト。引退したカモが残した卵を、次の日からの1羽目の卵に使う。
 */
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { NestEgg } from '../src/core/ducknest.ts';
import { newCareer, type Career, type Lineage, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { createApp } from '../src/server/app.ts';
import { makeCtx as makeContext } from './helpers.ts';

const DAY = rulesFrom(18);
const PID = 'a'.repeat(32);
/** DAY から k 日あとの日付。 */
const day = (k: number): string => new Date(Date.parse(`${DAY}T00:00:00Z`) + k * 86_400e3).toISOString().slice(0, 10);

/** 巣のようす（GET /api/kamo/nest の返事）。 */
interface Nest {
  eggs: NestEgg[];
  picked: number | null;
  chosen: boolean;
}

/** DAY の朝の、テスト用のサーバー。 */
function setup() {
  const { ctx, clock } = makeContext(`${DAY}T10:00:00+09:00`);
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 10_000,
  });
  /** pid のプレイヤーとして送る。 */
  const send = async (path: string, body?: unknown, pid = PID): Promise<Response> =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie: `kc_pid=${pid}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  /** 引退の記録を1つ置く（won は勝ったレース）。 */
  const retire = async (id: number, date: string, won: Stage[], more: { pid?: string; swim?: number } = {}): Promise<void> => {
    const races: RaceRecord[] = won.map((stage) => ({ stage, place: 1, training: 'run', splits: [] }));
    const c: Career = { ...newCareer(date, `k${String(id)}`), name: `カモ${String(id)}`, races, stage: 'retired' };
    const duck: Career = { ...c, ability: { ...c.ability, run: 2, fly: 2, swim: more.swim ?? 9 } };
    await ctx.db.run(
      `INSERT INTO kamo_run (id, player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, duck)
       VALUES (?, ?, 'n', ?, 0, ?, ?, 1, '', 'haitai', '[]', 0, 0, 0, '[]', '', ?)`,
      id,
      more.pid ?? PID,
      date,
      duck.name,
      duck.look,
      JSON.stringify(duck),
    );
  };
  const nest = async (): Promise<Nest> => (await send('/api/kamo/nest')).json() as Promise<Nest>;
  const season = async (): Promise<{ lineage: Lineage | null; pedigree: unknown }> =>
    (await send('/api/kamo/season')).json() as Promise<{ lineage: Lineage | null; pedigree: unknown }>;
  /** その日の1戦を走ったことにする。 */
  const played = async (date: string): Promise<void> => {
    await ctx.db.run(
      "INSERT INTO kamo_season (player_id, week, name, turns, stage, races, prize, score, updated_at) VALUES (?, ?, 'x', '[]', 'maiden', 1, 0, 0, '')",
      PID,
      date,
    );
  };
  return { send, retire, nest, season, played, clock };
}

describe('巣の卵のサーバー（版18。D396）', () => {
  it('前の日までに重賞を勝って引退した自分のカモの卵が、新しい順に3つまで', async () => {
    const s = setup();
    await s.retire(1, day(-5), ['junkessho']);
    await s.retire(2, day(-4), ['junkessho']);
    await s.retire(3, day(-3), ['yosen']);
    await s.retire(4, day(-2), ['g2', 'kessho']);
    await s.retire(5, day(-1), ['g2']);
    await s.retire(6, DAY, ['g2']);
    await s.retire(7, day(-1), ['g2'], { pid: 'b'.repeat(32) });
    const { eggs, picked, chosen } = await s.nest();
    expect(eggs.map((x) => x.id)).toEqual([5, 4, 2]);
    expect(eggs[1]).toMatchObject({ name: 'カモ4', section: 'swim', stars: 2 });
    expect({ picked, chosen }).toEqual({ picked: null, chosen: false });
  });

  it('選んだ卵が今日のカモになり、ふつうの卵にも戻せる', async () => {
    const s = setup();
    await s.retire(1, day(-1), ['g2']);
    expect((await s.send('/api/kamo/season/nest', { egg: 1 })).status).toBe(200);
    expect(await s.nest()).toMatchObject({ picked: 1, chosen: true });
    const { lineage, pedigree } = await s.season();
    expect(lineage?.nest).toMatchObject({ id: 1, section: 'swim', stars: 1 });
    expect(pedigree).toBeNull();
    await s.send('/api/kamo/season/nest', { egg: null });
    expect(await s.nest()).toMatchObject({ picked: null, chosen: true });
    expect((await s.season()).lineage).toBeNull();
  });

  it('巣にない卵・ほかの人の卵・1戦走ったあとは選べない', async () => {
    const s = setup();
    await s.retire(1, day(-1), ['g2'], { pid: 'b'.repeat(32) });
    await s.retire(2, day(-1), ['g2']);
    for (const egg of [1, 99, 'x', undefined]) expect((await s.send('/api/kamo/season/nest', { egg })).status).toBe(400);
    await s.played(DAY);
    expect((await s.send('/api/kamo/season/nest', { egg: 2 })).status).toBe(400);
  });

  it('親を選ぶ前の入口は、この日から使えない（使った卵を選びなおせてしまう）', async () => {
    const s = setup();
    await s.retire(1, day(-1), ['g2']);
    expect((await s.send('/api/kamo/season/parents', { sire: 1, dam: null })).status).toBe(400);
    expect((await s.send('/api/kamo/season/parents', { sire: null, dam: null })).status).toBe(400);
  });

  it('えらべるのは残っている卵の新しい3つ。1つ使うと、その次に新しい卵がえらべる', async () => {
    const s = setup();
    for (const id of [1, 2, 3, 4]) await s.retire(id, day(id - 9), ['g2']);
    expect((await s.nest()).eggs.map((x) => x.id)).toEqual([4, 3, 2]);
    await s.send('/api/kamo/season/nest', { egg: 3 });
    await s.played(DAY);
    s.clock.set(`${day(1)}T10:00:00+09:00`);
    expect((await s.nest()).eggs.map((x) => x.id)).toEqual([4, 2, 1]);
  });

  it('使って走った卵は、次の日にはない。選んだだけで走らなかった卵は残る', async () => {
    const s = setup();
    await s.retire(1, day(-1), ['g2']);
    await s.send('/api/kamo/season/nest', { egg: 1 });
    s.clock.set(`${day(1)}T10:00:00+09:00`);
    expect((await s.nest()).eggs.map((x) => x.id)).toEqual([1]);
    await s.played(DAY);
    expect((await s.nest()).eggs).toEqual([]);
  });
});
