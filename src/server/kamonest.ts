/**
 * 巣の卵（決まりの版18。D396。決まりは src/core/ducknest.ts）。引退の記録（kamo_run）から、残っている卵を出す。
 * 引退したカモの卵はすぐ巣に入り、その日のどの卵を割るときにも使える（D408）。
 * どの卵を割ったかは、親を残していた表 kamo_lineage の sire に、卵を残したカモの記録の番号で残す（表は増やさない。版17までの日の sire は父）。1日の2羽目からの分は、week を「日付#卵の番号」にして残す。
 */
import { NEST_MAX, nestEggOf, starsOf, type NestEgg } from '../core/ducknest.ts';
import type { Career, Lineage, RaceRecord } from '../core/duckrace.ts';
import { NEST_RULES, rulesFor, rulesFrom } from '../core/duckrules.ts';
import { GameError, type GameCtx as GameContext } from './ctx.ts';

/** 卵をさがす引退の記録の数（新しいほうから）。星の多い順に選ぶので、多めに見る（着順の帯だけを読むので軽い）。 */
const RUNS_SEEN = 300;

/** 引退の記録の1行のうち、卵を決めるのに使うもの。 */
interface RunDuck {
  id: number;
  duck: string | null;
}

/** その日の eggNo 番の卵の、選んだ卵の記録の鍵（1羽目は日付だけ）。 */
const pickKey = (date: string, eggNo: number): string => (eggNo === 0 ? date : `${date}#${String(eggNo)}`);

/** 引退の記録1つから、残した卵（ほかの人の記録・カモの中身がない古い記録なら undefined）。 */
async function eggOfRun(ctx: GameContext, playerId: string, id: number): Promise<NestEgg | undefined> {
  const row = await ctx.db.get<RunDuck>('SELECT id, duck FROM kamo_run WHERE id = ? AND player_id = ?', id, playerId);
  return row?.duck ? nestEggOf(Number(row.id), JSON.parse(row.duck) as Career) : undefined;
}

/** 割って走りはじめた卵の、引退の記録の番号を並べる SQL（値は、プレイヤーと、巣の卵が始まった日）。 */
const USED_EGGS = `SELECT l.sire FROM kamo_lineage l JOIN kamo_season s ON s.player_id = l.player_id AND s.week = substr(l.week, 1, 10)
       WHERE l.player_id = ? AND l.week >= ? AND l.sire IS NOT NULL
         AND (s.egg_no > CAST(substr(l.week, 12) AS INTEGER) OR (s.egg_no = CAST(substr(l.week, 12) AS INTEGER) AND s.races > 0))`;

/** いまの卵（その日の何番目で、もう走ったか）。 */
export async function currentEgg(ctx: GameContext, playerId: string, date: string): Promise<{ eggNo: number; started: boolean }> {
  const row = await ctx.db.get<{ races: number; egg_no: number }>('SELECT races, egg_no FROM kamo_season WHERE player_id = ? AND week = ?', playerId, date);
  return { eggNo: Number(row?.egg_no ?? 0), started: Number(row?.races ?? 0) > 0 };
}

/** いま巣にある卵（引退した自分のカモのもの。星の多い順、同じなら新しい順に NEST_MAX まで）。割って走った卵は、もうない（1つ使うと、その次の卵が見える）。 */
async function nestEggs(ctx: GameContext, playerId: string): Promise<NestEgg[]> {
  // 星は着順の帯（strip）で決まる。カモの中身（duck）は大きいので、えらんだ卵の分だけ読む
  const rows = await ctx.db.all<{ id: number; strip: string }>(
    `SELECT id, strip FROM kamo_run WHERE player_id = ? AND duck IS NOT NULL AND id NOT IN (${USED_EGGS})
     ORDER BY date DESC, id DESC LIMIT ?`,
    playerId,
    playerId,
    rulesFrom(NEST_RULES),
    RUNS_SEEN,
  );
  const top = rows
    .map((row) => ({ id: Number(row.id), stars: starsOf(JSON.parse(row.strip) as RaceRecord[]) }))
    .toSorted((a, b) => b.stars - a.stars)
    .slice(0, NEST_MAX);
  const eggs = await Promise.all(top.map((x) => eggOfRun(ctx, playerId, x.id)));
  return eggs.filter((egg) => egg !== undefined);
}

