/**
 * ベータの席（D184）: 公開のはじめは、先着の決まった数（環境変数 KAMO_BETA_SEATS。例 30）の人だけが今日の卵を走れる。
 * 登録はいらない（いつもの cookie の人ごと）。名前を決めたときに席をとり、1戦目を送るときにも確かめる（画面を通らずに走らせない）。
 * 1つの回線からとれる席は2つまで（1人で席を埋めないように）。席の数を 0 か未設定にすると、席はなく、だれでも遊べる。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { HTTP } from './http.ts';

/** 1つの回線からとれる席の数。 */
export const SEATS_PER_NETWORK = 2;

/** ベータの席のようす（画面に出す）。mine は自分の席の番号（なければ null）。 */
export interface BetaView {
  seats: number;
  taken: number;
  mine: number | null;
}

/** 席のようす。 */
export async function betaView(ctx: GameCtx, seats: number, playerId: string): Promise<BetaView> {
  const row = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_beta');
  const mine = await ctx.db.get<{ seat: number }>('SELECT seat FROM kamo_beta WHERE player_id = ?', playerId);
  return { seats, taken: Number(row?.n ?? 0), mine: mine ? Number(mine.seat) : null };
}

/**
 * 席をとる（もう持っていれば、そのまま）。満席・同じ回線の上限なら、画面に出せる言葉で断る。
 * @param network 回線（IP の頭の部分から作った印）
 */
export async function claimSeat(ctx: GameCtx, seats: number, playerId: string, network: string): Promise<BetaView> {
  const v = await betaView(ctx, seats, playerId);
  if (v.mine !== null) return v;
  if (v.taken >= seats) throw new GameError('ベータの席は満席です', HTTP.conflict);
  const same = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_beta WHERE network_key = ?', network);
  if (Number(same?.n ?? 0) >= SEATS_PER_NETWORK) throw new GameError('この回線からとれるベータの席は、もういっぱいです', HTTP.conflict);
  // 番号は、とった順（同時にとっても重ならないよう、いちばん大きい番号の次にする）
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_beta (player_id, network_key, seat, created_at) SELECT ?, ?, COALESCE(MAX(seat), 0) + 1, ? FROM kamo_beta',
    playerId,
    network,
    new Date(ctx.now()).toISOString(),
  );
  const after = await betaView(ctx, seats, playerId);
  // 同時にとって、番号が席の数を超えたら、とり消す（満席）
  if (after.mine === null || after.mine > seats) {
    await ctx.db.run('DELETE FROM kamo_beta WHERE player_id = ?', playerId);
    throw new GameError('ベータの席は満席です', HTTP.conflict);
  }
  return after;
}

/** ベータの席を持っているか（実績「はじまりのカモ使い」に使う）。 */
export async function hasSeat(ctx: GameCtx, playerId: string): Promise<boolean> {
  return !!(await ctx.db.get<{ seat: number }>('SELECT seat FROM kamo_beta WHERE player_id = ?', playerId));
}
