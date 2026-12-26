/**
 * 今日の本命をえらぶサーバー（決まりの版20。D399）のテスト。前に G1 を勝ったみんなのカモが、その日の G1 に出る。
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { FAVORITE, favoriteCount } from '../src/core/duckfavorite.ts';
import { nextDate } from '../src/core/duckevent.ts';
import { newCareer, type Career, type Rival, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';
import { createMatch } from '../src/server/kamo.ts';
import { dayFavorites, facedRivals } from '../src/server/kamofavorite.ts';
import { makeCtx as makeContext } from './helpers.ts';

/** 2羽の日。 */
const DAY = [rulesFrom(20), nextDate(rulesFrom(20))].find((d) => favoriteCount(d) === 2)!;
const ME = 'a'.repeat(32);
const OTHER = 'b'.repeat(32);
/** その日の朝10時の、テストの DB。 */
const setup = () => makeContext(`${DAY}T10:00:00+09:00`);
let env = setup();
beforeEach(() => {
  env = setup();
});

/** 引退の記録を1つ置く。 */
async function retire(id: number, stage: Stage, place: number, more: { by?: string; at?: string } = {}): Promise<void> {
  const races = [{ stage, place, training: 'run' as const, splits: [], tactic: 'sashi' as const }];
  const base = newCareer(dayBeforeRules(20), `k${String(id)}`);
  const duck: Career = { ...base, name: `カモ${String(id)}`, races, stage: 'retired', ability: { ...base.ability, run: 5, swim: 8, fly: 6 } };
  await env.ctx.db.run(
    `INSERT INTO kamo_run (id, player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, duck)
     VALUES (?, ?, 'n', '2026-12-01', ?, ?, ?, 1, '', 'haitai', ?, 0, 0, 0, '[]', ?, ?)`,
    id,
    more.by ?? OTHER,
    id,
    duck.name,
    duck.look,
    JSON.stringify(races.map((r) => ({ stage: r.stage, place: r.place }))),
    more.at ?? '2026-12-01T00:00:00.000Z',
    JSON.stringify(duck),
  );
}
/** その日の本命の名前。 */
const names = async (): Promise<string[]> => (await dayFavorites(env.ctx, ME, DAY)).map((x) => x.name);
/** 今日の1戦の相手。 */
const match = async (stage: Stage): Promise<Rival[]> =>
  (await createMatch(env.ctx, { playerId: ME, deviceId: ME, networkKey: 'n' }, { date: DAY, eggNo: 0, raceNo: 5, stage })).rivals;

describe('今日の本命をえらぶ（版20。D399）', () => {
  it('前に G1 を勝ったカモだけが務める。今日になってから引退したカモは、まだ入れない（途中で本命が変わらない）', async () => {
    await retire(1, 'kessho', 1);
    await retire(2, 'kessho', 2);
    await retire(3, 'junkessho', 1);
    await retire(4, 'kessho', 1, { at: new Date(env.clock.now()).toISOString() });
    expect(await names()).toEqual(['カモ1']);
  });

  it('その日は、だれが見ても同じカモ。日がかわると入れかわる', async () => {
    for (const id of [1, 2, 3, 4, 5]) await retire(id, 'kessho', 1);
    const today = await names();
    expect(today).toHaveLength(2);
    expect((await dayFavorites(env.ctx, OTHER, DAY)).map((x) => x.name)).toEqual(today);
    const next = (await dayFavorites(env.ctx, ME, nextDate(DAY))).map((x) => x.name);
    expect(next).toHaveLength(1);
    expect(today).not.toContain(next[0]);
  });

  it('G1 の相手に入り、本命の強さで、得意は前のまま。自分のカモなら「あなたが育てたカモ」の印', async () => {
    await retire(1, 'kessho', 1);
    await retire(2, 'kessho', 1, { by: ME });
    const rivals = await match('kessho');
    expect(rivals.map((x) => x.favorite)).toEqual([true, true]);
    const { ability, cond, tactic, record } = rivals[0]!;
    expect(ability.run + ability.swim + ability.fly).toBeCloseTo(FAVORITE.sum);
    expect(ability.swim).toBeGreaterThan(ability.fly);
    expect({ cond, tactic, wins: record?.wins }).toEqual({ cond: FAVORITE.cond, tactic: 'sashi', wins: 1 });
    expect(rivals.map((x) => x.own ?? false).toSorted((a, b) => Number(a) - Number(b))).toEqual([false, true]);
  });

  it('「もう当たったカモ」には、本命と、席に入らなかったカモを数えない', async () => {
    await retire(1, 'kessho', 1);
    const [favorite] = await dayFavorites(env.ctx, ME, DAY);
    const others = ['い', 'ろ', 'は'].map((name): Rival => ({ ...favorite!, name, favorite: false }));
    const seats = 3;
    expect(facedRivals(JSON.stringify([favorite, ...others]), seats).map((x) => x.name)).toEqual(['い', 'ろ']);
    expect(facedRivals(JSON.stringify(others), seats).map((x) => x.name)).toEqual(['い', 'ろ', 'は']);
  });

  it('G1 でなければ、本命は入らない。前の日までは、G1 にもいない', async () => {
    await retire(1, 'kessho', 1);
    expect(await match('junkessho')).toEqual([]);
    expect(await dayFavorites(env.ctx, ME, dayBeforeRules(20))).toEqual([]);
  });
});
