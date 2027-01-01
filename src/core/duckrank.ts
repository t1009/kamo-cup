/**
 * 引退カードの順位の言葉（D342）。カードの絵・シェアの文・引退カードの画面・シェアの着地ページの説明文で、同じ言葉を使う。
 * 本物のプレイヤーが30人以上なら「上位〇%」、3人から29人の日は本物の人数で「〇人中 △位」。
 * でたらめに育てたカモ（ゴースト）と比べた順位は、どこにも出さない（D211。持ち主の「500羽と比べての上位何パーセントは要らない」）。
 */

/** 本物の人数で「〇人中 △位」を出せる人数（自分をふくむ。2人では1位か最下位しかなく、珍しさにならない）。 */
export const MIN_REAL_FOR_PLACE = 3;

/** 引退したときの順位（サーバーが決めて残したもの）。 */
export interface RankFacts {
  /** topPercent と trials が、本物のプレイヤー（30人以上）と比べた数か（でなければゴースト）。 */
  real: boolean;
  topPercent: number;
  trials: number;
  /** 本物のプレイヤーの中での着（n）と人数（of。自分をふくむ）。順位のない卵（2羽目から）や古い記録はない。 */
  place?: { n: number; of: number } | null;
}

/** 順位の言葉（big: カードでいちばん大きく・of: その上に小さく・short: 説明文・share: シェアの文・note: 画面の1行）。 */
export interface RankWords {
  big: string;
  of: string;
  short: string;
  share: string;
  note: string;
}

/** これより上（%）のカモは「上位〇%の珍しさ」と言う（カードのすぐ上と、カードの絵の中。D459・D460）。 */
export const RARE_TOP = 20;
/** 人数を3けたごとの区切りつきで書く（日本語も英語も 1,200）。 */
const withCommas = (n: number): string => n.toLocaleString('en-US');

/** 引退の順位の言葉（出せる順位がなければ null。そのときカードは肩書きをいちばん大きく出す）。 */
export function rankWords(f: RankFacts, en: boolean): RankWords | null {
  if (f.real) {
    const short = en ? `Top ${f.topPercent}% of ${withCommas(f.trials)} players` : `${withCommas(f.trials)}人中 上位${f.topPercent}%`;
    return en
      ? { big: `Top ${f.topPercent}%`, of: `of ${withCommas(f.trials)} players`, short, share: `${short} today`, note: `${short} who raised today's egg` }
      : { big: `上位 ${f.topPercent}%`, of: `${withCommas(f.trials)}人の中で`, short, share: `今日の${short}`, note: `今日の卵を育てた ${short}` };
  }
  const p = f.place;
  if (!p || p.of < MIN_REAL_FOR_PLACE) return null;
  const short = en ? `#${p.n} of ${withCommas(p.of)} players` : `${withCommas(p.of)}人中 ${p.n}位`;
  return en
    ? { big: `#${p.n} of ${withCommas(p.of)}`, of: 'Same-egg players', short, share: `${short} today`, note: `${short} who raised today's egg` }
    : { big: short, of: '同じ卵を育てた中で', short, share: `今日の${short}`, note: `今日の卵を育てた ${short}` };
}
