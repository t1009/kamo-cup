/**
 * 21時の回をやめる（D227）のサーバーのテスト。版3（2026-11-23）の日は、夜21時の KAMO CUP と夜の予想レースを作らない。
 * 予想の画面に21時の欄は出さず、毎時の予想レースは21時にもある。前の日（11-22）の夜は、前のとおり。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';

/** 版3の日（21時の回がない）。 */
const DAY = '2026-11-23';

/** テスト用のサーバー（時計を動かせる）。 */
function setup(at = '10:20') {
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
function browser(s: S, pid: string) {
  const cookie = `kc_pid=${pid}`;
  return async (path: string, body?: unknown) =>
    s.app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

/** 試験のプレイヤーの番号（n 番目）。 */
const pidN = (n: number) => (0xb0000 + n).toString(16).padStart(32, '0');
/** 1羽を予想する。 */
const pick = (s: S, pid: string, race: string, lane: number) => browser(s, pid)('/api/kamo/predict/pick', { race, lane });

describe('21時の回をやめる（D227）', () => {
  it('予想の画面に21時の欄はなく、20時台の次の毎時のレースは21時', async () => {
    const s = setup('20:10');
    const h = (await (await browser(s, pidN(1))('/api/kamo/predict')).json()) as { night: unknown; next: { race: string } };
    expect(h.night).toBeNull();
    expect(h.next.race).toBe(`h:${DAY}:21`);
    expect((await pick(s, pidN(1), `h:${DAY}:21`, 2)).status).toBe(200);
  });

  it('その日の夜の KAMO CUP（kamo_cup_night）を作らない', async () => {
    const s = setup('21:30');
    await browser(s, pidN(2))('/api/kamo/me');
    await browser(s, pidN(2))('/api/kamo/predict');
    const row = await s.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_cup_night WHERE date = ?', DAY);
    expect(Number(row?.n ?? 0)).toBe(0);
  });
});
