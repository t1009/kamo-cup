/**
 * レースの賞金と、重賞の収得賞金（duckrace.ts から分けた。D402）。
 */
import { SPRINT_RULES } from './duckrules.ts';
import { DERBY_CUP } from './duckyoung.ts';

/** 着順ごとの表を、1着から順の配列にする（表の数が何着のものか読めるように、名前を付けて書くため）。 */
function byPlace(p: { first: number; second: number; third?: number }): readonly number[] {
  return p.third === undefined ? [p.first, p.second] : [p.first, p.second, p.third];
}

/**
 * 重賞の収得賞金（G1 に出られるかを決める。1着・2着）。版23の日までは、G1_LINE たまると G1 へ（版24からは着順で決まり、賞金は順位の点だけに使う。D410）。
 * G2 を勝てばすぐ G1。G3 なら、勝ったうえに、もう1つ2着以上（重賞を2つ勝つ、G3 1勝＋重賞2着1回）。
 */
export const GRADE_EARN: Record<'junkessho' | 'g2', readonly number[]> = {
  junkessho: byPlace({ first: 2, second: 1 }),
  g2: byPlace({ first: 3, second: 1 }),
};
/** この収得賞金がたまると G1 のクラスへ。 */
export const G1_LINE = 3;
/** 着順ごとの賞金（クラスごと。1着・2着・3着。それより下は0）。 */
export const PLACE_PRIZE: Record<'maiden' | 'yosen' | 'junkessho' | 'g2' | 'kessho', readonly number[]> = {
  maiden: byPlace({ first: 100, second: 30, third: 15 }),
  yosen: byPlace({ first: 150, second: 50, third: 25 }),
  junkessho: byPlace({ first: 250, second: 90, third: 45 }),
  g2: byPlace({ first: 400, second: 150, third: 70 }),
  kessho: byPlace({ first: 1000, second: 400, third: 200 }),
};

/** 最後の1戦の賞金（版28。D426）。G1 を勝ったカモだけが走れるので、G1 の優勝（1,000）より高い。 */
const LAST_PRIZE = {
  cup: byPlace({ first: 3000, second: 1200, third: 600 }),
  derby: byPlace({ first: 2000, second: 800, third: 400 }),
} as const;

/** 賞金を引くのに要ること。cup は最後の1戦の番号（DERBY_CUP なら KAMO DERBY、ほかは KAMO CUP。ふつうのレースは null）。 */
export interface PrizeRace {
  grade: keyof typeof PLACE_PRIZE;
  place: number;
  cup: number | null;
}
/** そのレースの、着順の賞金（pt）。版27までは、最後の1戦も G1 と同じ。 */
export function placePrize(rules: number, { grade, place, cup }: PrizeRace): number {
  const last = cup === DERBY_CUP ? LAST_PRIZE.derby : LAST_PRIZE.cup;
  const table = cup !== null && rules >= SPRINT_RULES ? last : PLACE_PRIZE[grade];
  return table[place - 1] ?? 0;
}
