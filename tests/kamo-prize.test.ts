/**
 * 賞金は1戦ごとに手もちの pt に入る（D210）のテスト。仮想ユーザーのレビューの「賞金をもらったのに、上の pt もお店も 0 のまま」。
 * 引退のときは、もう入れた賞金を引いて、珍しさの分だけを足す（二重に入らない）。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';
import { rarityPoints } from '../src/core/duckrace.ts';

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

describe('賞金は1戦ごとに pt へ', () => {
  it('1戦走るごとに、そのレースの賞金が手もちの pt に入る。引退のときは珍しさの分だけ足す', async () => {
    const b = browser(setup('2026-11-23'));
    const me = (await (await b('/api/kamo/me')).json()) as { today: string };
    const pt = async () => ((await (await b('/api/kamo/wallet')).json()) as { pt: number }).pt;
    const prizeOf = async () => ((await (await b('/api/kamo/season')).json()) as { prize?: number; turns: TurnChoice[] }).prize ?? -1;
    expect(await pt()).toBe(0);
    const turns: TurnChoice[] = [];
    for (let k = 0; k < 3; k++) {
      const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
      await b('/api/kamo/season/slot', { kind: 'free' });
      expect((await b('/api/kamo/season/turn', { week: me.today, name: 'ガー子', turn: t })).status).toBe(200);
      turns.push(t);
      // 1戦ごとに、ここまでの賞金と手もちの pt が同じ
      expect(await pt()).toBe(await prizeOf());
    }
    const before = await pt();
    const run = (await (await b('/api/kamo/run', { date: me.today, eggNo: 0, name: 'ガー子', turns, quiz: QUIZ, retire: true })).json()) as {
      prize: number;
      top_percent: number;
    };
    // 引退で入るのは珍しさの分だけ（賞金はもう入っている）
    const after = await pt();
    // （賞金が 0 の1羽でも確かめられるよう、増えた分が珍しさの pt と同じかで見る。前は「賞金より少ない」で見ていて、賞金 0 のカモで落ちた）
    expect(after - before).toBe(rarityPoints(run.top_percent));
  });
});
