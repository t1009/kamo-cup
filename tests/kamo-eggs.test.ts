/**
 * 1日に何羽でも（D213）のサーバーのテスト。持ち主の「卵をもっとあけられるようにしてないの？」。
 * 今日のカモが引退したら（引退の記録を送ったら）、すぐ次の卵を割れる。何羽目でも今日の卵と同じ決まり。
 * 今日の順位は、その人のその日いちばんよいカモで数える（2026-11-21 まで。11-22 からは1羽目だけ。tests/kamo-first-egg.test.ts）。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 60_000 });

const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;
const DAY = '2026-11-21';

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

type B = ReturnType<typeof browser>;

interface Season {
  eggNo: number;
  name: string | null;
  turns: TurnChoice[];
  races: number;
  prize: number;
  finished: boolean;
  runId: number | null;
}

interface Run {
  id: number;
  egg_no: number;
  name: string;
  score: number;
  prize: number;
  created_at: string;
  rank: { total: number } | null;
}

/** 今日の卵のようす。 */
const seasonOf = async (b: B) => (await (await b('/api/kamo/season')).json()) as Season;
/** 手もちの pt。 */
const ptOf = async (b: B) => ((await (await b('/api/kamo/wallet')).json()) as { pt: number }).pt;

/** 今日のカモを n 戦走らせる（ひと休み・パン）。 */
async function race(b: B, name: string, n: number): Promise<TurnChoice[]> {
  const turns: TurnChoice[] = [];
  for (let k = 0; k < n; k++) {
    const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    expect((await b('/api/kamo/season/turn', { week: DAY, name, turn: t })).status).toBe(200);
    turns.push(t);
  }
  return turns;
}

/** 「引退させる」で引退の記録を送る。 */
async function retire(b: B, eggNo: number, name: string, turns: TurnChoice[]): Promise<Response> {
  return b('/api/kamo/run', { date: DAY, eggNo, name, turns, quiz: QUIZ, retire: true });
}

describe('引退したら次の卵（D213）', () => {
  it('まだ1羽も育てていない・引退していないうちは、次の卵を割れない', async () => {
    const b = browser(setup(DAY));
    expect((await b('/api/kamo/season/next-egg', {})).status).toBe(400);
    await race(b, 'ガー子', 1);
    expect((await b('/api/kamo/season/next-egg', {})).status).toBe(400);
    expect((await seasonOf(b)).eggNo).toBe(0);
  });

  it('引退したら2羽目の卵。賞金は2羽の分が手もちの pt に入り、引退の記録は卵ごと。今日の順位はいちばんよいカモ', async () => {
    const b = browser(setup(DAY));
    // 1羽目: 2戦走って引退
    const t0 = await race(b, 'ガー子', 2);
    const r0 = await retire(b, 0, 'ガー子', t0);
    expect(r0.status).toBe(200);
    const run0 = (await r0.json()) as Run;
    expect(run0.egg_no).toBe(0);
    const s0 = await seasonOf(b);
    expect(s0.finished).toBe(true);
    expect(s0.runId).toBe(run0.id);
    const pt0 = await ptOf(b);

    // 次の卵
    const n = await b('/api/kamo/season/next-egg', {});
    expect(n.status).toBe(200);
    const s1 = (await n.json()) as Season;
    expect(s1.eggNo).toBe(1);
    expect(s1.races).toBe(0);
    expect(s1.turns).toEqual([]);
    expect(s1.name).toBeNull();
    expect(s1.finished).toBe(false);
    expect(s1.runId).toBeNull();
    expect(s1.prize).toBe(0);
    // 引退する前に、もう1つは割れない
    expect((await b('/api/kamo/season/next-egg', {})).status).toBe(400);
    // 親を選べるのは1羽目だけ（2羽目で変えると、1羽目の記録とずれる）
    expect((await b('/api/kamo/season/parents', { sire: null, dam: null })).status).toBe(400);
    // 2羽目の自動マッチングも受け付ける（1羽目の番号では受け付けない）
    expect((await b('/api/kamo/match', { date: DAY, eggNo: 1, raceNo: 0, stage: 'maiden' })).status).toBe(200);
    expect((await b('/api/kamo/match', { date: DAY, eggNo: 0, raceNo: 0, stage: 'maiden' })).status).toBe(400);

    // 2羽目: 2戦。1戦ごとの賞金は、1羽目の pt に足されていく（1羽目の賞金の記帳とぶつからない）
    const t1 = await race(b, 'ピー太', 2);
    const s2 = await seasonOf(b);
    expect(s2.eggNo).toBe(1);
    expect(s2.name).toBe('ピー太');
    expect(s2.races).toBe(2);
    expect(await ptOf(b)).toBe(pt0 + s2.prize);
    // 2羽目の手順は、1羽目の番号では送れない
    expect((await b('/api/kamo/run', { date: DAY, eggNo: 2, name: 'ピー太', turns: t1, quiz: QUIZ, retire: true })).status).toBe(400);
    const r1 = await retire(b, 1, 'ピー太', t1);
    expect(r1.status).toBe(200);
    const run1 = (await r1.json()) as Run;
    expect(run1.egg_no).toBe(1);
    expect(run1.id).not.toBe(run0.id);
    // 順位の人数は、人で数える（同じ人の2羽は1人）
    expect(run1.rank?.total).toBe(1);
    // 1羽目をもう一度送っても、前の記録が返る（二重送信に強い）
    const again = (await (await retire(b, 0, 'ガー子', t0)).json()) as Run;
    expect(again.id).toBe(run0.id);

    // 今日の順位: その人のいちばんよいカモ（点 → 賞金 → 先に引退した順）
    const best = [run0, run1].sort((x, y) => y.score - x.score || y.prize - x.prize || x.created_at.localeCompare(y.created_at))[0]!;
    // 点も賞金も引退の時刻（テストの時計は止まっている）も同じなら、どちらも「いちばんよいカモ」（D279。たまに落ちていた）
    const bests = [run0, run1].filter((r) => r.score === best.score && r.prize === best.prize && r.created_at === best.created_at).map((r) => r.name);
    const week = (await (await b('/api/kamo/week')).json()) as { rows: { duck: string; me: boolean }[]; total: number; mine: { duck: string } | null };
    expect(week.total).toBe(1);
    expect(week.rows.length).toBe(1);
    expect(bests).toContain(week.mine?.duck);

    // 3羽目も割れる（いくつでも）
    const s3 = (await (await b('/api/kamo/season/next-egg', {})).json()) as Season;
    expect(s3.eggNo).toBe(2);
    // 3羽目が走りはじめる前でも、今日の順位はいちばんよいカモのまま
    const week2 = (await (await b('/api/kamo/week')).json()) as { mine: { duck: string } | null };
    expect(bests).toContain(week2.mine?.duck);
  });

  it('自分で引退させたカモは、開き直しても引退したまま（もう走れない）', async () => {
    const b = browser(setup(DAY));
    const t0 = await race(b, 'ガー子', 2);
    expect((await retire(b, 0, 'ガー子', t0)).status).toBe(200);
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(400);
    expect((await b('/api/kamo/season/turn', { week: DAY, name: 'ガー子', turn: { option: 0, training: 'rest', food: 'pan' } })).status).toBe(400);
  });
});
