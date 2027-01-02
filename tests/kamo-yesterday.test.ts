/**
 * 昨日のカモ（D466）のサーバーのテスト: どのカモが待っているか・どのクラスのレースに、どの強さで入るか・こえたら、もう出ない。
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { nextDate } from '../src/core/duckevent.ts';
import { planCards, fieldStage } from '../src/core/duckplan.ts';
import { classIndex, newCareer, type Career, type Rival, type Stage } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { playTurn } from '../src/core/duckturn.ts';
import type { Who } from '../src/server/ctx.ts';
import { createMatch, submitRun } from '../src/server/kamo.ts';
import { facedRivals } from '../src/server/kamofavorite.ts';
import { getSeason, nextEgg, postTurn } from '../src/server/kamoseason.ts';
import { makeCtx as makeContext } from './helpers.ts';
import { planPick } from './e2e/picks.ts';

const YESTERDAY = rulesFrom(36);
const TODAY = nextDate(YESTERDAY);
const ME = 'a'.repeat(32);
const WHO: Who = { playerId: ME, deviceId: ME, networkKey: 'n' };
/** その日の朝10時の、テストの DB。 */
const setup = () => makeContext(`${TODAY}T10:00:00+09:00`);
let env = setup();
beforeEach(() => {
  env = setup();
});

/** クラスの番号ごとの、ゴーストの段（未勝利戦・L・重賞・G1）。 */
const CLASSES: readonly Stage[] = ['maiden', 'yosen', 'junkessho', 'kessho'];
/** 点の、クラス1つ分（src/core/duckrace.ts の careerScore）。 */
const CLASS_SCORE = 100;

/** 引退の記録を1つと、そのカモがクラスごとに走ったときの記録を置く。 */
async function retire(id: number, peak: number, more: { by?: string; date?: string; g1?: boolean } = {}): Promise<void> {
  const date = more.date ?? YESTERDAY;
  const name = `カモ${String(id)}`;
  const stage = more.g1 ? 'kessho' : 'maiden';
  const duck: Career = { ...newCareer(date, `k${String(id)}`), name, stage: 'retired', peak, races: [{ stage, place: 1, training: 'run', splits: [] }] };
  const by = more.by ?? ME;
  const at = `${date}T03:00:00.000Z`;
  await env.ctx.db.run(
    `INSERT INTO kamo_run (id, player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, duck)
     VALUES (?, ?, 'n', ?, ?, ?, ?, ?, '', 'haitai', ?, 0, 0, 0, '[]', ?, ?)`,
    id,
    by,
    date,
    id,
    name,
    duck.look,
    peak * CLASS_SCORE,
    JSON.stringify([{ stage, place: 1 }]),
    at,
    JSON.stringify(duck),
  );
  // 同じクラスで2回。2回目のほうが強い
  for (const [level, ghostStage] of CLASSES.slice(0, peak + 1).entries())
    for (const power of [level + 1, level + 1.5]) {
      const rival: Rival = {
        name,
        look: duck.look,
        cond: 0.3,
        tactic: 'sashi',
        owner: 'わたし',
        ability: { ...duck.ability, run: power, swim: power, fly: power },
        record: { runs: level + 1, wins: level, main: null, recent: [1] },
      };
      await env.ctx.db.run(
        'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
        date,
        ghostStage,
        by,
        JSON.stringify(rival),
        at,
      );
    }
}
/** ほかの人のカモ（名前と持ち主だけ）。 */
const other = (k: number): Rival => ({ name: `カモ${String(k)}`, owner: 'となり' }) as Rival;
/** 今日の raceNo 番目（0 から）の1戦の相手。 */
const match = async (stage: Stage, raceNo = 1): Promise<Rival[]> => (await createMatch(env.ctx, WHO, { date: TODAY, eggNo: 0, raceNo, stage })).rivals;
/** 昨日のカモの名前（いなければ null）。 */
const waiting = async (): Promise<string | null> => (await getSeason(env.ctx, ME)).yesterday?.name ?? null;

describe('昨日のカモをえらぶ（D466）', () => {
  it('昨日いちばん上まで行った自分のカモ1羽だけ。ほかの人のカモ・おとといのカモは数えない', async () => {
    await retire(1, 1);
    await retire(2, 2);
    await retire(3, 0);
    await retire(4, 3, { by: 'b'.repeat(32) });
    await retire(5, 3, { date: '2026-12-31' });
    const { yesterday, todayBest } = await getSeason(env.ctx, ME);
    expect(yesterday).toMatchObject({ id: 2, name: 'カモ2', level: 2 });
    expect(todayBest).toBeNull();
  });

  it('はじめての人には、いない', async () => {
    expect(await waiting()).toBeNull();
    expect(await match('maiden')).toEqual([]);
  });

  it('今日のカモが引退したら、明日まっているカモとして分かる', async () => {
    await retire(1, 1, { date: TODAY });
    expect((await getSeason(env.ctx, ME)).todayBest).toMatchObject({ name: 'カモ1', level: 1 });
  });
});

