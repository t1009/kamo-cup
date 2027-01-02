/**
 * 昨日のカモ（D466。持ち主に見せた見本は docs/sample/d466）: 自分が昨日いちばん上まで育てたカモが、今日の相手に1羽だけ出る。
 * 最後にいたクラスのレースに、そのクラスでいちばん強かったときの姿で出て、1度こえたら、もう出ない。
 */
import { total } from '../core/duckfavorite.ts';
import { CLASS_ORDER, bornLook, careerRecord, classIndex, ownerNickname, type Career, type Rival, type Stage } from '../core/duckrace.ts';
import { isDebutRace } from '../core/duckyoung.ts';
import type { GameCtx as GameContext } from './ctx.ts';
import { dayFavorites } from './kamofavorite.ts';
import { dayBefore } from './time.ts';

/** 次の日に待っているカモ（画面に出す分）。 */
export interface WaitingDuck {
  /** 引退の記録の番号。 */
  id: number;
  name: string;
  look: number;
  /** 最後にいたクラスの番号（未勝利戦 0・L 1・重賞 2・G1 3）。 */
  level: number;
  /** 現役生活の点（同じ日のカモと比べる）。 */
  score: number;
}

/** 引退の記録の1行のうち、ここで使うもの。 */
interface RunLine {
  id: number;
  date: string;
  name: string;
  look: number;
  score: number;
  peak: number | null;
  overtaken_at: string | null;
}

/** その日の自分のカモのうち、いちばん上まで行った1羽（1度こえたカモなら null）。 */
function bestOf(runs: readonly RunLine[], date: string): WaitingDuck | null {
  const best = runs.find((run) => run.date === date);
  if (best?.overtaken_at !== null) return null;
  return { id: Number(best.id), name: best.name, look: best.look, level: best.peak ?? 0, score: best.score };
}

/** 昨日のカモ（今日の相手に出る）と、今日引退したカモのうちいちばんよいもの（明日の相手に出る）。 */
export async function waitingDucks(
  ctx: GameContext,
  playerId: string,
  date: string,
): Promise<{ yesterday: WaitingDuck | null; todayBest: WaitingDuck | null }> {
  const before = dayBefore(date);
  const runs = await ctx.db.all<RunLine>(
    `SELECT id, date, name, look, score, json_extract(duck, '$.peak') AS peak, overtaken_at FROM kamo_run
     WHERE player_id = ? AND date IN (?, ?) AND duck IS NOT NULL ORDER BY score DESC, id DESC`,
    playerId,
    before,
    date,
  );
  return { yesterday: bestOf(runs, before), todayBest: bestOf(runs, date) };
}

/** そのカモの、いちばん上のクラスでいちばん強かったときの姿（上がったばかりで引退して、走っていなければ、その前のクラスから）。戦績は、引退したときのもの。 */
async function bestForm(ctx: GameContext, playerId: string, date: string, duck: WaitingDuck): Promise<Rival | undefined> {
  const rows = await ctx.db.all<{ stage: Stage; rival: string }>(
    `SELECT stage, rival FROM kamo_ghost WHERE stage IN (${CLASS_ORDER.map(() => '?').join(', ')}) AND date = ? AND owner_player_id = ?`,
    ...CLASS_ORDER,
    date,
    playerId,
  );
  const forms = rows
    .map(({ stage, rival }) => ({ level: classIndex(stage), rival: JSON.parse(rival) as Rival }))
    .filter(({ rival }) => rival.name === duck.name && bornLook(rival.look) === duck.look);
  const top = Math.max(...forms.map(({ level }) => level));
  const best = forms
    .filter(({ level }) => level === top)
    .toSorted((a, b) => total(b.rival.ability) - total(a.rival.ability))
    .at(0);
  const run = await ctx.db.get<{ duck: string }>('SELECT duck FROM kamo_run WHERE id = ?', duck.id);
  return best && run ? { ...best.rival, record: careerRecord(JSON.parse(run.duck) as Career) } : undefined;
}

/**
 * 決まったほかの人のカモ（others）の前に、今日の強敵（G1 だけ。D399）と、昨日のカモを入れる（みんな初出走のデビュー戦には、昨日のカモは入れない）。
 * 昨日のカモは、ちがうクラスのレースの相手にも入れておき、走るときに席につけるかを決める（seatRivals。札を選びなおすと、クラスが変わるので）。
 * G1 を勝って、今日の強敵になっている日は、2羽にせず、その強敵に印をつける。
 */
export async function seatGuests(
  ctx: GameContext,
  playerId: string,
  race: { date: string; stage: Stage; raceNo: number; seats: number },
  others: readonly Rival[],
): Promise<Rival[]> {
  const { yesterday: duck } = await waitingDucks(ctx, playerId, race.date);
  const mark = duck && !isDebutRace(race.date, race.stage, race.raceNo) ? { run: duck.id, level: duck.level } : undefined;
  const favorites = race.stage === 'kessho' ? await dayFavorites(ctx, playerId, race.date, mark) : [];
  const usual = [...favorites, ...others];
  if (!duck || !mark || favorites.some((x) => x.yesterday)) return usual;
  const form = await bestForm(ctx, playerId, dayBefore(race.date), duck);
  if (!form) return usual;
  const seated: Rival = { ...form, cond: 0, owner: ownerNickname(playerId), own: true, yesterday: mark };
  // 席がうまっているときは、ほかの人のカモを1羽へらす（席からあふれたカモを「もう当たった」と数えないように。kamofavorite.ts の facedRivals）
  const full = others.length === race.seats && duck.level === classIndex(race.stage);
  return [...favorites, seated, ...others.slice(0, full ? -1 : undefined)];
}

/** 昨日のカモに先着したことを残す（もう相手に出ない）。 */
export async function overtake(ctx: GameContext, playerId: string, runId: number): Promise<void> {
  await ctx.db.run(
    'UPDATE kamo_run SET overtaken_at = ? WHERE id = ? AND player_id = ? AND overtaken_at IS NULL',
    new Date(ctx.now()).toISOString(),
    runId,
    playerId,
  );
}
