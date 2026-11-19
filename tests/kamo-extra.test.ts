/**
 * おかわりの組（D145）のテスト。G1 クラスのおかわりのカモが今夜21時の G1 に申し込める・21時を過ぎると組が走って結果が読める・
 * その1戦をふくむ引退の記録をサーバーが再現できる・今週の卵の再現には混ざらない・G1 でないカモと締切のあとは断る。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';
import { STARS } from '../src/core/duckstars.ts';

vi.setConfig({ testTimeout: 60_000 });

const DAY = '2026-11-10';
const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' };

/** テスト用のサーバー（時計を動かせる）。 */
function setup() {
  const { ctx, clock } = makeCtx(`${DAY}T12:00:00+09:00`);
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
  return async (path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie: `kc_pid=${pid}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

/** 読みきった選び方（G1 に早く届くカモを探す）。 */
function pick(c: Career, key: string): TurnChoice {
  const opts = raceOptions(c, key);
  const fit = (k: number) =>
    opts[k]!.course.segments.reduce((s, g) => s + c.ability[g.kind] * g.len, 0) / 100 + (opts[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < opts.length; k++) if (fit(k) > fit(best)) best = k;
  const longest = opts[best]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  return { option: best, training: longest, food: c.ability.fav ?? 'aona', ...(c.stage !== 'maiden' ? { tactic: 'senko' as const } : {}) };
}

/** おかわりの卵（1個目）が、6戦以内に G1 に上がるプレイヤー。 */
async function findPractice(): Promise<{ pid: string; key: string; c: Career; turns: TurnChoice[] }> {
  for (let i = 1; i < 3000; i++) {
    const pid = (0xe7000 + i).toString(16).padStart(32, '0');
    const key = await kamoKey('salt', pid);
    let c: Career = { ...newCareer(DAY, key, 1), name: 'レンシュウ' };
    const turns: TurnChoice[] = [];
    while (c.stage !== 'kessho' && c.stage !== 'retired' && turns.length < 6) {
      const t = pick(c, key);
      turns.push(t);
      c = playTurn(c, key, t).career;
    }
    if (c.stage === 'kessho') return { pid, key, c, turns };
  }
  throw new Error('見つかりません');
}

describe('おかわりの組（D145）', () => {
  it('G1 のおかわりのカモが申し込む → 21時に走る → 結果を足して引退の記録までサーバーが再現できる', async () => {
    const s = setup();
    const p = await findPractice();
    const B = browser(s.app, p.pid);
    const prep = { training: 'swim', food: 'sakana', tactic: 'sashi' };
    // G1 でないところまでの手順では申し込めない
    expect((await B('/api/kamo/extra/entry', { eggNo: 1, name: 'レンシュウ', turns: p.turns.slice(0, 1), ...prep })).status).toBe(400);
    // 2個目のおかわりの卵は受け付けない（1日1個）
    expect((await B('/api/kamo/extra/entry', { eggNo: 2, name: 'レンシュウ', turns: p.turns, ...prep })).status).toBe(400);
    const m1 = (await (await B('/api/kamo/extra/entry', { eggNo: 1, name: 'レンシュウ', turns: p.turns, ...prep })).json()) as { entered: boolean };
    expect(m1.entered).toBe(true);
    // 締切のあとは、ほかの人は申し込めない
    s.clock.set(`${DAY}T20:55:00+09:00`);
    const other = await findPractice();
    expect(other.pid).toBe(p.pid);
    expect((await browser(s.app, 'f'.repeat(32))('/api/kamo/extra/entry', { eggNo: 1, name: 'x', turns: p.turns, ...prep })).status).toBe(400);
    // 21時5分: 組が走って、自分から見た組が読める（人が足りない分は名物のカモ）
    s.clock.set(`${DAY}T21:05:00+09:00`);
    const m2 = (await (await B('/api/kamo/extra')).json()) as { settled: boolean; heatId: number; fixed: FixedRace };
    expect(m2.settled).toBe(true);
    // おかわりの組は重賞と同じ8羽立て（D150）
    expect(m2.fixed.field.length).toBe(8);
    expect(m2.fixed.field.some((e) => STARS.some((st) => st.name === e.name))).toBe(true);
    // 画面と同じに1戦を足して、引退まで続ける
    const cupTurn: TurnChoice = { option: 0, training: 'swim', food: 'sakana', tactic: 'sashi', cup: m2.heatId };
    let c = playTurn(p.c, p.key, cupTurn, false, [], m2.fixed).career;
    const turns = [...p.turns, cupTurn];
    while (c.stage !== 'retired') {
      const t = pick(c, p.key);
      turns.push(t);
      c = playTurn(c, p.key, t).career;
    }
    const res = await B('/api/kamo/run', { date: DAY, eggNo: 1, name: 'レンシュウ', turns, quiz: QUIZ });
    expect(res.status).toBe(200);
    // 今週の卵の再現（シーズン）には、おかわりの組は混ざらない
    const v = (await (await B('/api/kamo/season')).json()) as { cups: Record<string, unknown> };
    expect(Object.keys(v.cups)).toHaveLength(0);
  });
});
