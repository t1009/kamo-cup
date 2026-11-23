/**
 * ゴーストをためておく（D285。持ち主の「もうすでに500羽を事前に入れたほうがいい気がする」）。
 * ゴーストの走りは、その日の卵（日付と生まれつきの能力）だけで決まり、自分の育て方には左右されない。
 * 1戦ごとに、返事を返したあとの時間で GHOST_CHUNK 羽ずつ走らせて点をため、引退のときは、ためた点と比べるだけにする（重い計算で記録が時間切れにならないように。D284）。
 */
import { GHOST_TRIALS_MAX, ghostScores, type Career } from '../core/duckrace.ts';
import type { GameCtx } from './ctx.ts';

/** 1戦ごとに足すゴーストの数。版5の1羽は15戦ほど走る（D299）。本番の CPU が1戦あたり7秒ほどになったので、70 から 50 に（10戦ほどで500羽たまる）。 */
export const GHOST_CHUNK = 50;
/** ためたゴーストを残す日数（引退しなかった卵の分を消す）。 */
const GHOST_KEEP_DAYS = 2;
/** 1日のミリ秒。 */
const DAY_MS = 86_400_000;
/** 日付（YYYY-MM-DD）の長さ。 */
const ISO_DATE_LEN = 10;

/** ほかの仕事に順番をゆずる（次の回まで待つ）。 */
function yieldTurn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** ためてあるゴーストの点（なければ空）。 */
export async function ghostPool(ctx: GameCtx, playerId: string, date: string, eggNo: number): Promise<number[]> {
  const row = await ctx.db.get<{ scores: string }>('SELECT scores FROM kamo_ghost_pool WHERE player_id = ? AND date = ? AND egg_no = ?', playerId, date, eggNo);
  if (!row) return [];
  const v: unknown = JSON.parse(row.scores);
  return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
}

/** ゴーストを GHOST_CHUNK 羽ぶん足す（500羽たまっていれば、なにもしない）。c はその卵のカモ（どこまで走ったかは関係ない）。 */
export async function fillGhosts(ctx: GameCtx, playerId: string, date: string, eggNo: number, c: Career): Promise<void> {
  const have = await ghostPool(ctx, playerId, date, eggNo);
  if (have.length >= GHOST_TRIALS_MAX) return;
  if (!have.length) {
    // はじめての卵のときだけ、古い日の分を消す
    const old = new Date(ctx.now() - GHOST_KEEP_DAYS * DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
    await ctx.db.run('DELETE FROM kamo_ghost_pool WHERE date < ?', old);
  }
  // 1羽ごとに、ほかのリクエストに順番をゆずる（1羽 20〜40 ミリ秒。まとめて走らせると、そのあいだ同じ Worker のほかの返事が止まる）
  const more: number[] = [];
  for (let k = have.length; k < Math.min(GHOST_TRIALS_MAX, have.length + GHOST_CHUNK); k++) {
    more.push(...ghostScores(c, k, k + 1));
    await yieldTurn();
  }
  // 同じ卵の分を、ほかの仕事が先に足していたら書かない（同じ羽を2回数えない・少ないほうで上書きしない）
  const scores = JSON.stringify([...have, ...more]);
  if (!have.length)
    await ctx.db.run('INSERT OR IGNORE INTO kamo_ghost_pool (player_id, date, egg_no, scores) VALUES (?, ?, ?, ?)', playerId, date, eggNo, scores);
  else
    await ctx.db.run(
      'UPDATE kamo_ghost_pool SET scores = ? WHERE player_id = ? AND date = ? AND egg_no = ? AND json_array_length(scores) = ?',
      scores,
      playerId,
      date,
      eggNo,
      have.length,
    );
}
