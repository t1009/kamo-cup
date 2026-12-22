/**
 * 引退の記録の「読み当て」（D387 で kamo.ts から分けた）。
 * 日が変わったカモは、読み当てをしなくても引退の記録になる（次の朝を、読み当てではなく子の卵から始めるため）。読み当ては、そのあとで1回だけ答えられる。
 */
import type { Career } from '../core/duckrace.ts';
import { quizHits, validQuiz } from '../core/duckturn.ts';
import { GameError, type GameCtx as GameContext } from './ctx.ts';

/** 読み当てをまだしていない印（kamo_run.read_hits。0〜3 は当たった数）。 */
const READ_OPEN = -1;

/** 読み当てがまだか（答えを外に出さず、カードの絵もキャッシュさせない）。 */
export const readOpen = (run: { read_hits: number }): boolean => Number(run.read_hits) === READ_OPEN;

/** 引退の記録に残す、読み当ての当たった数。日が変わったカモ（dayOver）だけ、答えがなくてもよい。 */
export function readHitsOf(c: Career, quiz: unknown, dayOver: boolean): number {
  if (dayOver && (quiz === null || quiz === undefined)) return READ_OPEN;
  if (!validQuiz(quiz)) throw new GameError('読み当ての答えが読めません');
  return quizHits(c, quiz);
}

/** もう残っている引退の記録に、あとから読み当ての答えを足す（まだ答えていないときの1回だけ。答えがなければ、そのまま返す）。 */
export async function answerLater<R extends { id: number; read_hits: number }>(ctx: GameContext, run: R, quiz: unknown): Promise<R> {
  if (!readOpen(run) || quiz === null || quiz === undefined) return run;
  const row = await ctx.db.get<{ duck: string }>('SELECT duck FROM kamo_run WHERE id = ?', run.id);
  if (!row) return run;
  const hits = readHitsOf(JSON.parse(row.duck) as Career, quiz, false);
  await ctx.db.run('UPDATE kamo_run SET read_hits = ? WHERE id = ? AND read_hits = ?', hits, run.id, READ_OPEN);
  return { ...run, read_hits: hits };
}
