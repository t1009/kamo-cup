/**
 * 血統（D128）のテスト。育てたカモを親にして、次の週の卵が親の得意を受け継ぎやすくなる。強さの合計は同じ。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { makeCtx } from './helpers.ts';
import { STARS } from '../src/core/duckstars.ts';
import { bestSection, genOf, newCareer, sexOf, type Career, type Lineage, type Rival, careerV2, GROWTH, growthOf } from '../src/core/duckrace.ts';
import { playTurn, type FixedRace, type TurnChoice } from '../src/core/duckturn.ts';

vi.setConfig({ testTimeout: 60_000 });

// 今日の卵（D147）: 1日目のカモを、2日目の卵の親にする（名前は前のまま W1・W2）
const W1 = '2026-11-09';
const W2 = '2026-11-10';
/** その週の初めから k 日目の日付。 */
const day = (week: string, k: number) => new Date(Date.parse(`${week}T00:00:00Z`) + k * 86_400e3).toISOString().slice(0, 10);

/** テスト用のサーバー（時計を動かせる）。 */
function setup() {
  const { ctx, clock } = makeCtx(`${W1}T10:00:00+09:00`);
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

interface Season {
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  cups: Record<string, FixedRace>;
  lineage: Lineage | null;
}

/** サーバーに残ったシーズンの手順から、カモを作りなおす。 */
function replay(key: string, week: string, v: Season): Career {
  let c: Career = { ...newCareer(week, key, 0, v.lineage ?? undefined), name: 'オヤガモ' };
  for (const t of v.turns) c = playTurn(c, key, t, false, t.match ? (v.matches[String(t.match)] ?? []) : [], t.cup ? v.cups[String(t.cup)] : undefined).career;
  return c;
}

/** その日の卵を朝から続けて走って、引退の記録まで（G1 に上がったら21時の G1）。 */
async function playWeek(s: ReturnType<typeof setup>, b: ReturnType<typeof browser>, key: string, week: string): Promise<{ id: number; c: Career }> {
  let v = (await (await b('/api/kamo/season')).json()) as Season;
  let c = replay(key, week, v);
  s.clock.set(`${week}T10:00:00+09:00`);
  for (let k = 0; k < 12 && c.stage !== 'retired'; k++) {
    const v0 = (await (await b('/api/kamo/season')).json()) as Season & { g1Wait: boolean };
    if (v0.g1Wait) {
      s.clock.set(`${week}T21:05:00+09:00`);
    } else {
      const t: TurnChoice = {
        option: 0,
        training: (['run', 'swim', 'fly', 'rest'] as const)[k % 4]!,
        food: 'pan',
        ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}),
      };
      expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
      expect((await b('/api/kamo/season/turn', { week, name: 'オヤガモ', turn: t })).status).toBe(200);
    }
    v = (await (await b('/api/kamo/season')).json()) as Season;
    c = replay(key, week, v);
  }
  s.clock.set(`${week}T23:00:00+09:00`);
  const res = await b('/api/kamo/run', { date: week, eggNo: 0, name: 'オヤガモ', turns: v.turns, quiz: { section: 'swim', weather: 'ame', trait: 'majime' } });
  expect(res.status).toBe(200);
  return { id: ((await res.json()) as { id: number }).id, c };
}

