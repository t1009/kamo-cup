/**
 * 決まりの版2のカモの一生（D204）のサーバーのテスト。「引退させる」を押したら、走った分で引退の記録になること。
 * 版1の日は、引退していないカモの記録は受け付けない（いままでどおり）。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 60_000 });

const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;

/** その日の朝10時のテスト用サーバー。 */
function setup(day: string) {
  const { ctx } = makeCtx(`${day}T10:00:00+09:00`);
  return createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 10_000,
  });
}

/** 1つのブラウザのふり（cookie を引き継ぐ）。 */
function browser(app: ReturnType<typeof setup>) {
  let cookie = '';
  return async (path: string, body?: unknown) => {
    const res = await app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return res;
  };
}

/** 2戦走って、引退の記録を送る（retire を足すかどうか）。 */
async function twoRacesThenRun(day: string, retire: boolean): Promise<Response> {
  const b = browser(setup(day));
  const me = (await (await b('/api/kamo/me')).json()) as { today: string };
  const turns: TurnChoice[] = [];
  for (let k = 0; k < 2; k++) {
    const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
    await b('/api/kamo/season/slot', { kind: 'free' });
    const res = await b('/api/kamo/season/turn', { week: me.today, name: 'ガー子', turn: t });
    if (res.status !== 200) break;
    turns.push(t);
  }
  expect(turns.length).toBeGreaterThan(0);
  return b('/api/kamo/run', { date: me.today, eggNo: 0, name: 'ガー子', turns, quiz: QUIZ, ...(retire ? { retire: true } : {}) });
}

describe('版2: 自分で引退させる', () => {
  it('「引退させる」を押したら、走った分で引退の記録になる', async () => {
    const res = await twoRacesThenRun('2026-11-23', true);
    expect(res.status).toBe(200);
    const row = (await res.json()) as { end_reason: string; head: string };
    expect(['mishori', 'haitai', 'kanso']).toContain(row.end_reason);
  });

  it('版1の日は、引退していないカモの記録は受け付けない', async () => {
    const res = await twoRacesThenRun('2026-11-15', true);
    expect(res.status).toBe(400);
  });
});
