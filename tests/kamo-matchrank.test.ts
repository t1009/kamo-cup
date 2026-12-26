/**
 * 相手のゴーストは、同じくらいの戦数のときのもの（D250）のテスト。持ち主の「未勝利クラスなのにライバルがクラスレベル以上の強さだったりする」。
 * 未勝利戦を7〜8戦走って調教で育ったゴースト（能力の合計 19.6。卵のはじめは 15）が、1〜2戦目のカモの相手に入っていた（いちばん新しいゴーストを先に選んでいた）。
 * → 自分の戦数に近いときのゴーストを選ぶ。離れすぎたゴーストしかいなければ、入れずに CPU で埋める。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { rulesFrom, YOUNG_RULES } from '../src/core/duckrules.ts';
import { makeAbility, rng, type Rival } from '../src/core/duckrace.ts';

const DAY = '2026-11-23';

/** テスト用のサーバーと、DB に直接ゴーストを入れる道具。 */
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
  /** owner のカモの、runs 戦走ったときの未勝利戦のゴースト（能力は戦数ぶん育てたことにする）。 */
  const ghost = (owner: string, runs: number) => {
    const a = makeAbility(rng(runs + 1), 0);
    const rival: Omit<Rival, 'owner'> & { owner: string } = {
      name: `ゴースト${'アイウエオカキクケコ'[runs]!}`,
      look: runs,
      ability: { ...a, run: a.run + runs * 0.5 },
      cond: 0,
      tactic: 'jizai',
      owner: 'となりのたぬき',
      record: { runs, wins: 0, main: null },
    };
    return ctx.db.run(
      'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
      day,
      'maiden',
      owner,
      JSON.stringify(rival),
      new Date().toISOString(),
    );
  };
  /** player は other に負け越している（宿敵。D082）。 */
  const versus = (player: string, other: string) =>
    ctx.db.run('INSERT INTO kamo_versus (player_id, other_id, wins, losses, last_at) VALUES (?, ?, 0, 3, ?)', player, other, new Date().toISOString());
  return { app, ghost, versus };
}

/** プレイヤーの端末で、raceNo 戦目の相手を決める（stage はそのレースの段。既定は未勝利戦）。 */
async function rivalsAt(app: ReturnType<typeof setup>['app'], raceNo: number, pid = 'b1', stage = 'maiden', day = DAY): Promise<Rival[]> {
  const cookie = `kc_pid=${pid.padStart(32, '0')}`;
  await app.request('/api/kamo/season', { headers: { cookie } });
  const res = await app.request('/api/kamo/match', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ date: day, eggNo: 0, raceNo, stage }),
  });
  expect(res.status, await res.clone().text()).toBe(200);
  return ((await res.json()) as { rivals: Rival[] }).rivals;
}

