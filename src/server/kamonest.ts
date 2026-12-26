/**
 * 巣の卵（決まりの版18。D396。決まりは src/core/ducknest.ts）。引退の記録（kamo_run）から、残っている卵を出す。
 * どの卵を割ったかは、親を残していた表 kamo_lineage の sire に、卵を残したカモの記録の番号で残す（表は増やさない。版17までの日の sire は父）。
 */
import { NEST_MAX, nestEggOf, type NestEgg } from '../core/ducknest.ts';
import type { Career, Lineage } from '../core/duckrace.ts';
import { NEST_RULES, rulesFor, rulesFrom } from '../core/duckrules.ts';
import { GameError, type GameCtx as GameContext } from './ctx.ts';

/** 卵をさがす引退の記録の数（新しいほうから）。重賞を勝てない日が続いても、前の卵が見つかるように多めに見る。 */
const RUNS_SEEN = 60;

/** 引退の記録の1行のうち、卵を決めるのに使うもの。 */
interface RunDuck {
  id: number;
  duck: string | null;
}

/** 記録の1行から、残した卵（残していなければ空）。 */
function eggsOf(row: RunDuck): NestEgg[] {
  const egg = row.duck ? nestEggOf(Number(row.id), JSON.parse(row.duck) as Career) : null;
  return egg ? [egg] : [];
}

/** date の朝に、巣にある卵（前の日までに引退した自分のカモのもの。新しい順に NEST_MAX まで）。前の日までに割って走った卵は、もうない（1つ使うと、その次に新しい卵が見える）。 */
async function nestEggs(ctx: GameContext, playerId: string, date: string): Promise<NestEgg[]> {
  const rows = await ctx.db.all<RunDuck>(
    `SELECT id, duck FROM kamo_run WHERE player_id = ? AND date < ? AND id NOT IN (
       SELECT l.sire FROM kamo_lineage l JOIN kamo_season s ON s.player_id = l.player_id AND s.week = l.week
       WHERE l.player_id = ? AND l.week >= ? AND l.week < ? AND l.sire IS NOT NULL AND (s.races > 0 OR s.egg_no > 0))
     ORDER BY date DESC, id DESC LIMIT ?`,
    playerId,
    date,
    playerId,
    rulesFrom(NEST_RULES),
    date,
    RUNS_SEEN,
  );
  // カモの記録は1羽で数 KB あるので、そろったら残りは読まない
  const eggs: NestEgg[] = [];
  for (const row of rows) if (eggs.length < NEST_MAX) eggs.push(...eggsOf(row));
  return eggs;
}

/** その日に選んだ卵の記録（まだ選んでいなければ undefined。ふつうの卵を選んだら sire が null）。 */
const pickedRow = (ctx: GameContext, playerId: string, date: string): Promise<{ sire: number | null } | undefined> =>
  ctx.db.get<{ sire: number | null }>('SELECT sire FROM kamo_lineage WHERE player_id = ? AND week = ?', playerId, date);

/** その日に割った巣の卵（ふつうの卵なら undefined）。引退の記録から作りなおすので、いつ読んでも同じ卵になる。 */
export async function nestLineage(ctx: GameContext, playerId: string, date: string): Promise<Lineage | undefined> {
  const picked = await pickedRow(ctx, playerId, date);
  if (typeof picked?.sire !== 'number') return undefined;
  const row = await ctx.db.get<RunDuck>('SELECT id, duck FROM kamo_run WHERE id = ? AND player_id = ?', picked.sire, playerId);
  const egg = row && eggsOf(row)[0];
  return egg ? { nest: egg } : undefined;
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
  const picked = await pickedRow(ctx, playerId, date);
  return { eggs: await nestEggs(ctx, playerId, date), picked: picked?.sire ?? null, chosen: picked !== undefined };
}

/** 今日の1羽目に使う卵を決める（1戦目を走るまで選び直せる。egg が null ならふつうの卵）。 */
export async function pickNest(ctx: GameContext, playerId: string, date: string, raw: unknown): Promise<Lineage | undefined> {
  if (rulesFor(date) < NEST_RULES) throw new GameError('この日は、巣の卵を使えません');
  const egg = raw && typeof raw === 'object' && 'egg' in raw ? raw.egg : undefined;
  const started = await ctx.db.get<{ races: number; egg_no: number }>('SELECT races, egg_no FROM kamo_season WHERE player_id = ? AND week = ?', playerId, date);
  if (started && (Number(started.races) > 0 || Number(started.egg_no) > 0)) throw new GameError('1戦目を走ったあとは、卵を変えられません');
  const found = egg === null ? null : (await nestEggs(ctx, playerId, date)).find((x) => x.id === egg);
  if (found === undefined) throw new GameError('その卵は、巣にありません');
  await ctx.db.run(
    'INSERT INTO kamo_lineage (player_id, week, sire, dam, created_at) VALUES (?, ?, ?, NULL, ?) ON CONFLICT (player_id, week) DO UPDATE SET sire = excluded.sire, dam = NULL, created_at = excluded.created_at',
    playerId,
    date,
    found?.id ?? null,
    new Date(ctx.now()).toISOString(),
  );
  return found ? { nest: found } : undefined;
}
