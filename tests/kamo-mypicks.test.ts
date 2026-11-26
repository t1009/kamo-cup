/**
 * 自分の予想の結果（D329）のサーバーのテスト。持ち主の「予想ゲームってレース結果をどうやってみるんですか？見られないと思う」「ちゃんと、予想したレースが見られるようにしてほしい」。
 * これまでは、予想の画面に出る結果が「ひとつ前の回」だけで、予想して閉じた人は、自分の予想した回の結果を見られなかった。
 * - 予想の画面（/api/kamo/predict）に、ここ24時間に自分が予想して発走したレース（新しい順。結果のレースを再現できる）を並べる
 * - 卵の画面が「まだ見ていない結果」を出すための軽い入口（/api/kamo/predict/results）
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import type { Entrant } from '../src/core/duckrace.ts';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const DAY = '2026-11-26';
const NEXT_DAY = '2026-11-27';

/** テスト用のサーバー（時計を動かせる）。 */
function setup(at: string) {
  const { ctx, clock } = makeCtx(`${DAY}T${at}:00+09:00`);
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
function browser(s: S, pid: string | null) {
  return async (path: string, body?: unknown) =>
    s.app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(pid ? { cookie: `kc_pid=${pid}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

/** 予想の画面の1レース（src/server/kamopick.ts の PickRaceView のうち、ここで見るもの）。 */
interface PickRace {
  race: string;
  closed: boolean;
  mine: number | null;
  result: { field: Entrant[]; seed: number; order: number[]; winnerLane: number } | null;
  payout: number | null;
}
interface Hub {
  next: PickRace;
  last: PickRace | null;
  history?: PickRace[];
}

/** 試験のプレイヤーの番号（n 番目）。 */
const pidN = (n: number) => (0xc0000 + n).toString(16).padStart(32, '0');
/** 予想の画面を開く。 */
const hubOf = async (s: S, pid: string) => (await (await browser(s, pid)('/api/kamo/predict')).json()) as Hub;
/** 1羽を予想する。 */
const pick = (s: S, pid: string, race: string, lane: number) => browser(s, pid)('/api/kamo/predict/pick', { race, lane });
/** 卵の画面のための、自分の予想の結果。 */
const resultsOf = async (s: S, pid: string | null) => (await (await browser(s, pid)('/api/kamo/predict/results')).json()) as { results: PickRace[] };

describe('自分の予想の結果（D329）', () => {
  it('予想して閉じ、何時間かあとに開いても、自分の予想した回の結果が新しい順に並ぶ（ひとつ前の回でなくても）', async () => {
    const s = setup('10:20');
    const a = pidN(1);
    expect((await pick(s, a, `h:${DAY}:11`, 3)).status).toBe(200);
    s.clock.set(`${DAY}T11:30:00+09:00`);
    expect((await pick(s, a, `h:${DAY}:12`, 5)).status).toBe(200);
    s.clock.set(`${DAY}T14:10:00+09:00`);
    // 発走していない次の回の予想は、結果に入らない
    expect((await pick(s, a, `h:${DAY}:15`, 1)).status).toBe(200);
    const h = await hubOf(s, a);
    expect(h.history?.map((r) => [r.race, r.mine])).toEqual([
      [`h:${DAY}:12`, 5],
      [`h:${DAY}:11`, 3],
    ]);
    for (const r of h.history ?? []) {
      expect(r.closed).toBe(true);
      expect(r.result).not.toBeNull();
      // 結果のレースを再現できる（出走表・種・着順）
      expect(r.result!.field.length).toBeGreaterThan(0);
      expect(r.payout).not.toBeNull();
    }
    // ほかの人の予想は入らない
    expect((await hubOf(s, pidN(2))).history).toEqual([]);
  });

  it('24時間より前の予想は出さない', async () => {
    const s = setup('10:20');
    const a = pidN(3);
    await pick(s, a, `h:${DAY}:11`, 2);
    s.clock.set(`${DAY}T11:30:00+09:00`);
    await pick(s, a, `h:${DAY}:12`, 4);
    s.clock.set(`${NEXT_DAY}T11:30:00+09:00`);
    expect((await hubOf(s, a)).history?.map((r) => r.race)).toEqual([`h:${DAY}:12`]);
  });

  it('卵の画面のための軽い入口: 同じ結果の並び。予想したことのない人・cookie のない人は空', async () => {
    const s = setup('10:20');
    const a = pidN(4);
    await pick(s, a, `h:${DAY}:11`, 6);
    s.clock.set(`${DAY}T11:05:00+09:00`);
    const r = await resultsOf(s, a);
    expect(r.results.map((x) => [x.race, x.mine, x.result?.winnerLane !== undefined])).toEqual([[`h:${DAY}:11`, 6, true]]);
    expect(r.results[0]!.payout).not.toBeNull();
    expect((await resultsOf(s, pidN(5))).results).toEqual([]);
    expect((await resultsOf(s, null)).results).toEqual([]);
  });
});
