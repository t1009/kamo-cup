/**
 * 着せ替え（かぶりもの。D214）のサーバーのテスト。pt で買い、つけ・はずしができる。
 * 見た目だけで、記録の見た目の番号・点は変わらない（AGENTS.md: 課金や pt の使い道は、点・順位に影響させない）。
 * 引退の記録には、そのときのかぶりものが飾りとして残り、引退カードの絵（OGP）はかぶった姿で描く。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';
import { careerScore, dressedLook, lookParts, makeAbility, newCareer, rng, type Rival } from '../src/core/duckrace.ts';
import { credit } from '../src/server/kamowallet.ts';
import { cardDataOf, recordRaces, replayRun, type PublicRun } from '../src/server/kamo.ts';

vi.setConfig({ testTimeout: 60_000 });

const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;

/** 版2の日（2026-11-23）の朝10時のテスト用サーバー。 */
function setup() {
  const { ctx } = makeCtx('2026-11-23T10:00:00+09:00');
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
  return { app, ctx };
}

/** 1つのブラウザのふり（cookie を引き継ぐ）。 */
function browser(app: ReturnType<typeof setup>['app']) {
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

/** そのブラウザのプレイヤーの番号（数える出来事を1つ送って、記録から読む）。 */
async function pidOf(s: ReturnType<typeof setup>, b: ReturnType<typeof browser>): Promise<string> {
  await b('/api/kamo/ev', { name: 'open' });
  const rows = await s.ctx.db.all<{ player_id: string }>("SELECT player_id FROM kamo_count_seen WHERE name = 'open'");
  return rows[rows.length - 1]!.player_id;
}

interface W {
  pt: number;
  owned: string[];
  equip: { frame?: string; stage?: string; hat?: string };
}

describe('着せ替え（かぶりもの）', () => {
  it('pt で買うと減り、すぐにかぶる。持っていないものはかぶれない。はずすと生まれつきにもどる', async () => {
    const s = setup();
    const b = browser(s.app);
    await b('/api/kamo/me');
    // pt がなければ買えない
    expect((await b('/api/kamo/shop/buy', { id: 'hat5' })).status).toBe(400);
    await credit(s.ctx, await pidOf(s, b), 'test', '1', 2000);
    const w1 = (await (await b('/api/kamo/shop/buy', { id: 'hat5' })).json()) as W;
    expect(w1.pt).toBe(2000 - 800);
    expect(w1.owned).toEqual(['hat5']);
    expect(w1.equip.hat).toBe('hat5');
    // 財布を読みなおしても同じ
    expect(((await (await b('/api/kamo/wallet')).json()) as W).equip.hat).toBe('hat5');
    // 持っていないかぶりものはかぶれない
    expect((await b('/api/kamo/shop/equip', { slot: 'hat', id: 'hat1' })).status).toBe(400);
    // 場所がちがう品は、かぶれない
    expect((await b('/api/kamo/shop/equip', { slot: 'hat', id: 'frame-kin' })).status).toBe(400);
    // もう1つ買うと、そちらをかぶる。前のものにもどせる
    expect(((await (await b('/api/kamo/shop/buy', { id: 'hat1' })).json()) as W).equip.hat).toBe('hat1');
    expect(((await (await b('/api/kamo/shop/equip', { slot: 'hat', id: 'hat5' })).json()) as W).equip.hat).toBe('hat5');
    // はずす（生まれつきにもどす）
    const w2 = (await (await b('/api/kamo/shop/equip', { slot: 'hat', id: null })).json()) as W;
    expect(w2.equip.hat).toBeUndefined();
    expect(w2.pt).toBe(2000 - 800 - 300);
  });

  it('引退の記録にかぶりものが残り、カードの絵はかぶった姿。記録の見た目の番号と点は変わらない', async () => {
    const s = setup();
    const b = browser(s.app);
    const me = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
    await credit(s.ctx, await pidOf(s, b), 'test', '1', 1000);
    await b('/api/kamo/shop/buy', { id: 'hat5' });
    // 生まれつきの見た目（画面と同じように、鍵から作る）
    const born = newCareer(me.today, me.key).look;
    const turns: TurnChoice[] = [];
    for (let k = 0; k < 3; k++) {
      const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
      await b('/api/kamo/season/slot', { kind: 'free' });
      expect((await b('/api/kamo/season/turn', { week: me.today, name: 'ガー子', turn: t })).status).toBe(200);
      turns.push(t);
    }
    const input = { date: me.today, eggNo: 0, name: 'ガー子', turns, quiz: QUIZ, retire: true };
    const res = await b('/api/kamo/run', input);
    expect(res.status, await res.clone().text()).toBe(200);
    const run = (await res.json()) as PublicRun & { id: number };
    // 記録の見た目は生まれつき（図鑑・肩書き・ゴーストはこの番号を使う）
    expect(run.look).toBe(born);
    expect(JSON.parse(run.deco ?? '{}')).toEqual({ hat: 'hat5' });
    // 点は、かぶりものなしで手順を再現したものと同じ
    const rows = await s.ctx.db.all<{ id: number; race_no: number; rivals: string }>('SELECT id, race_no, rivals FROM kamo_match WHERE date = ?', me.today);
    const matches = new Map(rows.map((r) => [r.id, { raceNo: r.race_no, rivals: JSON.parse(r.rivals) as Rival[] }]));
    expect(run.score).toBe(careerScore(replayRun(me.key, input, s.ctx.words.ng, matches, true).career));
    // カードの絵はかぶった姿（王冠＝5番）。体の色と頭の模様は生まれつき
    const d = cardDataOf(run, '');
    expect(lookParts(d.look)).toEqual({ ...lookParts(born), hat: 5 });
    // カードの戦績（D241）: 「3戦〇勝」
    expect(d.record).toMatch(/^3戦\d勝$/);
    // 隠れていた答え（D355。前は伏せていた）: 記録とカードに、得意（区間と天気）と性格
    expect(run.answer?.sections.length).toBeGreaterThanOrEqual(1);
    expect(d.answer?.strong).toMatch(/^[陸水空](・[陸水空])*・(晴れ|雨|風)$/);
    expect(d.answer?.nature.length).toBeGreaterThan(0);
    expect((await b(`/og/k/${run.id}.png`)).status).toBe(200);
  });

  it('ほかの人の相手として残る姿（ゴースト）は、かぶりものをかぶった見た目（D217）', async () => {
    const s = setup();
    const b = browser(s.app);
    await b('/api/kamo/me');
    const playerId = await pidOf(s, b);
    await credit(s.ctx, playerId, 'test', '1', 1000);
    await b('/api/kamo/shop/buy', { id: 'hat5' });
    const rival: Rival = { name: 'ガー子', look: 12, ability: makeAbility(rng(1), 0), cond: 0, tactic: 'jizai', owner: 'たぬき' };
    await recordRaces(s.ctx, { playerId, deviceId: 'd', networkKey: 'n' }, '2026-11-23', [{ stage: 'kessho', rival }], [], [], '2026-11-23T01:00:00.000Z');
    const ghost = await s.ctx.db.get<{ rival: string }>('SELECT rival FROM kamo_ghost WHERE owner_player_id = ?', playerId);
    expect((JSON.parse(ghost!.rival) as Rival).look).toBe(dressedLook(12, 5));
  });
});
