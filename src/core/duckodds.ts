/**
 * コンピューターの予想オッズ（D266。持ち主の「出てくるオッズに関しては信憑性を感じない」）。
 * 前は記者の印から作った見物人の人気（それらしい数字）だった。いまは、出走表のレースを本当の計算（simulateRace）で何度か走らせ、
 * カモごとのタイムの平均とばらつきから勝つ見こみを出し、オッズにする（払い戻し率 ODDS_PAYBACK。競走の予想オッズと同じ考え方）。
 * - 走らせる種は、そのレースの種とは別（結果の先読みにならない）。同じ出走表なら、いつも同じオッズ。
 * - 自分のカモは、隠れた得意（区間の並び・持久力・得意な天気・性格・気質）がオッズから読めないように、平らな能力で見る（記者の印と同じ。D140）。
 * - 1回の計算は数ミリ秒かかるので、走らせるのは ODDS_SIMS 回だけ。勝つ見こみは、タイムを正規分布とみなして ODDS_DRAWS 回くじを引いて数える。
 */
import { SECTIONS, WEATHERS, rng, simulateRace, type Course, type Entrant, type Going, type Weather } from './duckrace.ts';

/** 走らせる回数。 */
export const ODDS_SIMS = 30;
/** 勝つ見こみを数えるくじの回数（タイムの正規分布から引く）。 */
const ODDS_DRAWS = 4000;
/** 払い戻し率（勝つ見こみ p のカモのオッズは ODDS_PAYBACK / p）。 */
export const ODDS_PAYBACK = 0.8;
/** オッズの下限と上限。 */
export const ODDS_MIN = 1.1;
const ODDS_MAX = 99.9;
/** オッズを 0.1 倍で丸めるための数。 */
const ODDS_ROUND = 10;
/** タイムのばらつきの下限（tick。走らせた回数が少なくて、ばらつきが0に見えるとき）。 */
const SD_FLOOR = 2;
/** 1回も勝たなかったカモにも残す、勝ちの足し前（くじの数に足す。オッズが上限にはりつかないように）。 */
const WIN_PRIOR = 0.5;
/** 走らせる種をレースの種からずらす数。 */
const ODDS_SALT = 0x2f6e_1a9d;
/** 走らせる回ごとに種をずらす数（素数）。 */
const SIM_STEP = 7919;
/** 自分のカモを見るときの持久力（卵の平均。記者の印と同じ）。 */
const PLAYER_STAMINA = 5.5;
/** 正規分布のくじ（Box-Muller）で使う 2π と、対数にかける数（-2）。 */
const TWO_PI = 2 * Math.PI;
const BOX_MULLER_LOG = -2;

/** 自分のカモの、オッズで見る平らな能力（区間は合計を3つに等しく・持久力は卵の平均・得意な天気はこのレースの天気でない・性格と気質はなし）。 */
function publicView(e: Entrant, weather: Weather): Entrant {
  if (!e.isPlayer) return e;
  const a = e.ability;
  const avg = (a.run + a.swim + a.fly) / SECTIONS.length;
  const other = WEATHERS.find((w) => w !== weather)!;
  const rest = { ...a };
  delete rest.quirk2;
  return {
    ...e,
    ability: { ...rest, run: avg, swim: avg, fly: avg, stamina: PLAYER_STAMINA, weather: other, quirk: 'majime', weight: 0, temper: 0, wits: 0, grit: 0 },
  };
}

/**
 * 出走表の予想オッズ（出走表の順）。
 * @param rules 決まりの版（simulateRace に渡す）
 * @param seed そのレースの種（ここから別の種を作って走らせる）
 */
export function simOdds(field: readonly Entrant[], course: Course, weather: Weather, going: Going, rules: number, seed: number): number[] {
  const view = field.map((e) => publicView(e, weather));
  const n = view.length;
  const times: number[][] = view.map(() => []);
  for (let k = 0; k < ODDS_SIMS; k++) {
    const res = simulateRace(view, (seed ^ ODDS_SALT) + k * SIM_STEP, course, weather, false, going, rules);
    res.finish.forEach((t, i) => times[i]!.push(t));
  }
  const mean = times.map((ts) => ts.reduce((a, b) => a + b, 0) / ts.length);
  const sd = times.map((ts, i) => Math.max(SD_FLOOR, Math.sqrt(ts.reduce((a, t) => a + (t - mean[i]!) ** 2, 0) / ts.length)));
  // タイムを正規分布とみなして、くじで1着を数える
  const r = rng(seed ^ ODDS_SALT);
  const wins = new Array<number>(n).fill(0);
  for (let d = 0; d < ODDS_DRAWS; d++) {
    let best = 0;
    let bestT = Infinity;
    for (let i = 0; i < n; i++) {
      const z = Math.sqrt(BOX_MULLER_LOG * Math.log(1 - r())) * Math.cos(TWO_PI * r());
      const t = mean[i]! + sd[i]! * z;
      if (t < bestT) {
        bestT = t;
        best = i;
      }
    }
    wins[best]! += 1;
  }
  return wins.map((w) => {
    const p = (w + WIN_PRIOR) / (ODDS_DRAWS + WIN_PRIOR * n);
    return Math.min(ODDS_MAX, Math.max(ODDS_MIN, Math.round((ODDS_PAYBACK / p) * ODDS_ROUND) / ODDS_ROUND));
  });
}
