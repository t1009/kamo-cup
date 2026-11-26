/**
 * 最近引退したカモ（D329。持ち主の「KAMOCUP内でコミュニティみたいに、カモの引退カードを他の人からも見られるようにしたい。最近引退したカモみたいなかんじで」）。
 * みんなの引退の記録を新しい順に出す。カードの絵は /og/k/番号.png、大きく見るのは /k/番号（シェアの着地ページと同じ）。
 * 持ち主はニックネームだけ（番号・回線・手順・点は出さない）。
 */
import type { GameCtx } from './ctx.ts';
import { ownerNickname } from '../core/duckrace.ts';

/** 出す数の上限（新しい順）。 */
export const RECENT_RUNS_MAX = 20;

/** 最近引退したカモ1羽（画面に出すもの）。 */
export interface RecentRun {
  id: number;
  date: string;
  name: string;
  look: number;
  head: string;
  owner: string;
  topPercent: number | null;
}

/** みんなの引退の記録を、新しい順に上限まで。 */
export async function recentRuns(ctx: GameCtx): Promise<RecentRun[]> {
  const rows = await ctx.db.all<{ id: number; player_id: string; date: string; name: string; look: number; head: string; top_percent: number | null }>(
    'SELECT id, player_id, date, name, look, head, top_percent FROM kamo_run ORDER BY created_at DESC, id DESC LIMIT ?',
    RECENT_RUNS_MAX,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    date: r.date,
    name: r.name,
    look: Number(r.look),
    head: r.head,
    owner: ownerNickname(r.player_id),
    topPercent: r.top_percent === null ? null : Number(r.top_percent),
  }));
}
