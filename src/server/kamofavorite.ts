/**
 * 今日の強敵（決まりの版20。D399。決まりは src/core/duckfavorite.ts）。前に G1 を勝ったみんなのカモから、その日の1羽か2羽をえらぶ。
 */
import { FAVORITE, favoriteCond, favoriteForm, favoriteSeats, favoriteSum, type YesterdayMark } from '../core/duckfavorite.ts';
import { careerRecord, classIndex, ownerNickname, type Career, type RaceRecord, type Rival } from '../core/duckrace.ts';
import { FAVORITE_RULES, rulesFor } from '../core/duckrules.ts';
import type { GameCtx as GameContext } from './ctx.ts';

/** G1 のクラスの番号。 */
const G1_LEVEL = classIndex('kessho');
/** 見る引退の記録の数（G1 を走ったカモの、新しいほうから）。 */
const RUNS_SEEN = 200;

/** 引退の記録の、着順の帯の1戦。 */
type StripRace = Pick<RaceRecord, 'stage' | 'place'>;

/** G1 を勝ったか。 */
const wonG1 = (strip: string): boolean => (JSON.parse(strip) as StripRace[]).some((race) => race.stage === 'kessho' && race.place === 1);

/**
 * date の強敵（いなければ空。足りない分は、出走表を作るときに CPU のカモが務める）。
 * その日の0時までに残った記録だけを見るので、途中で変わらず、だれが見ても同じカモになる。
 * @param playerId 見る人（自分が育てたカモなら、印をつける）
 * @param yesterday 昨日のカモ（D466）の印。同じカモが強敵なら、つける
 */
export async function dayFavorites(ctx: GameContext, playerId: string, date: string, yesterday?: YesterdayMark): Promise<Rival[]> {
  if (rulesFor(date) < FAVORITE_RULES) return [];
  const rows = await ctx.db.all<{ id: number; strip: string }>(
    `SELECT id, strip FROM kamo_run WHERE duck IS NOT NULL AND strip LIKE '%"kessho"%' AND created_at < ? ORDER BY id DESC LIMIT ?`,
    new Date(Date.parse(`${date}T00:00:00+09:00`)).toISOString(),
    RUNS_SEEN,
  );
  // 古い順に並べて、新しく勝ったカモは列のうしろにつく
  const champions = rows.filter((row) => wonG1(row.strip)).toReversed();
  const chosen = favoriteSeats(date, champions.length).map((at) => champions[at]!);
  const ducks = await Promise.all(
    chosen.map((row) => ctx.db.get<{ player_id: string; name: string; duck: string }>('SELECT player_id, name, duck FROM kamo_run WHERE id = ?', row.id)),
  );
  return ducks.flatMap((row, at) => {
    if (!row) return [];
    const mark = yesterday?.run === Number(chosen[at]!.id) ? { yesterday } : {};
    return [{ ...asFavorite(row, playerId, rulesFor(date)), cond: favoriteCond(rulesFor(date)), ...mark }];
  });
}

/** 引退の記録のカモを、強敵として走る相手にする。名前は、あとから直した記録のほう。その日の調子は、呼ぶほうで足す。 */
function asFavorite(row: { player_id: string; name: string; duck: string }, playerId: string, rules: number): Omit<Rival, 'cond'> {
  const duck = JSON.parse(row.duck) as Career;
  return {
    name: row.name,
    look: duck.look,
    ability: favoriteForm(duck.ability, FAVORITE.stamina, favoriteSum(rules)),
    tactic: duck.races.findLast((race) => race.tactic !== undefined)?.tactic ?? 'senko',
    owner: ownerNickname(row.player_id),
    favorite: true,
    ...(row.player_id === playerId ? { own: true } : {}),
    ...(duck.waza ? { waza: duck.waza } : {}),
    record: careerRecord(duck),
  };
}

/** 同じカモかを見分ける鍵（持ち主と名前）。 */
export const rivalKey = (x: Rival): string => `${x.owner}\u0000${x.name}`;

/**
 * 相手の記録（kamo_match の rivals）のうち、「もう当たったカモ」に数えるもの。
 * 強敵と昨日のカモ（D466）は数えず、それが入って席（G1 の seats 羽）からあふれたカモも数えない。
 */
export function facedRivals(json: string, seats: number): Rival[] {
  const rivals = JSON.parse(json) as Rival[];
  const others = rivals.filter((x) => !x.favorite && !x.yesterday);
  if (!rivals.some((x) => x.favorite)) return others;
  // 強敵のいる G1: 席につくのは、強敵と、G1 のクラスの昨日のカモ
  const seated = rivals.filter((x) => x.favorite === true || x.yesterday?.level === G1_LEVEL).length;
  return others.slice(0, seats - seated);
}
