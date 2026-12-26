/**
 * 順位は1羽目で・2羽目からの賞金の pt は3分の1（D221）のサーバーのテスト。
 * 2026-11-22 の卵から: 今日の順位と上位〇%（人と比べる順位）は1羽目だけ。2羽目からの賞金は3分の1が手もちの pt に入り、珍しさ pt はない。
 * 2羽目からは何羽でも遊べる（おかわり）。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { planCards } from '../src/core/duckplan.ts';
import { ANY_EGG_RANK_FROM, newCareer, prizePt } from '../src/core/duckrace.ts';

vi.setConfig({ testTimeout: 60_000 });

const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;
const DAY = '2026-11-23';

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

/** 1つのブラウザのふり（cookie を引き継ぐ）。プレイヤーの番号は決めておく（毎回同じ結果になるように）。 */
function browser(app: ReturnType<typeof setup>, pid = 'f1e9'.padStart(32, '0')) {
  let cookie = `kc_pid=${pid}`;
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
async function race(b: B, name: string, n: number, day = DAY): Promise<TurnChoice[]> {
  const turns: TurnChoice[] = [];
  for (let k = 0; k < n; k++) {
    const t: TurnChoice = { option: 0, training: 'rest', food: 'pan' };
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    expect((await b('/api/kamo/season/turn', { week: day, name, turn: t })).status).toBe(200);
    turns.push(t);
  }
  return turns;
}

/** 「引退させる」で引退の記録を送る。 */
async function retire(b: B, eggNo: number, name: string, turns: TurnChoice[], day = DAY): Promise<Response> {
  return b('/api/kamo/run', { date: day, eggNo, name, turns, quiz: QUIZ, retire: true });
}

describe('順位は1羽目で・2羽目からの賞金の pt は3分の1（D221）', () => {
  it('2羽目は順位に入らず、今日の順位は1羽目のまま。2羽目の賞金は3分の1が pt に入り、珍しさ pt はない', async () => {
    const b = browser(setup(DAY));
    const t0 = await race(b, 'ガー子', 2);
    const r0 = await retire(b, 0, 'ガー子', t0);
    expect(r0.status).toBe(200);
    const run0 = (await r0.json()) as Run;
    expect(run0.rank?.total).toBe(1);
    expect((await b('/api/kamo/season/next-egg', {})).status).toBe(200);
    const pt0 = await ptOf(b);

    // 2羽目: 1戦ごとの賞金は3分の1だけ pt に入る
    // プレイヤーの番号は毎回でたらめなので、賞金が入るまで走らせる（未勝利のまま7戦で引退しないよう、6戦まで）
    const t1: TurnChoice[] = [];
    let s1 = await seasonOf(b);
    for (let k = 0; k < 6 && s1.prize === 0; k++) {
      t1.push(...(await race(b, 'ピー太', 1)));
      s1 = await seasonOf(b);
    }
    expect(s1.prize).toBeGreaterThan(0);
    expect(await ptOf(b)).toBe(pt0 + prizePt(DAY, 1, s1.prize));
    // 2羽目を引退させても、人と比べる順位はつかない。引退のときに足すのは賞金の残り（3分の1の分）だけ
    const r1 = await retire(b, 1, 'ピー太', t1);
    expect(r1.status).toBe(200);
    const run1 = (await r1.json()) as Run;
    expect(run1.rank).toBeNull();
    expect(await ptOf(b)).toBe(pt0 + prizePt(DAY, 1, run1.prize));

    // 今日の順位は1羽目（2羽目のほうが点が高くても）
    const week = (await (await b('/api/kamo/week')).json()) as { rows: { duck: string }[]; total: number; mine: { duck: string } | null };
    expect(week.total).toBe(1);
    expect(week.mine?.duck).toBe('ガー子');
    expect(week.rows.map((r) => r.duck)).toEqual(['ガー子']);
  });

  it('1羽目が走っているあいだは、走っている1羽目で順位に入る', async () => {
    const b = browser(setup(DAY));
    await race(b, 'ガー子', 1);
    const week = (await (await b('/api/kamo/week')).json()) as { mine: { duck: string } | null };
    expect(week.mine?.duck).toBe('ガー子');
  });
});

/** 札の日（版19から）の1戦目の手順。 */
const firstCard = (key: string, eggNo: number): TurnChoice => {
  const [card] = planCards(newCareer(ANY_EGG_RANK_FROM, key, eggNo), key);
  return { plan: card!.plan, option: card!.option, training: card!.training, food: card!.food };
};

/** その卵のカモの、1戦目の着順。 */
const firstPlace = (key: string, eggNo: number): number =>
  playTurn(newCareer(ANY_EGG_RANK_FROM, key, eggNo), key, firstCard(key, eggNo)).career.races[0]!.place;
/** 1羽目が4着以下、2羽目が1着になる人（2羽目のほうが順位の点が高い）。 */
async function secondWins(): Promise<{ pid: string; key: string }> {
  for (let k = 1; ; k++) {
    const pid = k.toString(16).padStart(32, '0');
    const key = await kamoKey('salt', pid);
    if (firstPlace(key, 0) > 3 && firstPlace(key, 1) === 1) return { pid, key };
  }
}

describe('どの卵でも順位に入る（D413）', () => {
  it('2羽目も人と比べる順位がつき、賞金はそのまま pt に入り、今日の順位はいちばんよいカモで決まる', async () => {
    const day = ANY_EGG_RANK_FROM;
    const { pid, key } = await secondWins();
    const b = browser(setup(day), pid);
    const runs: Run[] = [];
    for (const [eggNo, name] of ['ガー子', 'ピー太'].entries()) {
      if (eggNo > 0) expect((await b('/api/kamo/season/next-egg', {})).status).toBe(200);
      const before = await ptOf(b);
      const turn = firstCard(key, eggNo);
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week: day, name, turn })).status).toBe(200);
      expect(await ptOf(b)).toBe(before + (await seasonOf(b)).prize);
      const response = await retire(b, eggNo, name, [turn], day);
      expect(response.status).toBe(200);
      runs.push((await response.json()) as Run);
    }
    expect(runs.map((r) => r.rank?.total)).toEqual([1, 1]);
    expect(runs[1]!.score).toBeGreaterThan(runs[0]!.score);
    const week = (await (await b('/api/kamo/week')).json()) as { rows: { duck: string }[]; total: number };
    expect(week.total).toBe(1);
    expect(week.rows.map((r) => r.duck)).toEqual(['ピー太']);
  });
});
