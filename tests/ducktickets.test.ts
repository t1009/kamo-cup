/**
 * pt で買う予想（2連単・ワイド。D162）のテスト: 倍率・当たり・買う・払い戻し。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx, type Reply } from './helpers.ts';
import { TICKET_PRICE, TICKET_RETURN, comboCount, comboKey, ticketHits, ticketOdds } from '../src/core/ducktickets.ts';
import { dailyFinal, simulateRace } from '../src/core/duckrace.ts';
import { finalSeed } from '../src/server/kamo.ts';
import { credit } from '../src/server/kamowallet.ts';

describe('倍率と当たり（D162）', () => {
  it('だれも買っていないとき、でたらめに買った1枚の払い戻しの見込みは TICKET_RETURN（20% が使われて消える）', () => {
    for (const n of [6, 8, 10]) {
      for (const k of ['exacta', 'wide'] as const) {
        const p = k === 'exacta' ? 1 / comboCount(k, n) : 3 / comboCount(k, n);
        expect(ticketOdds(k, {}, n, comboKey(k, 1, 2)) * p).toBeCloseTo(TICKET_RETURN, 1);
      }
    }
  });

  it('買った人が多い組み合わせほど倍率が低い。2連単は順番どおり、ワイドは2羽とも3着以内', () => {
    const counts = { '1-2': 5, '3-4': 0 };
    expect(ticketOdds('exacta', counts, 6, '1-2')).toBeLessThan(ticketOdds('exacta', counts, 6, '3-4'));
    expect(comboKey('wide', 5, 2)).toBe('2-5');
    expect(ticketHits('exacta', [3, 1, 5], 3, 1)).toBe(true);
    expect(ticketHits('exacta', [3, 1, 5], 1, 3)).toBe(false);
    expect(ticketHits('wide', [3, 1, 5], 5, 3)).toBe(true);
    expect(ticketHits('wide', [3, 1, 5, 2], 2, 3)).toBe(false);
  });
});

describe('買う・払い戻し（D162）', () => {
  function setup() {
    const { ctx, clock } = makeCtx('2026-11-13T20:35:00+09:00');
    const app = createApp({
      ctx,
      adminToken: 'x',
      salt: 'salt',
      publicOrigin: 'https://kamo.example',
      deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
      duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
      getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
      rateLimitPerMin: 10_000,
    });
    return { app, ctx, clock };
  }
  function browser(app: ReturnType<typeof setup>['app'], ip: string) {
    let cookie = '';
    return async <T = Record<string, unknown>>(path: string, body?: unknown): Promise<Reply<T>> => {
      const res = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0]!;
      const text = await res.text();
      return { status: res.status, json: (text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : {}) as T };
    };
  }
  interface W {
    pt: number;
    recent: { kind: string; amount: number }[];
  }
  interface TV {
    open: boolean;
    closed: boolean;
    size: number;
    mine: Record<string, { a: number; b: number }>;
    top3: number[] | null;
    results: Record<string, { hit: boolean; payout: number }>;
  }

  it('1枚 100pt（組み合わせを変えても追加はなし）。足りなければ買えない。締切のあと、財布を開くと当たりが入る', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    await a('/api/kamo/me');
    await a('/api/kamo/ev', { name: 'open' });
    const pid = (await s.ctx.db.all<{ player_id: string }>("SELECT player_id FROM kamo_count_seen WHERE name = 'open'"))[0]!.player_id;
    // みんなのカモの夜（人の G1 のカモがいない）: 結果は前もって計算できる
    const date = '2026-11-13';
    const { field, option } = dailyFinal(date);
    const res = simulateRace(field, await finalSeed('salt', date), option.course, option.weather);
    const top = res.order.slice(0, 3).map((i) => field[i]!.lane);
    expect((await a('/api/kamo/ticket', { race: 'main', kind: 'exacta', a: top[0], b: top[1] })).status).toBe(400);
    await credit(s.ctx, pid, 'test', '1', 250);
    const v = await a<TV>('/api/kamo/ticket?race=main');
    expect(v.json.open).toBe(true);
    expect((await a('/api/kamo/ticket', { race: 'main', kind: 'exacta', a: 1, b: 1 })).status).toBe(400);
    expect((await a('/api/kamo/ticket', { race: 'main', kind: 'exacta', a: top[1], b: top[0] })).status).toBe(200);
    // 組み合わせを変えても、追加の pt はかからない
    expect((await a('/api/kamo/ticket', { race: 'main', kind: 'exacta', a: top[0], b: top[1] })).status).toBe(200);
    expect((await a('/api/kamo/ticket', { race: 'main', kind: 'wide', a: top[2], b: top[0] })).status).toBe(200);
    expect((await a<W>('/api/kamo/wallet')).json.pt).toBe(250 - 2 * TICKET_PRICE);
    // 締切のあと
    s.clock.set('2026-11-13T21:05:00+09:00');
    expect((await a('/api/kamo/ticket', { race: 'main', kind: 'wide', a: 1, b: 2 })).status).toBe(400);
    const after = await a<TV>('/api/kamo/ticket?race=main');
    expect(after.json.top3).toEqual(top);
    expect(after.json.results.exacta!.hit).toBe(true);
    expect(after.json.results.wide!.hit).toBe(true);
    const w = await a<W>('/api/kamo/wallet');
    const paid = after.json.results.exacta!.payout + after.json.results.wide!.payout;
    expect(w.json.pt).toBe(250 - 2 * TICKET_PRICE + paid);
    // 2回開いても2回は入らない
    expect((await a<W>('/api/kamo/wallet')).json.pt).toBe(w.json.pt);
    // 2連単・ワイドの的中カード（D168）
    const ex = await a<{ code: string; card: { kind: string; lane: number; second: { lane: number }; total: number; winners: number } }>('/api/kamo/hitcard', {
      date: '2026-11-13',
      race: 'main',
      kind: 'exacta',
    });
    expect(ex.status).toBe(200);
    expect(ex.json.card).toMatchObject({ kind: 'exacta', lane: top[0], second: { lane: top[1] }, total: 1, winners: 1 });
    const wd = await a<{ code: string; card: { kind: string } }>('/api/kamo/hitcard', { date: '2026-11-13', race: 'main', kind: 'wide' });
    expect(wd.json.card.kind).toBe('wide');
    expect(wd.json.code).not.toBe(ex.json.code);
    expect((await s.app.request(`/og/h/${ex.json.code}.png`)).headers.get('content-type')).toBe('image/png');
    // 単勝は買っていないので、単勝のカードは作れない
    expect((await a('/api/kamo/hitcard', { date: '2026-11-13', race: 'main', kind: 'win' })).status).toBe(400);
  });
});

describe('的中カード（D167）', () => {
  it('当てた人だけ作れる。絵と着地ページに「〇人中△人だけ」。同じ夜は同じ合言葉。リンクから来た人も数える', async () => {
    const { ctx, clock } = makeCtx('2026-11-13T20:35:00+09:00');
    const app = createApp({
      ctx,
      adminToken: 'x',
      salt: 'salt',
      publicOrigin: 'https://kamo.example',
      deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
      duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
      getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
      rateLimitPerMin: 10_000,
    });
    const browserOf = (ip: string) => {
      let cookie = '';
      return async <T>(path: string, body?: unknown): Promise<Reply<T>> => {
        const res = await app.request(path, {
          method: body === undefined ? 'GET' : 'POST',
          headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const set = res.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0]!;
        return { status: res.status, json: (await res.json().catch(() => ({}))) as T };
      };
    };
    const a = browserOf('203.0.113.5');
    const b = browserOf('198.51.100.7');
    const date = '2026-11-13';
    const { field, option } = dailyFinal(date);
    const res = simulateRace(field, await finalSeed('salt', date), option.course, option.weather);
    const win = field[res.order[0]!]!;
    await a('/api/kamo/me');
    await b('/api/kamo/me');
    await a('/api/kamo/final/bet', { date, lane: win.lane });
    await b('/api/kamo/final/bet', { date, lane: win.lane === 1 ? 2 : 1 });
    // 締切の前は作れない
    expect((await a('/api/kamo/hitcard', { date, race: 'main' })).status).toBe(400);
    clock.set('2026-11-13T21:05:00+09:00');
    expect((await b('/api/kamo/hitcard', { date, race: 'main' })).status).toBe(400);
    const made = await a<{ code: string; card: { total: number; winners: number; name: string; odds: number } }>('/api/kamo/hitcard', { date, race: 'main' });
    expect(made.status).toBe(200);
    expect(made.json.card).toMatchObject({ total: 2, winners: 1, name: win.name });
    expect((await a<{ code: string }>('/api/kamo/hitcard', { date, race: 'main' })).json.code).toBe(made.json.code);
    const png = await app.request(`/og/h/${made.json.code}.png`);
    expect(png.headers.get('content-type')).toBe('image/png');
    const html = await (await app.request(`/h/${made.json.code}`)).text();
    expect(html).toContain('2人中 1人が的中');
    expect(html).toContain(`/og/h/${made.json.code}.png`);
    // リンクから、はじめての人が来た（D152）
    const v = browserOf('192.0.2.9');
    await v('/api/kamo/me');
    expect((await v<{ invited: boolean }>('/api/kamo/invite/land', { from: `h:${made.json.code}` })).json.invited).toBe(true);
  });
});

describe('的中カードの言い方（D169）', () => {
  it('人が少ない・全員が当てた・ひとりだけ予想、では「だけ」と言わない。多ければ割合も', async () => {
    const { hitRareText } = await import('../src/pixel/hit-card.ts');
    expect(hitRareText({ total: 312, winners: 9 })).toEqual({ main: '312人中 9人だけ', sub: '当てたのは 2.9%' });
    expect(hitRareText({ total: 312, winners: 1 }).main).toBe('312人中 ひとりだけ');
    expect(hitRareText({ total: 4, winners: 2 })).toEqual({ main: '4人中 2人が的中', sub: '' });
    expect(hitRareText({ total: 6, winners: 6 }).main).toBe('6人みんな的中');
    expect(hitRareText({ total: 1, winners: 1 }).main).toBe('ひとりで予想して的中');
    expect(hitRareText({ en: true, total: 312, winners: 2 })).toEqual({ main: 'Only 2 of 312', sub: 'Only 0.6% hit it' });
  });
});
