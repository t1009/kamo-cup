/**
 * みんなで予想（D244）のサーバーのテスト。持ち主の「配信者が実況したくなる」→ 問いへの答えの4つのうちの「みんなで予想」。
 * 配信者の部屋（D243）に入ったリスナーが、配信者のカモの次のレースの着を「勝つ／3着以内／4着以下」で予想する（無料）。
 * 配信者には予想の人数が見え（実況で読み上げられる）、当てたリスナーには pt（当てた人が少ないほど多い）。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';

const DAY = '2026-11-23';

/** その日の朝10時のテスト用サーバー。 */
function setup() {
  const { ctx } = makeCtx(`${DAY}T10:00:00+09:00`);
  return createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
    rateLimitPerMin: 10_000,
  });
}

/** 番号を決めたプレイヤーの端末（回線もプレイヤーごとに変える）。 */
function player(app: ReturnType<typeof setup>, n: number) {
  const cookie = `kc_pid=${(0xc000 + n).toString(16).padStart(32, '0')}`;
  const ip = `198.51.100.${n}`;
  return async (path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}
type P = ReturnType<typeof player>;

/** 今日の卵で1戦走る。 */
async function raceOnce(p: P, name: string): Promise<void> {
  await p('/api/kamo/season');
  expect((await p('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
  const res = await p('/api/kamo/season/turn', { week: DAY, name, turn: { option: 0, training: 'rest', food: 'pan' } });
  expect(res.status, await res.clone().text()).toBe(200);
}

/** 財布の pt。 */
async function ptOf(p: P): Promise<number> {
  return ((await (await p('/api/kamo/wallet')).json()) as { pt: number }).pt;
}

interface PredictView {
  open: { host: string; raceNo: number; counts: { win: number; top3: number; out: number }; mine: string | null } | null;
  results: { raceNo: number; place: number; mine: string; won: boolean; pt: number }[];
}

describe('みんなで予想（D244）', () => {
  it('リスナーは配信者の次のレースを予想でき、配信者には人数が見える。部屋に入っていない人は予想できない', async () => {
    const app = setup();
    const host = player(app, 1);
    const fan = player(app, 2);
    const stranger = player(app, 3);
    const { code } = (await (await host('/api/kamo/room', {})).json()) as { code: string };
    expect((await fan('/api/kamo/room/join', { code })).status).toBe(200);
    await raceOnce(host, 'ハイシン');
    const view = (await (await fan('/api/kamo/room/predict')).json()) as PredictView;
    expect(view.open?.raceNo).toBe(1);
    expect((await fan('/api/kamo/room/predict', { choice: 'win' })).status).toBe(200);
    expect((await fan('/api/kamo/room/predict', { choice: 'bad' })).status).toBe(400);
    expect((await stranger('/api/kamo/room/predict', { choice: 'win' })).status).toBe(400);
    const room = (await (await host('/api/kamo/room')).json()) as { predict: { raceNo: number; counts: { win: number; top3: number; out: number } } | null };
    expect(room.predict).toEqual({ raceNo: 1, counts: { win: 1, top3: 0, out: 0 } });
  });

  it('配信者が走ったら締め切り、当たりなら pt（1回だけ）。次のレースの予想が開く', async () => {
    const app = setup();
    const host = player(app, 4);
    const fan = player(app, 5);
    const { code } = (await (await host('/api/kamo/room', {})).json()) as { code: string };
    expect((await fan('/api/kamo/room/join', { code })).status).toBe(200);
    await raceOnce(host, 'ハイシン');
    expect((await fan('/api/kamo/room/predict', { choice: 'out' })).status).toBe(200);
    const before = await ptOf(fan);
    // 配信者が2戦目を走る（締め切り）
    expect((await host('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    const t = await host('/api/kamo/season/turn', { week: DAY, name: 'ハイシン', turn: { option: 0, training: 'run', food: 'sakana' } });
    expect(t.status, await t.clone().text()).toBe(200);
    const view = (await (await fan('/api/kamo/room/predict')).json()) as PredictView;
    const r = view.results.find((x) => x.raceNo === 1)!;
    expect(r.mine).toBe('out');
    expect(r.won).toBe(r.place >= 4);
    expect(view.open?.raceNo).toBe(2);
    const after = await ptOf(fan);
    expect(after - before).toBe(r.won ? r.pt : 0);
    if (r.won) expect(r.pt).toBeGreaterThan(0);
    // もう一度見ても、二重には入らない
    await fan('/api/kamo/room/predict');
    expect(await ptOf(fan)).toBe(after);
  });
});
