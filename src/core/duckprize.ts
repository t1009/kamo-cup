/**
 * レースの賞金と、重賞の収得賞金（duckrace.ts から分けた。D402）。ほかのモジュールを読み込まない。
 */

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
