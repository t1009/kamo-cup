/**
 * 一緒に見る部屋（D143）のテスト。スタートの前は結果（種・着順）を返さない・作った人だけがスタートできる・レースが走る前はスタートできない。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';

const DAY = '2026-11-10';

/** テスト用のサーバー（時計を動かせる）。 */
function setup() {
  const { ctx, clock } = makeCtx(`${DAY}T20:00:00+09:00`);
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

interface Watch {
  code: string;
  host: boolean;
  ready: boolean;
  startedAt: string | null;
  heat: { seed: number } | null;
  finalSeed: number | null;
  delay: number;
}

describe('一緒に見る部屋（D143）', () => {
  it('メインレース: スタートまで結果を見せない。作った人だけがスタートできる', async () => {
    const s = setup();
    const host = browser(s.app, 'a'.repeat(32));
    const viewer = browser(s.app, 'b'.repeat(32));
    const made = (await (await host('/api/kamo/watch', { race: 'main' })).json()) as Watch;
    expect(made.host).toBe(true);
    expect(made.code).toMatch(/^[A-Z0-9]{6}$/);
    // 同じ夜・同じレースなら同じ部屋
    expect(((await (await host('/api/kamo/watch', { race: 'main' })).json()) as Watch).code).toBe(made.code);
    // 遅らせる秒数は作った人だけ
    expect((await viewer(`/api/kamo/watch/${made.code}/delay`, { delay: 5 })).status).toBe(400);
    expect(((await (await host(`/api/kamo/watch/${made.code}/delay`, { delay: 5 })).json()) as Watch).delay).toBe(5);
    // 発走の前はスタートできない
    expect((await host(`/api/kamo/watch/${made.code}/start`, {})).status).toBe(400);
    // 発走のあと: 見る人には、スタートまで結果が出ない
    s.clock.set(`${DAY}T21:20:00+09:00`);
    const before = (await (await viewer(`/api/kamo/watch/${made.code}`)).json()) as Watch;
    expect(before.host).toBe(false);
    expect(before.ready).toBe(true);
    expect(before.heat).toBeNull();
    expect(before.finalSeed).toBeNull();
    expect((await viewer(`/api/kamo/watch/${made.code}/start`, {})).status).toBe(403);
    // 作った人がスタート → 見る人にもレースの中身
    const started = (await (await host(`/api/kamo/watch/${made.code}/start`, {})).json()) as Watch;
    expect(started.startedAt).not.toBeNull();
    const after = (await (await viewer(`/api/kamo/watch/${made.code}`)).json()) as Watch;
    expect(after.heat !== null || after.finalSeed !== null).toBe(true);
    expect((await viewer('/api/kamo/watch/ZZZZZZ')).status).toBe(404);
  });

  it('ファイナルレース（D207 で外した）の部屋は作れない', async () => {
    const s = setup();
    expect((await browser(s.app, 'a'.repeat(32))('/api/kamo/watch', { race: 'last' })).status).toBe(400);
  });
});
