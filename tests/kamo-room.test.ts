/**
 * リスナー参戦（D243）のサーバーのテスト。持ち主の「Youtuberとか配信者が、このゲームの実況プレイしたい。と思わせるように」→ リスナー参戦。
 * 配信者が「リスナー参戦」の部屋（合言葉6文字。その日だけ）を作り、リンクで入ったリスナーのカモが、配信者のレースの相手に先に出る（「リスナー」の札）。
 * リスナーのレースには、配信者のカモが先に出る（「配信者」の札）。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import type { Rival } from '../src/core/duckrace.ts';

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
  const cookie = `kc_pid=${(0xa000 + n).toString(16).padStart(32, '0')}`;
  const ip = `198.51.100.${n}`;
  return async (path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}
type P = ReturnType<typeof player>;

/** 今日の卵を1戦走らせる（ゴーストが残る）。 */
async function raceOnce(p: P, name: string): Promise<void> {
  await p('/api/kamo/season');
  expect((await p('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
  const res = await p('/api/kamo/season/turn', { week: DAY, name, turn: { option: 0, training: 'rest', food: 'pan' } });
  expect(res.status, await res.clone().text()).toBe(200);
}

/** 次のレース（未勝利戦の2戦目）の相手。 */
async function rivalsOf(p: P): Promise<Rival[]> {
  const res = await p('/api/kamo/match', { date: DAY, eggNo: 0, raceNo: 1, stage: 'maiden' });
  expect(res.status, await res.clone().text()).toBe(200);
  return ((await res.json()) as { rivals: Rival[] }).rivals;
}

describe('リスナー参戦の部屋（D243）', () => {
  it('配信者は部屋を作れる（その日は同じ合言葉）。リスナーは合言葉で入れる。自分の部屋や知らない合言葉には入れない', async () => {
    const app = setup();
    const host = player(app, 1);
    const fan = player(app, 2);
    const made = (await (await host('/api/kamo/room', {})).json()) as { code: string; members: number };
    expect(made.code).toMatch(/^[0-9A-Z]{6}$/);
    expect(made.members).toBe(0);
    expect(((await (await host('/api/kamo/room', {})).json()) as { code: string }).code).toBe(made.code);
    expect((await host('/api/kamo/room/join', { code: made.code })).status).toBe(400);
    expect((await fan('/api/kamo/room/join', { code: 'ZZZZZZ' })).status).toBe(404);
    const joined = await fan('/api/kamo/room/join', { code: made.code });
    expect(joined.status).toBe(200);
    expect(((await joined.json()) as { host: string }).host.length).toBeGreaterThan(0);
    expect(((await (await host('/api/kamo/room')).json()) as { members: number }).members).toBe(1);
  });

  it('リスナーのカモは配信者のレースの相手に先に出て、配信者のカモはリスナーのレースに先に出る', async () => {
    const app = setup();
    const host = player(app, 3);
    const fan = player(app, 4);
    // ほかの人のカモも、ゴーストにいる
    for (let n = 10; n < 16; n++) await raceOnce(player(app, n), `モブ${'アイウエオカ'[n - 10]!}`);
    const { code } = (await (await host('/api/kamo/room', {})).json()) as { code: string };
    expect((await fan('/api/kamo/room/join', { code })).status).toBe(200);
    await raceOnce(host, 'ハイシン');
    await raceOnce(fan, 'リスナ');
    const hostRivals = await rivalsOf(host);
    expect(hostRivals[0]?.name).toBe('リスナ');
    expect(hostRivals[0]?.listener).toBe(true);
    expect(hostRivals.filter((r) => r.listener)).toHaveLength(1);
    const fanRivals = await rivalsOf(fan);
    expect(fanRivals[0]?.name).toBe('ハイシン');
    expect(fanRivals[0]?.streamer).toBe(true);
  });
});
