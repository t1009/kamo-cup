/**
 * レースの見せ場（D229。持ち主の「Youtuberとか配信者が、このゲームの実況プレイしたい。と思わせるように」）。
 * ゴールのときに、画面にカットインで見せる瞬間を決める（切り抜きたくなる瞬間）。
 * - kamocup: 自分のカモが KAMO CUP を勝った
 * - comeback: 先頭が COMEBACK_AT まで来たとき、COMEBACK_RANK 番手より後ろにいたカモが勝った（大逆転）
 * 写真判定（2着との差がわずか）は、前からレースの絵が出している。
 */
import { RACE_LEN, type RaceResult } from './duckrace.ts';

/** 大逆転を見るところ（先頭がコースのこの割合まで来たとき）。 */
export const COMEBACK_AT = 0.7;
/** これより後ろ（この番手の次から）にいたカモが勝ったら、大逆転（4番手より後ろ）。 */
export const COMEBACK_RANK = 4;

export type Highlight = 'kamocup' | 'comeback';

/**
 * そのレースの見せ場（なければ null）。
 * @param me 自分のカモの出走表の添字（見物なら -1）
 * @param cup KAMO CUP のレースか
 */
export function raceHighlight(result: RaceResult, me: number, cup: boolean): Highlight | null {
  const winner = result.order[0];
  if (winner === undefined) return null;
  if (cup && winner === me) return 'kamocup';
  const at = result.track.find((row) => Math.max(...row) >= (result.len ?? RACE_LEN) * COMEBACK_AT);
  if (!at) return null;
  const rank = [...at.keys()].sort((a, b) => at[b]! - at[a]!).indexOf(winner);
  return rank >= COMEBACK_RANK ? 'comeback' : null;
}