describe('血統（D128）', () => {
  it('親の得意に寄る（親1羽で半分ほど、両親とも同じなら4分の3ほど）。天気も3割は親と同じ。強さの合計は同じ', () => {
    const P = (best: 'swim' | 'run', weather: 'ame' | 'kaze') => ({ id: 1, name: 'x', look: 0, best, weather, gen: 1 });
    const rate = (lin?: Lineage) => {
      let swim = 0;
      let ame = 0;
      for (let i = 0; i < 3000; i++) {
        const c = newCareer(day(W1, 7 * (i % 4)), `k${i}`, 0, lin);
        const e = c.egg;
        if (e.swim === Math.max(e.run, e.swim, e.fly)) swim++;
        if (c.ability.weather === 'ame') ame++;
        // 版2（D204）の今日の卵は、成長の型の分だけ生まれつきの強さが変わる
        expect(e.run + e.swim + e.fly).toBeGreaterThanOrEqual(15 + (careerV2(c) ? 3 * GROWTH[growthOf(c)].born : 0) - 1e-9);
      }
      return [swim / 3000, ame / 3000];
    };
    const [none, noneWx] = rate();
    const [one, oneWx] = rate({ dam: P('swim', 'ame') });
    const [two] = rate({ sire: P('swim', 'kaze'), dam: P('swim', 'ame') });
    expect(one).toBeGreaterThan(none! + 0.1);
    expect(two).toBeGreaterThan(one! + 0.1);
    expect(two).toBeLessThan(0.9);
    expect(oneWx).toBeGreaterThan(noneWx! + 0.1);
    // 代
    expect(genOf()).toBe(1);
    expect(genOf({ sire: { ...P('run', 'kaze'), gen: 3 }, dam: P('swim', 'ame') })).toBe(4);
    // 親がいても、強さの合計は親なしと同じ（くせの分をのぞく）
    const a = newCareer(W2, 'same', 0);
    const b = newCareer(W2, 'same', 0, { dam: P('swim', 'ame') });
    expect(a.egg.run + a.egg.swim + a.egg.fly - (a.kuse ?? []).length).toBe(b.egg.run + b.egg.swim + b.egg.fly - (b.kuse ?? []).length);
  });

  it('1週目のカモを2週目の親にする: 性別の枠を守る・画面とサーバーで同じカモ・1戦目のあとは変えられない・答えは公開しない', async () => {
    const s = setup();
    const pid = 'a'.repeat(32);
    const key = await kamoKey('salt', pid);
    const b = browser(s.app, pid);
    const w1 = await playWeek(s, b, key, W1);
    // 引退の記録に、生まれつきの得意と代が残る（公開の記録には出ない）
    const row = await s.ctx.db.get<{ best: string; weather: string; gen: number; look: number }>(
      'SELECT best, weather, gen, look FROM kamo_run WHERE id = ?',
      w1.id,
    );
    expect(row!.best).toBe(bestSection(w1.c.egg));
    expect(row!.gen).toBe(1);
    const pub = (await (await b(`/api/kamo/run/${w1.id}`)).json()) as Record<string, unknown>;
    expect(pub.best).toBeUndefined();
    expect(pub.weather).toBeUndefined();
    // 2週目: 親の候補
    s.clock.set(`${W2}T09:00:00+09:00`);
    const list = (await (await b('/api/kamo/parents')).json()) as { candidates: { id: number; sex: string }[]; lineage: Lineage | null };
    expect(list.candidates.map((c) => c.id)).toEqual([w1.id]);
    const sex = sexOf(Number(row!.look));
    expect(list.candidates[0]!.sex).toBe(sex);
    // 性別のちがう枠には入れられない・ほかの人のカモはだめ
    const wrong = sex === 'm' ? { dam: w1.id } : { sire: w1.id };
    expect((await b('/api/kamo/season/parents', wrong)).status).toBe(400);
    expect((await b('/api/kamo/season/parents', { sire: 99_999 })).status).toBe(400);
    const right = sex === 'm' ? { sire: w1.id } : { dam: w1.id };
    const set = (await (await b('/api/kamo/season/parents', right)).json()) as { lineage: Lineage };
    const parent = set.lineage.sire ?? set.lineage.dam!;
    expect(parent.best).toBe(row!.best);
    expect(genOf(set.lineage)).toBe(2);
    // 画面と同じ手順で1戦目を走る（親ありのカモ）。サーバーも同じカモで再現する
    s.clock.set(`${W2}T10:00:00+09:00`);
    const child = { ...newCareer(W2, key, 0, set.lineage), name: 'コガモ' };
    const t: TurnChoice = { option: 0, training: 'run', food: 'pan' };
    expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
    expect((await b('/api/kamo/season/turn', { week: W2, name: 'コガモ', turn: t })).status).toBe(200);
    const v = (await (await b('/api/kamo/season')).json()) as Season & { races: number };
    expect(v.lineage).toEqual(set.lineage);
    const local = playTurn(child, key, t).career;
    let server: Career = { ...newCareer(W2, key, 0, v.lineage ?? undefined), name: 'コガモ' };
    server = playTurn(server, key, v.turns[0]!).career;
    expect(server.races[0]!.place).toBe(local.races[0]!.place);
    expect(server.egg).toEqual(child.egg);
    // 1戦目のあとは、親を変えられない
    expect((await b('/api/kamo/season/parents', {})).status).toBe(400);
  });

  it('種カモ（D142）: ほかの人の優勝したオスを父にできる。母にはできない。優勝していないカモはだめ。3代の血統表', async () => {
    const s = setup();
    const ins = async (pid: string, look: number, end: string, gen: number, sire: number | null) => {
      const r = await s.ctx.db.run(
        `INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, best, weather, gen, sire, dam)
         VALUES (?, 'n', ?, 0, ?, ?, 0, ?, ?, '[]', 0, 0, 0, '[]', ?, 'swim', 'ame', ?, ?, NULL)`,
        pid,
        W1,
        `カモ${look}`,
        look,
        end === 'kanso' ? 'KAMO CUP 優勝' : 'G1 3着',
        end,
        new Date().toISOString(),
        gen,
        sire,
      );
      return Number(r.lastId);
    };
    // オスとメスの見た目の番号を探す
    let male = 0;
    while (sexOf(male) !== 'm') male++;
    let female = 0;
    while (sexOf(female) !== 'f') female++;
    const grand = await ins('c'.repeat(32), male, 'kanso', 1, null);
    const champ = await ins('9'.repeat(32), male, 'kanso', 2, grand);
    const loser = await ins('d'.repeat(32), male, 'haitai', 1, null);
    const champF = await ins('8'.repeat(32), female, 'kanso', 1, null);
    s.clock.set(`${W2}T09:00:00+09:00`);
    const b = browser(s.app, 'e'.repeat(32));
    const list = (await (await b('/api/kamo/parents')).json()) as { studs: { id: number; owner: string }[] };
    expect(list.studs.map((x) => x.id)).toContain(champ);
    expect(list.studs.map((x) => x.id)).not.toContain(loser);
    expect(list.studs.map((x) => x.id)).not.toContain(champF);
    // 名物のカモ（D144）は初日から父に選べる。何も受け継がない（得意・天気なし）。母にはできない
    expect(list.studs.map((x) => x.id)).toContain(STARS[0]!.id);
    const star = (await (await b('/api/kamo/season/parents', { sire: STARS[0]!.id })).json()) as { lineage: Lineage };
    expect(star.lineage.sire?.name).toBe(STARS[0]!.name);
    expect(star.lineage.sire?.best).toBeUndefined();
    expect((await b('/api/kamo/season/parents', { dam: STARS[0]!.id })).status).toBe(400);
    expect((await b('/api/kamo/season/parents', { dam: champ })).status).toBe(400);
    expect((await b('/api/kamo/season/parents', { sire: loser })).status).toBe(400);
    const set = (await (await b('/api/kamo/season/parents', { sire: champ })).json()) as { lineage: Lineage };
    expect(set.lineage.sire?.id).toBe(champ);
    expect(genOf(set.lineage)).toBe(3);
    const v = (await (await b('/api/kamo/season')).json()) as { pedigree: { sire?: { name: string; sire?: string } } | null };
    expect(v.pedigree?.sire?.name).toBe(`カモ${male}`);
    expect(v.pedigree?.sire?.sire).toBe(`カモ${male}`);
  });
});
