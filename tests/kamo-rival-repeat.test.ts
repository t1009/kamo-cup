/**
 * 同じライバルに当たりすぎない（D291）のテスト。持ち主の「宿敵にあたりすぎなんよ。ムクベエとポコ兵衛に当たりすぎてて」。
 * 人が少ないうちは、同じ段を走ったほかの人のカモが数羽しかなく、同じカモが毎レースのように出走表に入っていた。宿敵の札も、3回に1回ほど前に出していた。
 * → 同じカモ（持ち主と名前）は1日に MAX_SAME_RIVAL_PER_DAY 回まで（こえたら CPU で埋める）。宿敵の札は、D409 でやめた。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { MAX_SAME_RIVAL_PER_DAY } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { makeAbility, rng, type Rival, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, FIELD_RULES, rulesFrom } from '../src/core/duckrules.ts';

const DAY = '2026-11-23';
const ME = 'b1'.padStart(32, '0');

/** テスト用のサーバーと、DB に直接ゴースト（同じ名前のカモの、戦数ごとの記録）を入れる道具。 */
function setup(day = DAY) {
  const { ctx } = makeCtx(`${day}T10:00:00+09:00`);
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
  /** owner のカモ name の、runs 戦走ったときのゴースト（stage は、走ったクラス）。 */
  const ghost = (owner: string, name: string, runs: number, stage: Stage = 'maiden') => {
    const rival: Rival = {
      name,
      look: runs,
      ability: makeAbility(rng(runs + 1), 0),
      cond: 0,
      tactic: 'jizai',
      owner: 'となりのたぬき',
      record: { runs, wins: 0, main: null },
    };
    return ctx.db.run(
      'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
      day,
      stage,
      owner,
      JSON.stringify(rival),
      new Date().toISOString(),
    );
  };
  return { app, ghost };
}

/** raceNo 戦目の相手を決める。 */
async function rivalsAt(app: ReturnType<typeof setup>['app'], raceNo: number, stage: Stage = 'maiden', date = DAY): Promise<Rival[]> {
  const cookie = `kc_pid=${ME}`;
  await app.request('/api/kamo/season', { headers: { cookie } });
  const res = await app.request('/api/kamo/match', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ date, eggNo: 0, raceNo, stage }),
  });
  expect(res.status, await res.clone().text()).toBe(200);
  return ((await res.json()) as { rivals: Rival[] }).rivals;
}

describe('同じライバルに当たりすぎない（D291）', () => {
  it('同じカモ（持ち主と名前）は、1日に MAX_SAME_RIVAL_PER_DAY 回まで', async () => {
    const { app, ghost } = setup();
    for (let k = 0; k <= 9; k++) {
      await ghost('owner-a', 'ムクベエ', k);
      await ghost('owner-b', 'ポコ兵衛', k);
    }
    const seen: string[] = [];
    for (let n = 0; n < 9; n++) seen.push(...(await rivalsAt(app, n)).map((r) => r.name));
    expect(seen.filter((x) => x === 'ムクベエ').length).toBeLessThanOrEqual(MAX_SAME_RIVAL_PER_DAY);
    expect(seen.filter((x) => x === 'ポコ兵衛').length).toBeLessThanOrEqual(MAX_SAME_RIVAL_PER_DAY);
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe('相手の数は、その日の羽数に合わせる（版32。D442）', () => {
  it.each([
    ['G1', 'kessho', rulesFrom(FIELD_RULES), 9],
    ['G2', 'g2', rulesFrom(FIELD_RULES), 9],
    ['G3', 'junkessho', rulesFrom(FIELD_RULES), 7],
    ['前の日の G1', 'kessho', dayBeforeRules(FIELD_RULES), 7],
  ] as const)('%s', async (_, stage, day, count) => {
    const { app, ghost } = setup(day);
    for (let k = 0; k < 12; k++) await ghost(`owner-${String(k)}`, `カモ${String(k)}`, 5, stage);
    const rivals = await rivalsAt(app, 5, stage, day);
    expect(rivals.filter((x) => !x.favorite)).toHaveLength(count);
  });
});
