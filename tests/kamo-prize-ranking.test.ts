/**
 * 賞金ランキング（D426。1戦ごとの pt への入金は kamo-prize.test.ts。持ち主の「賞金ランキングも置いておくといいかなっておもう」）のサーバーのテスト。
 * - /api/kamo/runs/prize: 引退したカモを、かせいだ賞金の多い順に（上限あり）。同じ賞金は同じ順位で、先に引退したカモが上
 * - 持ち主の番号・回線・手順など、公開しないものは出さない
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { ownerNickname } from '../src/core/duckrace.ts';
import { PRIZE_RANK_MAX } from '../src/server/kamoprize.ts';
import { makeCtx as makeContext } from './helpers.ts';

/** 自分の番号（Cookie に入る形）。 */
const ME = 'a'.repeat(32);

/** テスト用のサーバー。 */
function setup() {
  const { ctx } = makeContext('2026-12-28T12:00:00+09:00');
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve(''),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 10_000,
  });
  /** 賞金ランキングを読む。 */
  const top = async (cookie = ''): Promise<Record<string, unknown>[]> => {
    const response = await app.request('/api/kamo/runs/prize', { headers: { cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toBeNull();
    return ((await response.json()) as { runs: Record<string, unknown>[] }).runs;
  };
  return { ctx, top };
}

/** 引退の記録を1つ入れる（k 番目ほど新しい）。 */
async function addRun(ctx: ReturnType<typeof setup>['ctx'], k: number, prize: number, player = `p${String(k)}`): Promise<void> {
  await ctx.db.run(
    `INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, top_percent)
     VALUES (?, 'n', '2026-12-28', ?, ?, ?, 10, 'G1 優勝', 'kanso', '[]', 0, 0, ?, '[]', ?, 12)`,
    player,
    k,
    `カモ${String(k)}`,
    k,
    prize,
    new Date(Date.parse('2026-12-28T00:00:00Z') + k * 60_000).toISOString(),
  );
}

describe('賞金ランキング（D426）', () => {
  it('賞金の多い順。同じ賞金は同じ順位で、先に引退したカモが上。次の順位は、その分とばす', async () => {
    const { ctx, top } = setup();
    for (const [k, prize] of [500, 3000, 1200, 3000].entries()) await addRun(ctx, k + 1, prize);
    const runs = await top();
    expect(runs.map((x) => [x.rank, x.name, x.prize])).toEqual([
      [1, 'カモ2', 3000],
      [1, 'カモ4', 3000],
      [3, 'カモ3', 1200],
      [4, 'カモ1', 500],
    ]);
    expect(runs[0]).toMatchObject({ look: 2, head: 'G1 優勝', owner: ownerNickname('p2'), mine: false });
  });
  it('上限まで。賞金のないカモは出さない。公開しないもの（持ち主の番号・回線・手順・点）は出さない', async () => {
    const { ctx, top } = setup();
    await addRun(ctx, 0, 0);
    expect(await top()).toEqual([]);
    for (let k = 1; k <= PRIZE_RANK_MAX + 3; k++) await addRun(ctx, k, k * 10);
    const runs = await top();
    expect(runs).toHaveLength(PRIZE_RANK_MAX);
    for (const x of runs) expect(new Set(Object.keys(x))).toEqual(new Set(['head', 'id', 'look', 'mine', 'name', 'owner', 'prize', 'rank']));
  });
  it('自分のカモには印がつく', async () => {
    const { ctx, top } = setup();
    await addRun(ctx, 1, 300, ME);
    await addRun(ctx, 2, 200);
    expect((await top(`kc_pid=${ME}`)).map((x) => x.mine)).toEqual([true, false]);
  });
});
