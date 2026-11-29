/**
 * KAMO CUP のサーバーのテストの部品（D342。kamo-api.test.ts から分けた）: テスト用のサーバー・ブラウザのふり・今日の卵を引退まで走る流れ。
 */
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx as makeContext } from './helpers.ts';
import { closeSeason, newCareer, raceOptions, type Career, type Rival } from '../src/core/duckrace.ts';
import { playTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';

export const START = '2026-11-13T10:00:00+09:00';

/** テスト用のサーバー（時計を動かせる。送りすぎの制限はゆるめる）。 */
export function setup() {
  const { ctx, clock } = makeContext(START);
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
    // 今日の卵（D147）は1日のうちに続けて走るので、同じ1分に送る数が多い
    rateLimitPerMin: 10_000,
  });
  return { app, ctx, clock };
}

/** 1つのブラウザのふり。cookie を引き継いで、GET か POST を送る。 */
export function browser(app: ReturnType<typeof setup>['app'], ip = '203.0.113.5') {
  let cookie = '';
  return async (path: string, body?: unknown, raw?: string) => {
    const response = await app.request(path, {
      method: body === undefined && raw === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const set = response.headers.get('set-cookie');
    if (set) cookie = set.split(';', 1)[0]!;
    return response;
  };
}

/** その手順の次の1戦（画面と同じ選び方。いちばん下のレース・調教は順番・エサはパン・作戦は差し）。 */
export function defaultChoice(c: Career, key: string, k: number): { turn: TurnChoice; rivals?: Rival[] } {
  return {
    turn: {
      option: raceOptions(c, key).length - 1,
      training: (['run', 'swim', 'fly', 'rest'] as const)[k % 4]!,
      food: 'pan',
      ...(c.stage === 'maiden' ? {} : { tactic: 'sashi' as const }),
    },
  };
}

/** 画面と同じように、鍵を使って引退まで遊ぶ（選び方は defaultChoice）。 */
export function playLocally(key: string, date: string, name = 'ガー子'): { c: Career; turns: TurnChoice[] } {
  let c: Career = { ...newCareer(date, key), name };
  const turns: TurnChoice[] = [];
  while (c.stage !== 'retired') {
    const { turn } = defaultChoice(c, key, turns.length);
    turns.push(turn);
    c = playTurn(c, key, turn).career;
  }
  return { c, turns };
}

export const QUIZ = { section: 'swim', weather: 'ame', trait: 'majime' } as const;

/** サーバーに残ったシーズンから、画面と同じようにカモを作りなおす（自動マッチングの相手と、21時の G1 の組もふくむ）。 */
export function replaySeason(
  key: string,
  week: string,
  name: string,
  v: { turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace> },
): Career {
  let c: Career = { ...newCareer(week, key), name };
  for (const t of v.turns) c = playTurn(c, key, t, false, t.match ? (v.matches[String(t.match)] ?? []) : [], t.cup ? v.cups[String(t.cup)] : undefined).career;
  return c;
}

/** その週の初めから k 日目の日付。 */
export const dayOf = (week: string, k: number) => new Date(Date.parse(`${week}T00:00:00Z`) + k * 86_400e3).toISOString().slice(0, 10);

/** season の選び方（name: カモの名前・choose: 1戦ごとの選び方・play: 決まった手順・adjust: 送る前に1戦の手順を変える）。 */
interface SeasonOptions {
  name?: string;
  choose?: (c: Career, key: string, k: number) => { turn: TurnChoice; rivals?: Rival[] };
  play?: (key: string, week: string) => { c: Career; turns: TurnChoice[] };
  adjust?: (t: TurnChoice, k: number) => TurnChoice;
}

/** 1戦ぶんの枠をとって送る（受け付けられたら true）。 */
async function sendTurn(b: ReturnType<typeof browser>, week: string, name: string, turn: TurnChoice): Promise<boolean> {
  await b('/api/kamo/season/slot', { kind: 'free' });
  return (await b('/api/kamo/season/turn', { week, name, turn })).status === 200;
}

/** 決まった手順を、出走表が決まったあと（20時40分）にそのまま送る（はねられたらそこまで）。送れた手順を返す。 */
async function sendFixed(
  s: ReturnType<typeof setup>,
  b: ReturnType<typeof browser>,
  week: string,
  name: string,
  fixed: TurnChoice[],
  opt: SeasonOptions,
): Promise<TurnChoice[]> {
  s.clock.set(`${week}T20:40:00+09:00`);
  await b('/api/kamo/season');
  const turns: TurnChoice[] = [];
  for (const [k, original] of fixed.entries()) {
    const t = opt.adjust ? opt.adjust(original, k) : original;
    if (!(await sendTurn(b, week, name, t))) break;
    turns.push(t);
  }
  return turns;
}

/** 画面と同じように1戦ずつ選んで送る。G1 で夜を待つことになったら、21時5分にして夜の KAMO CUP をサーバーに走らせる。 */
async function playLive(
  s: ReturnType<typeof setup>,
  b: ReturnType<typeof browser>,
  me: { key: string; today: string },
  name: string,
  opt: SeasonOptions,
): Promise<{ c: Career; turns: TurnChoice[] }> {
  const week = me.today;
  let c: Career = { ...newCareer(week, me.key), name };
  let turns: TurnChoice[] = [];
  s.clock.set(`${week}T10:00:00+09:00`);
  for (let guard = 0; guard < 14 && c.stage !== 'retired'; guard++) {
    if (c.stage === 'kessho' && ((await (await b('/api/kamo/season')).json()) as { g1Wait: boolean }).g1Wait) {
      // 21時の KAMO CUP（ひとりの夜は、足りない分を埋めた G1）。発走のあとに開くと、サーバーが走らせて残す
      s.clock.set(`${week}T21:05:00+09:00`);
      const v = (await (await b('/api/kamo/season')).json()) as { turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace> };
      turns = v.turns;
      c = replaySeason(me.key, week, name, v);
      continue;
    }
    const pick = (opt.choose ?? defaultChoice)(c, me.key, turns.length);
    const t = opt.adjust ? opt.adjust(pick.turn, turns.length) : pick.turn;
    if (!(await sendTurn(b, week, name, t))) break;
    turns.push(t);
    c = playTurn(c, me.key, t, false, pick.rivals ?? []).career;
  }
  return { c, turns };
}

/**
 * 今日の卵（D147）を、画面と同じように続けて走る。G1 に上がって夜を待つことになったら、21時5分にして、夜の KAMO CUP をサーバーが走らせる。
 * 今夜の出走表が決まったあとに G1 に上がったら、その場で CPU の G1 を走る（画面と同じ）。時計は元に戻す。最後に、引退の記録を送る run() を返す。
 * play を渡すと、その手順をそのまま送る（はねられたらそこまで）。そのときは、出走表が決まったあと（20時40分）に走るので、G1 はその場の CPU の G1。
 */
export async function season(s: ReturnType<typeof setup>, b: ReturnType<typeof browser>, opt: SeasonOptions = {}) {
  const me = (await (await b('/api/kamo/me')).json()) as { key: string; today: string };
  const week = me.today;
  const name = opt.name ?? 'ガー子';
  const saved = s.clock.t;
  const fixed = opt.play ? opt.play(me.key, week) : null;
  const played = fixed ? { c: fixed.c, turns: await sendFixed(s, b, week, name, fixed.turns, opt) } : await playLive(s, b, me, name, opt);
  s.clock.t = saved;
  const turns = played.turns;
  // 終わらなかったカモは、次の日に「走った分で終える」形で送る（日が終わったカモと同じ。D147）
  const stuck = !fixed && played.c.stage !== 'retired';
  const c = stuck ? closeSeason(played.c) : played.c;
  const run = async (extra: Record<string, unknown> = {}) => {
    const now = s.clock.t;
    if (stuck) s.clock.set(`${dayOf(week, 1)}T10:00:00+09:00`);
    const response = await b('/api/kamo/run', { date: week, eggNo: 0, name, turns, quiz: QUIZ, ...extra });
    s.clock.t = now;
    return response;
  };
  return { ...me, week, c, turns, run };
}
