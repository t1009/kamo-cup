/**
 * ゴーストを1戦ごとに少しずつ走らせてためておく（D285。持ち主の「もうすでに500羽を事前に入れたほうがいい気がする」）のテスト。
 * ゴーストの走りは、その日の卵（日付と生まれつきの能力）だけで決まり、自分の育て方には左右されない。
 * 1戦ごとに、返事を返したあとの時間で GHOST_CHUNK 羽ずつ走らせて点をため、引退のときは、ためた点と比べるだけにする。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { GHOST_CHUNK, fillGhosts, ghostPool } from '../src/server/kamoghost.ts';
import { GHOST_TRIALS_MAX, careerScore, ghostCareer, ghostRank, ghostScores, newCareer, poolRank, type Career } from '../src/core/duckrace.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';
import { makeCtx } from './helpers.ts';

vi.setConfig({ testTimeout: 120_000 });

const DAY = '2026-11-23';
const P = 'p'.repeat(32);

/** 自分のカモ（引退したことにする）。 */
const mine = (): Career => ({ ...newCareer(DAY, 'gp', 0), stage: 'retired', races: [{ stage: 'maiden', place: 2, training: 'run', splits: [1, 1, 1] }] });

describe('ゴーストの点（D285）', () => {
  it('ghostScores は、k 番目のゴーストの点を順に返す', () => {
    const c = mine();
    expect(ghostScores(c, 3, 6)).toEqual([3, 4, 5].map((k) => careerScore(ghostCareer(c, k))));
  });

  it('ためた点が100羽をこえていれば、それだけと比べる（計算しない）', () => {
    const c = mine();
    const scores = Array.from({ length: 300 }, (_, i) => (i % 3 === 0 ? careerScore(c) + 1 : careerScore(c) - 1));
    expect(poolRank(c, scores)).toEqual({ better: 100, trials: 300 });
  });

  it('ためた点が足りなければ、続きのゴーストを走らせる（ためていないときと同じ答え）', () => {
    const c = mine();
    expect(poolRank(c, ghostScores(c, 0, 30))).toEqual(ghostRank(c));
    expect(poolRank(c, [])).toEqual(ghostRank(c));
  });
});

describe('ゴーストをためる（D285）', () => {
  it('1回に GHOST_CHUNK 羽ずつ足し、500羽でやめる', async () => {
    const { ctx } = makeCtx(`${DAY}T10:00:00+09:00`);
    const c = mine();
    await fillGhosts(ctx, P, DAY, 0, c);
    expect(await ghostPool(ctx, P, DAY, 0)).toEqual(ghostScores(c, 0, GHOST_CHUNK));
    await fillGhosts(ctx, P, DAY, 0, c);
    expect((await ghostPool(ctx, P, DAY, 0)).length).toBe(GHOST_CHUNK * 2);
    // 500羽たまっていれば、もう走らせない
    await ctx.db.run('UPDATE kamo_ghost_pool SET scores = ? WHERE player_id = ?', JSON.stringify(Array.from({ length: GHOST_TRIALS_MAX }, () => 0)), P);
    await fillGhosts(ctx, P, DAY, 0, c);
    expect((await ghostPool(ctx, P, DAY, 0)).length).toBe(GHOST_TRIALS_MAX);
  });

  it('同じ卵の分を2つの仕事が同時に足しても、同じ羽を2回数えない', async () => {
    const { ctx } = makeCtx(`${DAY}T10:00:00+09:00`);
    const c = mine();
    await Promise.all([fillGhosts(ctx, P, DAY, 0, c), fillGhosts(ctx, P, DAY, 0, c)]);
    expect(await ghostPool(ctx, P, DAY, 0)).toEqual(ghostScores(c, 0, GHOST_CHUNK));
    await Promise.all([fillGhosts(ctx, P, DAY, 0, c), fillGhosts(ctx, P, DAY, 0, c)]);
    expect(await ghostPool(ctx, P, DAY, 0)).toEqual(ghostScores(c, 0, GHOST_CHUNK * 2));
  });

  it('1戦を走ると、返事のあとでゴーストがたまる。引退の順位は、ためたゴーストと比べる', async () => {
    const { ctx } = makeCtx(`${DAY}T10:00:00+09:00`);
    const later: Promise<unknown>[] = [];
    const app = createApp({
      ctx,
      adminToken: 'x',
      salt: 'salt',
      publicOrigin: 'https://kamo.example',
      deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
      duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
      getIp: () => '203.0.113.5',
      rateLimitPerMin: 10_000,
      defer: (p) => later.push(p),
    });
    let cookie = '';
    const b = async (path: string, body?: unknown) => {
      const res = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', cookie },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0]!;
      return res;
    };
    const turns: TurnChoice[] = [];
    for (let k = 0; k < 2; k++) {
      const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: t })).status).toBe(200);
      turns.push(t);
      // 1戦のあいだには時間がある（レースの絵を見ているあいだに、ためる仕事が終わる）
      await Promise.all(later);
    }
    const rows = await ctx.db.all<{ scores: string }>('SELECT scores FROM kamo_ghost_pool WHERE date = ? AND egg_no = 0', DAY);
    expect(rows.length).toBe(1);
    expect((JSON.parse(rows[0]!.scores) as number[]).length).toBe(GHOST_CHUNK * 2);
    // 引退: ためたゴースト（GHOST_CHUNK × 2 羽）と比べる
    const res = await b('/api/kamo/run', {
      date: DAY,
      eggNo: 0,
      name: 'ガー子',
      turns,
      quiz: { section: 'swim', weather: 'ame', trait: 'majime' },
      retire: true,
    });
    expect(res.status).toBe(200);
    const run = (await res.json()) as { trials: number; rank_kind: string };
    expect(run.rank_kind).toBe('ghost');
    expect(run.trials).toBe(GHOST_CHUNK * 2);
  });
});
