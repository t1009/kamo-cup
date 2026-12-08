/**
 * 引退の決まりの見せ方（D377。重賞を勝ったカモの引退の決まりが版11で変わったので、main.ts から分けた）。
 * 版11は「6着以下が続いたら引退」（いまは3回）なので、いま何回続いているかも出す。版5〜10は「6着以下を1回とったら引退」のまま。
 */
import { t as tr } from './i18n.ts';
import { gradedOutNeed, gradedOutRun, rulesOf, type Career } from '../../core/duckrace.ts';

/** 重賞を勝ったカモの、引退の決まりの1文（今日のカモの画面に出す）。 */
export function gradedRuleText(c: Career): string {
  const need = gradedOutNeed(rulesOf(c));
  return need > 1
    ? tr('重賞を勝ったカモは、6着以下が{n}回続くと引退（いま{m}回。5着以内で数え直し）。いつでも自分で引退させられます。', {
        n: need,
        m: gradedOutRun(c.races),
      })
    : tr('重賞を勝ったカモは、6着以下で引退（4着・5着なら走りつづけます）。いつでも自分で引退させられます。');
}
