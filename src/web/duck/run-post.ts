/**
 * 引退の記録を、サーバーに送る（D387 で main.ts から分けた）。
 */

import { RUN_POST_TIMEOUT_MS } from './timing.ts';

/** サーバーに保存できた記録（番号と、同じ卵の全員の中の順位。人数が少ないうちは topPercent は null）。 */
export interface Saved {
  id: number;
  /** その日の今日の卵を育てた人数。 */
  total: number;
  /** サーバーが決めた上位〇%と、比べた数・相手（real は本物のプレイヤー、ghost はゴースト）。 */
  topPercent: number;
  trials: number;
  real: boolean;
  /** 本物のプレイヤーの中での着と人数（D342）。 */
  place: { n: number; of: number } | null;
}

/** 引退の記録を1つ送る（10秒で切る）。 */
export async function postRun(payload: unknown): Promise<Saved | null> {
  try {
    const signal = AbortSignal.timeout(RUN_POST_TIMEOUT_MS);
    // サーバーは、人が少ない日はゴースト500羽と比べる（数秒かかる）ので、10秒まで待つ
    const response = await fetch('/api/kamo/run', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify(payload),
    });
    if (!response.ok) return null;
    const row = (await response.json()) as Record<string, unknown> & { rank?: { total?: unknown } | null };
    if (typeof row.id !== 'number' || typeof row.top_percent !== 'number' || typeof row.trials !== 'number') return null;
    const total = typeof row.rank?.total === 'number' ? row.rank.total : 0;
    const place = typeof row.rank_place === 'number' && typeof row.rank_total === 'number' ? { n: row.rank_place, of: row.rank_total } : null;
    return { id: row.id, total, topPercent: row.top_percent, trials: row.trials, real: row.rank_kind === 'real', place };
  } catch {
    return null;
  }
}
