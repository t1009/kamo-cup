/**
 * 引退の決まりの見せ方（D377・D379。重賞を勝ったカモの引退の決まりが卵の日で変わるので、main.ts から分けた）。
 * 12/17 の卵からは「6着以下が2回続くか、4着以下が3回続いたら引退」なので、いま何回続いているかも出す。12/16 までの卵は「6着以下を1回とったら引退」のまま。
 */
import { t as tr } from './i18n.ts';
import { gradedOutNeed, gradedOutRun, gradedStreakRule, outStreakNeed, outStreakOf, type Career } from '../../core/duckrace.ts';

/** 重賞を勝ったカモの、引退の決まりの1文（今日のカモの画面に出す）。 */
export function gradedRuleText(c: Career): string {
  return gradedStreakRule(c.date)
    ? tr('重賞を勝ったカモは、6着以下が{n}回続くか、4着以下が{k}回続くと引退（いま6着以下{m}回・4着以下{j}回）。いつでも自分で引退させられます。', {
        n: gradedOutNeed(c.date),
        k: outStreakNeed(c),
        m: gradedOutRun(c.races),
        j: outStreakOf(c),
      })
    : tr('重賞を勝ったカモは、6着以下で引退（4着・5着なら走りつづけます）。いつでも自分で引退させられます。');
}
