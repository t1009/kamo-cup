/**
 * 自分の引退カードを全部見る（D297）のテスト。持ち主の「自分の引退カードを全部見たいけどみられない」
 * 「https://kamocup.app/k/26 たとえばこの画面から自分のカモだったら、他の引退カードを見るとしたい」。
 * 引退カードの記録（/api/kamo/run/:id）に、見ている人のカモか（mine）を足す。画面は、自分のカモならほかの引退カードへの入口を出す。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';
import { makeCtx } from './helpers.ts';

vi.setConfig({ testTimeout: 60_000 });

const DAY = '2026-11-23';

describe('自分の引退カード（D297）', () => {
  it('引退カードの記録は、持ち主が見ると mine、ほかの人が見ると mine でない', async () => {
    const { ctx } = makeCtx(`${DAY}T10:00:00+09:00`);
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
    /** cookie を引き継ぐブラウザ。 */
    const browser = () => {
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
    };
    const me = browser();
    const turns: TurnChoice[] = [];
    for (let k = 0; k < 2; k++) {
      const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
      expect((await me('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await me('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: t })).status).toBe(200);
      turns.push(t);
    }
    const run = (await (
      await me('/api/kamo/run', { date: DAY, eggNo: 0, name: 'ガー子', turns, quiz: { section: 'swim', weather: 'ame', trait: 'majime' }, retire: true })
    ).json()) as {
      id: number;
    };
    expect(((await (await me(`/api/kamo/run/${run.id}`)).json()) as { mine?: boolean }).mine).toBe(true);
    const other = browser();
    expect(((await (await other(`/api/kamo/run/${run.id}`)).json()) as { mine?: boolean }).mine).toBe(false);
  });
});
