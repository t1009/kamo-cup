/**
 * 引退の決まりの見せ方（D377・D379・D402。卵の日で決まりが変わるので、main.ts から分けた）。
 * - 版22から: だれでも、6着以下が2回続いたら引退。いちばん強い時期を過ぎたら、4着以下が3回続いたときも
 * - 版35から（D458）: 格上と G1 に挑んだ負けは、どちらの続きにも数えない
 * - 版34から（D455）: G1 のクラスでは、4着以下の続きのかわりに、G1 に3回挑んで勝てなければ引退
 * - 12/17 の卵から: 重賞を勝ったカモは「6着以下が2回続くか、4着以下が3回続いたら引退」。12/16 までは「6着以下を1回とったら引退」
 */
import { t as tr } from './i18n.ts';
import { g1Chances, gradedOutNeed, gradedStreakRule, gradedWinner, outStreakNeed, outStreakOf, pastPeak, rulesOf, type Career } from '../../core/duckrace.ts';
import { bigLossRun } from '../../core/duckdare.ts';
import { DARE_RULES, YOUNG_RULES } from '../../core/duckrules.ts';

/** 引退の決まりの文（今日のカモの画面に出す。ほかと同じ「4着以下が続くと引退」だけのカモは null）。 */
export function retireRuleText(c: Career): string | null {
  const rule = streakText(c);
  return rule !== null && rulesOf(c) >= DARE_RULES ? `${rule}${tr('格上と G1 に挑んだ負けは、負けの続きに数えません。')}` : rule;
}

/** 続くと引退になる負けと、いまの数の1文。 */
function streakText(c: Career): string | null {
  const now = { n: gradedOutNeed(c.date), k: outStreakNeed(c), m: bigLossRun(c), j: outStreakOf(c) };
  const tries = c.stage === 'kessho' ? g1Chances(c) : null;
  if (tries !== null)
    return tr('G1 に挑めるのは、あと{t}回（一度も勝てずに使いきると引退）。6着以下が{n}回続いても引退（いま{m}回）。いつでも自分で引退させられます。', {
      ...now,
      t: tries,
    });
  if (rulesOf(c) >= YOUNG_RULES) {
    return pastPeak(c, c.races.length)
      ? tr('6着以下が{n}回続くか、4着以下が{k}回続くと引退（いま6着以下{m}回・4着以下{j}回）。いつでも自分で引退させられます。', now)
      : tr('6着以下が{n}回続くと引退（いま{m}回）。いちばん強い時期を過ぎたら、4着以下が{k}回続いたときも引退。いつでも自分で引退させられます。', now);
  }
  if (!gradedWinner(c)) return null;
  return gradedStreakRule(c.date)
    ? tr('重賞を勝ったカモは、6着以下が{n}回続くか、4着以下が{k}回続くと引退（いま6着以下{m}回・4着以下{j}回）。いつでも自分で引退させられます。', now)
    : tr('重賞を勝ったカモは、6着以下で引退（4着・5着なら走りつづけます）。いつでも自分で引退させられます。');
}
