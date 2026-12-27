/**
 * 賞金ランキング（D426。持ち主の「賞金ランキングも置いておくといいかなっておもう」）。
 * 引退したカモを、かせいだ賞金の多い順に出す。カードの絵は /og/k/番号.png、大きく見るのは /k/番号（最近引退したカモと同じ）。
 * 持ち主はニックネームだけ（番号・回線・手順・点は出さない）。
 */
import type { GameCtx as GameContext } from './ctx.ts';
import { storedHead } from '../core/duckhead.ts';
import { ownerNickname } from '../core/duckrace.ts';

/** 出す数の上限（賞金の多い順）。 */
export const PRIZE_RANK_MAX = 20;

/** 賞金ランキングの1羽（画面に出すもの）。 */
interface PrizeRow {
  /** 順位（1 から）。同じ賞金は同じ順位。 */
  rank: number;
  id: number;
  name: string;
  look: number;
  head: string;
  owner: string;
  prize: number;
  /** 見ている人のカモか。 */
  mine: boolean;
}

/** 賞金の多い順に、上限まで。同じ賞金は、先に引退したカモが上。賞金のないカモは出さない。me は見ている人の番号（はじめての人は null）。 */
export async function prizeRanking(context: GameContext, me: string | null): Promise<PrizeRow[]> {
  const rows = await context.db.all<{ id: number; player_id: string; name: string; look: number; head: string; strip: string; prize: number }>(
    'SELECT id, player_id, name, look, head, strip, prize FROM kamo_run WHERE prize > 0 ORDER BY prize DESC, created_at, id LIMIT ?',
    PRIZE_RANK_MAX,
  );
  const prizes = rows.map((r) => Number(r.prize));
  return rows.map((r) => ({
    rank: prizes.indexOf(Number(r.prize)) + 1,
    id: Number(r.id),
    name: r.name,
    look: Number(r.look),
    head: storedHead(r),
    owner: ownerNickname(r.player_id),
    prize: Number(r.prize),
    mine: r.player_id === me,
  }));
}
