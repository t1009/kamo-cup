/**
 * 毎時の予想レースの的中カード（D227）のテスト。21時の予想レースをやめたので、「〇人中△人だけ」のカードは毎時の予想レースから作る。
 * 当てた人だけが作れ、合言葉で開ける。カードには日付と時・レースの名前・当てたカモ・倍率・予想した人数と当てた人数。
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

/** 予想の画面（ひとつ前のレースの結果だけ見る）。 */
interface Hub {
  last: { race: string; closed: boolean; result: { winnerLane: number } | null; counts: number[]; odds: number[] } | null;
}

describe('毎時の予想レースの的中カード（D227）', () => {
  it('当てた人は的中カードを作れ、合言葉で開ける。当てていない人は作れない', async () => {
    const s = setup('10:20');
    const race = 'h:' + DAY + ':11';
    const ps = Array.from({ length: 10 }, (_, i) => pidN(40 + i));
    for (const [i, p] of ps.entries()) expect((await pick(s, p, race, i + 1)).status).toBe(200);
    s.clock.set(DAY + 'T11:01:00+09:00');
    const hub = (await (await browser(s, ps[0]!)('/api/kamo/predict')).json()) as Hub;
    const win = hub.last!.result!.winnerLane;
    const winner = ps[win - 1]!;
    const loser = ps[win % ps.length]!;
    expect((await browser(s, loser)('/api/kamo/hitcard', { race })).status).toBe(400);
    const res = await browser(s, winner)('/api/kamo/hitcard', { race });
    expect(res.status).toBe(200);
    const made = (await res.json()) as {
      code: string;
      card: { raceName: string; dayLabel: string; lane: number; odds: number; total: number; winners: number };
    };
    expect(made.card.raceName).toBe('毎時の予想レース');
    expect(made.card.dayLabel).toBe('11月23日 11時');
    expect(made.card.lane).toBe(win);
    // 人数は予想の画面と同じ数え方（同じ回線のまとまりからは3人まで。D160）
    const winners = Math.max(1, hub.last!.counts[win - 1]!);
    expect(made.card.winners).toBe(winners);
    expect(made.card.total).toBe(
      Math.max(
        hub.last!.counts.reduce((a, b) => a + b, 0),
        winners,
      ),
    );
    expect(made.card.odds).toBe(hub.last!.odds[win - 1]);
    // 同じレースなら、同じ合言葉
    expect(((await (await browser(s, winner)('/api/kamo/hitcard', { race })).json()) as { code: string }).code).toBe(made.code);
    const opened = await s.app.request('/api/kamo/hitcard/' + made.code);
    expect(opened.status).toBe(200);
    expect(((await opened.json()) as { card: { lane: number } }).card.lane).toBe(win);
  });
});

describe('予想の実績を毎時の予想レースで数える（D227）', () => {
  it('毎時の予想レースを当てると「はじめての的中」。予想した数にも入る', async () => {
    const s = setup('10:20');
    const race = 'h:' + DAY + ':11';
    const ps = Array.from({ length: 10 }, (_, i) => pidN(60 + i));
    for (const [i, p] of ps.entries()) expect((await pick(s, p, race, i + 1)).status).toBe(200);
    s.clock.set(DAY + 'T11:01:00+09:00');
    const hub = (await (await browser(s, ps[0]!)('/api/kamo/predict')).json()) as Hub;
    const winner = ps[hub.last!.result!.winnerLane - 1]!;
    // 財布を開くと、的中が足される
    await browser(s, winner)('/api/kamo/wallet');
    const t = (await (await browser(s, winner)('/api/kamo/titles')).json()) as { titles: { id: string; earned: boolean }[] };
    expect(t.titles.find((x) => x.id === 'hit1')?.earned).toBe(true);
  });
});

describe('もう取れない実績（D227）', () => {
  it('2連単・ワイドの実績は、取っていない人には出さず、数（〇/全部）にも入れない', async () => {
    const s = setup('10:20');
    const t = (await (await browser(s, pidN(80))('/api/kamo/titles')).json()) as { titles: { id: string }[]; total: number };
    for (const id of ['exacta1', 'exacta5', 'wide5']) expect(t.titles.some((x) => x.id === id)).toBe(false);
    expect(t.total).toBe(t.titles.length);
  });
});
