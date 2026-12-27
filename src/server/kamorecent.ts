/**
 * 最近引退したカモ（D329。持ち主の「KAMOCUP内でコミュニティみたいに、カモの引退カードを他の人からも見られるようにしたい。最近引退したカモみたいなかんじで」）。
 * みんなの引退の記録を新しい順に出す。カードの絵は /og/k/番号.png、大きく見るのは /k/番号（シェアの着地ページと同じ）。
 * 持ち主はニックネームだけ（番号・回線・手順・点は出さない）。
 */
import type { GameCtx } from './ctx.ts';
import { storedHead } from '../core/duckhead.ts';
import { ownerNickname } from '../core/duckrace.ts';
import type { RankFacts } from '../core/duckrank.ts';
import { GHOST_TRIALS } from './kamo.ts';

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
  /** 順位の言葉の材料（D342。画面が rankWords で言葉にする。ゴーストと比べた順位は real: false で、画面は出さない）。順位のない古い記録は null。 */
  rank: RankFacts | null;
}

/** みんなの引退の記録を、新しい順に上限まで。 */
export async function recentRuns(ctx: GameCtx): Promise<RecentRun[]> {
  const rows = await ctx.db.all<{
    id: number;
    player_id: string;
    date: string;
    name: string;
    look: number;
    head: string;
    strip: string;
    top_percent: number | null;
    trials: number | null;
    rank_kind: string | null;
    rank_place: number | null;
    rank_total: number | null;
  }>(
    'SELECT id, player_id, date, name, look, head, strip, top_percent, trials, rank_kind, rank_place, rank_total FROM kamo_run ORDER BY created_at DESC, id DESC LIMIT ?',
    RECENT_RUNS_MAX,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    date: r.date,
    name: r.name,
    look: Number(r.look),
    head: storedHead(r),
    owner: ownerNickname(r.player_id),
    rank: r.top_percent === null ? null : rankFacts({ ...r, top_percent: r.top_percent }),
  }));
}

/** 記録の行から、順位の言葉の材料を作る（D342）。 */
function rankFacts(r: {
  top_percent: number;
  trials: number | null;
  rank_kind: string | null;
  rank_place: number | null;
  rank_total: number | null;
}): RankFacts {
  const place = r.rank_place !== null && r.rank_total !== null ? { n: Number(r.rank_place), of: Number(r.rank_total) } : null;
  return { real: r.rank_kind === 'real', topPercent: Number(r.top_percent), trials: Number(r.trials ?? GHOST_TRIALS), place };
}