describe('昨日のカモが、相手に出る（D466）', () => {
  it('最後にいたクラスで、いちばん強かったときの姿で、先頭に入る。戦績は、引退したときのもの', async () => {
    await retire(1, 2);
    const [first, ...others] = await match('junkessho', 2);
    expect(others).toEqual([]);
    expect(first).toMatchObject({ name: 'カモ1', own: true, yesterday: { run: 1, level: 2 }, cond: 0, tactic: 'sashi', record: { runs: 1, wins: 1 } });
    expect(first!.ability.run).toBeCloseTo(3.5);
  });

  it('ちがうクラスの札を先に選んでも、相手には入っている（選びなおすとクラスが変わる。席につくかは走るときに決まる）', async () => {
    await retire(1, 2);
    expect((await match('yosen', 1)).map((x) => x.yesterday)).toEqual([{ run: 1, level: 2 }]);
  });

  it('席がうまっているときは、ほかの人のカモを1羽へらす（走らないカモを、当たったと数えない）', async () => {
    for (let k = 1; k <= 9; k++) await retire(k, 2, { by: String(k).repeat(32), date: TODAY });
    const before = await match('junkessho', 1);
    await retire(20, 2);
    const after = await match('junkessho', 2);
    expect(after).toHaveLength(before.length);
    expect(after[0]!.name).toBe('カモ20');
  });

  it('「もう当たったカモ」に、昨日のカモは数えない。席につかない G1 でも、走ったほかの人のカモを数えそこねない', () => {
    const others = Array.from({ length: 9 }, (_, k) => other(k));
    const list = (level: number): string =>
      JSON.stringify([{ ...other(20), favorite: true }, { ...other(21), own: true, yesterday: { run: 1, level } }, ...others]);
    expect(facedRivals(list(2), 9).map((x) => x.name)).toEqual(others.slice(0, 8).map((x) => x.name));
    expect(facedRivals(list(3), 9).map((x) => x.name)).toEqual(others.slice(0, 7).map((x) => x.name));
  });

  it('みんな初出走のデビュー戦には、入らない', async () => {
    await retire(1, 0);
    expect(await match('maiden', 0)).toEqual([]);
    expect(await match('maiden', 1)).toHaveLength(1);
  });

  it('G1 を勝って今日の強敵になった日は、2羽にせず、強敵に昨日のカモの印をつける', async () => {
    await retire(1, 3, { g1: true });
    const rivals = await match('kessho');
    expect(rivals.map((x) => [x.name, x.favorite, x.yesterday])).toEqual([['カモ1', true, { run: 1, level: 3 }]]);
  });

  it('同じ名前の、前に G1 を勝ったカモが今日の強敵でも、昨日のカモとまちがえない', async () => {
    await retire(1, 3, { g1: true, date: '2026-12-20' });
    await env.ctx.db.run("UPDATE kamo_run SET name = 'カモ2' WHERE id = 1");
    await retire(2, 3);
    const rivals = await match('kessho');
    expect(rivals.map((x) => [x.name, x.favorite ?? false, x.yesterday?.run])).toEqual([
      ['カモ2', true, undefined],
      ['カモ2', false, 2],
    ]);
  });
});

/** そのカモの鍵（1度とどかず、そのあとでこえるカモになるもの）。 */
const KEY = 'k7';

/** 引退するまで走る。相手は毎回サーバーに聞く（画面と同じ順）。 */
async function raise(date: string, eggNo: number, name: string): Promise<{ met: number; passed: number; metAfter: number }> {
  let career: Career = { ...newCareer(date, KEY, eggNo), name };
  const seen = { met: 0, passed: 0, metAfter: 0 };
  const turns = [];
  while (career.stage !== 'retired') {
    const pick = planPick(career, KEY);
    const card = planCards(career, KEY).find((x) => x.option === pick.option)!;
    const stage = fieldStage(career, card.race);
    const found = await createMatch(env.ctx, WHO, { date, eggNo, raceNo: career.races.length, stage });
    const turn = { ...pick, match: found.id };
    const met = card.race.cup === undefined && found.rivals.some((x) => x.yesterday?.level === classIndex(stage));
    if (met) seen[seen.passed > 0 ? 'metAfter' : 'met'] += 1;
    await postTurn(env.ctx, WHO, KEY, { week: date, name, turn });
    turns.push(turn);
    career = playTurn(career, KEY, turn, false, found.rivals).career;
    if (career.races.at(-1)!.passed) seen.passed += 1;
  }
  await submitRun(env.ctx, WHO, KEY, { date, eggNo, name, turns, quiz: { section: 'run', weather: 'hare', trait: 'majime' }, lang: 'ja' });
  return seen;
}

describe('昨日のカモを、こえる（D466）', () => {
  it('とどかなければ次のレースにも出て、1度こえたら、次の卵でも、もう出ない', async () => {
    env.clock.set(`${YESTERDAY}T10:00:00+09:00`);
    expect(await raise(YESTERDAY, 0, 'ゴマ丸')).toEqual({ met: 0, passed: 0, metAfter: 0 });
    env.clock.set(`${TODAY}T10:00:00+09:00`);
    expect(await waiting()).toBe('ゴマ丸');
    expect(await raise(TODAY, 0, 'ユズ丸')).toEqual({ met: 2, passed: 1, metAfter: 0 });
    expect(await waiting()).toBeNull();
    await nextEgg(env.ctx, ME);
    expect(await raise(TODAY, 1, 'モモ丸')).toEqual({ met: 0, passed: 0, metAfter: 0 });
  });
});
