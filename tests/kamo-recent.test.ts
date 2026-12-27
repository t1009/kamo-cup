/**
 * 最近引退したカモ（D329）のサーバーのテスト。持ち主の「KAMOCUP内でコミュニティみたいに、カモの引退カードを他の人からも見られるようにしたい。最近引退したカモみたいなかんじで」。
 * - /api/kamo/runs/recent: みんなの引退の記録を新しい順に（上限あり）。名前・見た目・見出し・持ち主のニックネーム・順位の材料（D342）・日付
 * - 持ち主の番号・回線・手順など、公開しないものは出さない
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { ownerNickname } from '../src/core/duckrace.ts';
import { RECENT_RUNS_MAX } from '../src/server/kamorecent.ts';
import { makeCtx } from './helpers.ts';

/** テスト用のサーバー。 */
function setup() {
  const { ctx } = makeCtx('2026-11-27T12:00:00+09:00');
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
  return { app, ctx };
}

/** 引退の記録を1つ入れる（k 番目ほど新しい）。 */
async function addRun(ctx: ReturnType<typeof setup>['ctx'], k: number): Promise<void> {
  await ctx.db.run(
    `INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, top_percent)
     VALUES (?, 'n', '2026-11-27', 0, ?, ?, 10, 'G1 1着', 'kanso', '[]', 0, 0, 0, '[]', ?, 12)`,
    `p${k}`,
    `カモ${k}`,
    k,
    new Date(Date.parse('2026-11-27T00:00:00Z') + k * 60_000).toISOString(),
  );
}

interface Recent {
  runs: Record<string, unknown>[];
}

describe('最近引退したカモ（D329）', () => {
  it('前に「G1 5着」で残った記録も、着順のかわりに勝ちの見出しで出す（一覧・ページの題・D423）', async () => {
    const { app, ctx } = setup();
    await addRun(ctx, 1);
    const strip = JSON.stringify([
      { stage: 'junkessho', place: 1 },
      { stage: 'kessho', place: 5 },
    ]);
    await ctx.db.run("UPDATE kamo_run SET head = 'G1 5着', end_reason = 'haitai', strip = ?", strip);
    const r = (await (await app.request('/api/kamo/runs/recent')).json()) as Recent;
    expect(r.runs[0]!.head).toBe('G3 勝ち');
    const page = await (await app.request(`/k/${String(r.runs[0]!.id)}`)).text();
    expect(page).toContain('カモ1：G3 勝ち');
    expect(page).not.toContain('5着');
  });
  it('みんなの引退の記録を、新しい順に上限まで。公開しないもの（持ち主の番号・回線・手順）は出さない', async () => {
    const { app, ctx } = setup();
    for (let k = 1; k <= RECENT_RUNS_MAX + 5; k++) await addRun(ctx, k);
    const r = (await (await app.request('/api/kamo/runs/recent')).json()) as Recent;
    expect(r.runs).toHaveLength(RECENT_RUNS_MAX);
    const top = RECENT_RUNS_MAX + 5;
    expect(r.runs[0]).toMatchObject({ name: `カモ${top}`, look: top, head: 'G1 1着', owner: ownerNickname(`p${top}`), date: '2026-11-27' });
    // 順位は言葉にする材料だけ。ゴーストと比べた%は「本物ではない」と分かるように返す（画面は出さない。D211・D342）
    expect(r.runs[0]!.rank).toEqual({ real: false, topPercent: 12, trials: 500, place: null });
    expect(typeof r.runs[0]!.id).toBe('number');
    expect(r.runs.map((x) => x.name)).toEqual(Array.from({ length: RECENT_RUNS_MAX }, (_, i) => `カモ${top - i}`));
    for (const x of r.runs) for (const key of ['player_id', 'network_key', 'turns', 'score']) expect(x).not.toHaveProperty(key);
  });

  it('本物のプレイヤーとの順位（30人から）と、着と人数（D342）を返す', async () => {
    const { app, ctx } = setup();
    await addRun(ctx, 1);
    await ctx.db.run("UPDATE kamo_run SET rank_kind = 'real', trials = 40, rank_place = 3, rank_total = 40");
    const r = (await (await app.request('/api/kamo/runs/recent')).json()) as Recent;
    expect(r.runs[0]!.rank).toEqual({ real: true, topPercent: 12, trials: 40, place: { n: 3, of: 40 } });
  });

  it('記録がなければ空', async () => {
    const { app } = setup();
    expect(((await (await app.request('/api/kamo/runs/recent')).json()) as Recent).runs).toEqual([]);
  });
});