/** その日の eggNo 番の卵に選んだ、巣の卵の記録（まだ選んでいなければ undefined。ふつうの卵を選んだら sire が null）。 */
const pickedRow = (ctx: GameContext, playerId: string, date: string, eggNo: number): Promise<{ sire: number | null } | undefined> =>
  ctx.db.get<{ sire: number | null }>('SELECT sire FROM kamo_lineage WHERE player_id = ? AND week = ?', playerId, pickKey(date, eggNo));

/** その日の eggNo 番に割った巣の卵（ふつうの卵なら undefined）。引退の記録から作りなおすので、いつ読んでも同じ卵になる。 */
export async function nestLineage(ctx: GameContext, playerId: string, date: string, eggNo: number): Promise<Lineage | undefined> {
  const picked = await pickedRow(ctx, playerId, date, eggNo);
  if (typeof picked?.sire !== 'number') return undefined;
  const egg = await eggOfRun(ctx, playerId, picked.sire);
  return egg ? { nest: egg } : undefined;
}

/**
 * 1戦目を走る前の確かめ。同じ巣の卵が、もう別の卵の日に使われていたら断る（0時をまたいで、前の日の卵と今日の卵の両方に選んだとき）。
 * 選んだ記録は消すので、開き直すと、ふつうの卵か、残っている巣の卵で割れる。
 */
export async function refuseUsedEgg(ctx: GameContext, playerId: string, date: string, eggNo: number): Promise<void> {
  if (rulesFor(date) < NEST_RULES) return;
  const sire = (await pickedRow(ctx, playerId, date, eggNo))?.sire;
  if (typeof sire !== 'number') return;
  if (!(await ctx.db.get(`SELECT 1 FROM kamo_run WHERE id = ? AND id IN (${USED_EGGS})`, sire, playerId, rulesFrom(NEST_RULES)))) return;
  await ctx.db.run('DELETE FROM kamo_lineage WHERE player_id = ? AND week = ?', playerId, pickKey(date, eggNo));
  throw new GameError('この巣の卵は、もう使いました。開き直してください');
}

/** 卵の画面に出す巣のようす。 */
export interface NestView {
  eggs: NestEgg[];
  /** 選んだ卵の番号（ふつうの卵・まだ選んでいないなら null）。 */
  picked: number | null;
  /** もう選んだか。 */
  chosen: boolean;
}

/** 巣のようす（巣の卵がない版17までの日は、空の巣）。 */
export async function nestView(ctx: GameContext, playerId: string, date: string): Promise<NestView> {
  if (rulesFor(date) < NEST_RULES) return { eggs: [], picked: null, chosen: false };
  const picked = await pickedRow(ctx, playerId, date, (await currentEgg(ctx, playerId, date)).eggNo);
  return { eggs: await nestEggs(ctx, playerId), picked: picked?.sire ?? null, chosen: picked !== undefined };
}

/** いまの卵に使う巣の卵を決める（1戦目を走るまで選び直せる。egg が null ならふつうの卵）。week と eggNo は、画面が割ろうとしている卵（送られなければ確かめない）。 */
export async function pickNest(ctx: GameContext, playerId: string, date: string, raw: unknown): Promise<Lineage | undefined> {
  if (rulesFor(date) < NEST_RULES) throw new GameError('この日は、巣の卵を使えません');
  const { egg, week = date, eggNo: asked } = (raw && typeof raw === 'object' ? raw : {}) as { egg?: unknown; week?: unknown; eggNo?: unknown };
  const { eggNo, started } = await currentEgg(ctx, playerId, date);
  if (week !== date || (asked ?? eggNo) !== eggNo) throw new GameError('今日の卵ではありません。開き直してください');
  if (started) throw new GameError('1戦目を走ったあとは、卵を変えられません');
  const found = egg === null ? null : (await nestEggs(ctx, playerId)).find((x) => x.id === egg);
  if (found === undefined) throw new GameError('その卵は、巣にありません');
  await ctx.db.run(
    'INSERT INTO kamo_lineage (player_id, week, sire, dam, created_at) VALUES (?, ?, ?, NULL, ?) ON CONFLICT (player_id, week) DO UPDATE SET sire = excluded.sire, dam = NULL, created_at = excluded.created_at',
    playerId,
    pickKey(date, eggNo),
    found?.id ?? null,
    new Date(ctx.now()).toISOString(),
  );
  return found ? { nest: found } : undefined;
}