describe('相手のゴーストは、同じくらいの戦数のとき（D250）', () => {
  it('同じ人のゴーストが何戦ぶんもあるとき、自分の戦数にいちばん近いときのものを選ぶ（いちばん新しい＝育ちきったものではなく）', async () => {
    const { app, ghost } = setup();
    for (let k = 0; k <= 7; k++) await ghost('owner-a', k);
    const rivals = await rivalsAt(app, 1);
    expect(rivals).toHaveLength(1);
    expect(rivals[0]!.record?.runs).toBe(1);
  });

  it('戦数が離れすぎたゴーストは、ふだんは入れない（CPU で埋める）。でも、ときどき（5回に1回くらい）強い相手として1羽まじる（持ち主の「未勝利クラスでも強いのはでる」）', async () => {
    const { app, ghost } = setup();
    await ghost('owner-a', 7);
    let mixed = 0;
    const tries = 60;
    for (let k = 0; k < tries; k++) if ((await rivalsAt(app, 0, `c${k}`)).length) mixed++;
    expect(mixed).toBeGreaterThan(0);
    expect(mixed).toBeLessThan(tries * 0.45);
  });

  it('版22の卵のデビュー戦では、同じ1戦目のときのゴーストだけが相手になる（強い相手もまざらない。D405）', async () => {
    const day = rulesFrom(YOUNG_RULES);
    const { app, ghost } = setup(day);
    await ghost('owner-a', 0);
    await ghost('owner-b', 1);
    await ghost('owner-c', 7);
    for (let k = 0; k < 30; k++) expect((await rivalsAt(app, 0, `d${String(k)}`, 'maiden', day)).map((x) => x.record?.runs)).toEqual([0]);
    // 2戦目は前のまま
    expect((await rivalsAt(app, 1, 'e1', 'maiden', day)).length).toBeGreaterThan(1);
  });

  it('デビュー戦では、リスナー参戦（D243）の仲間のカモも、1戦目のときのものだけ。新しい順に並んだ2戦目からのゴーストに押し出されない（D405）', async () => {
    const day = rulesFrom(YOUNG_RULES);
    const { app, ghost } = setup(day);
    const [host, fan] = ['a1', 'a2'].map((pid) => pid.padStart(32, '0')) as [string, string];
    const post = (pid: string, path: string, body: unknown) =>
      app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', cookie: `kc_pid=${pid}` }, body: JSON.stringify(body) });
    const { code } = (await (await post(host, '/api/kamo/room', {})).json()) as { code: string };
    expect((await post(fan, '/api/kamo/room/join', { code })).status).toBe(200);
    await ghost(host, 3);
    expect(await rivalsAt(app, 0, fan, 'maiden', day)).toEqual([]);
    // 1戦目のときのゴーストがあれば、それが入る（あとから走った60戦ぶんのゴーストがあっても）
    const other = setup(day);
    await other.ghost('owner-a', 0);
    for (let k = 0; k < 70; k++) await other.ghost(`owner-${String(k)}`, 1 + (k % 7));
    expect((await rivalsAt(other.app, 0, 'b2', 'maiden', day)).map((x) => x.record?.runs)).toEqual([0]);
  });

  it('戦数の近いゴーストは、ほかの人のものも入る（人ごとに1羽）', async () => {
    const { app, ghost } = setup();
    await ghost('owner-a', 2);
    await ghost('owner-b', 3);
    await ghost('owner-c', 8);
    const rivals = await rivalsAt(app, 2);
    // 近い2羽は必ず入る。離れた8戦目は、ときどき強い相手として1羽まじる（下のテスト）
    const runs = rivals.map((r) => r.record?.runs);
    expect(runs).toContain(2);
    expect(runs).toContain(3);
    expect(runs.filter((x) => x === 8).length).toBeLessThanOrEqual(1);
  });
});

describe('上のクラスで借りる下のクラスのゴースト（D262）', () => {
  it('L の相手に、まだ1戦も走っていないとき（0戦）の未勝利戦のゴーストは入れない（出走表で「0戦0勝」に印がついていた）', async () => {
    const { app, ghost } = setup();
    await ghost('owner-a', 0);
    await ghost('owner-b', 3);
    for (let k = 0; k < 10; k++) {
      const runs = (await rivalsAt(app, 4, `L${k}`, 'yosen')).map((r) => r.record?.runs);
      expect(runs).not.toContain(0);
      expect(runs).toContain(3);
    }
  });
});

describe('宿敵は、ときどき（D269）', () => {
  it('宿敵のカモは毎回ではなく、ときどき出走表に入る（持ち主の「宿敵に同じカモが出すぎかも」）', async () => {
    const { app, ghost, versus } = setup();
    await ghost('owner-a', 1);
    await ghost('owner-b', 1);
    const tries = 40;
    let nem = 0;
    for (let k = 0; k < tries; k++) {
      // プレイヤーの番号は16進の字だけ（ほかの字だと、サーバーが新しいプレイヤーにする）
      const pid = (0xe00 + k).toString(16);
      await versus(pid.padStart(32, '0'), 'owner-a');
      if ((await rivalsAt(app, 1, pid)).some((r) => r.nemesis)) nem++;
    }
    expect(nem).toBeGreaterThan(0);
    expect(nem).toBeLessThan(tries * 0.7);
  });
});
