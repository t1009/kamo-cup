/**
 * はじめての1羽の出走前に、何をいつから出すか（D417。6人のレビュアーが全員「1戦目は見るだけなのに、2戦目で急に字が増える」と言った）。
 * 2戦目は札だけ、3戦目から読みメモとコースの状態の札、4戦目から今日の G1（仕上げ）と次の卵。どれも隠すだけで、レースの計算は変えない。
 */
import type { Career } from '../../core/duckrace.ts';

/** 出走前に出すもの。 */
export interface Ease {
  /** 読みメモとコースの状態の札。 */
  memo: boolean;
  /** 今日の G1（仕上げ）と、次の卵の帯。 */
  goal: boolean;
}
/** 読みメモを出しはじめる、それまでに走った数（3戦目から）。 */
const MEMO_AFTER = 2;
/** 今日の G1 を出しはじめる、それまでに走った数（4戦目から）。 */
const GOAL_AFTER = 3;

/** はじめて遊んだ日の、1羽目のカモか（days は、図鑑の遊んだ日。0時をまたいで走りつづけても変わらない）。 */
export const isFirstDuck = (c: Career, days: readonly string[]): boolean => !c.eggNo && !days.some((day) => day < c.date);

/**
 * 出走前に出すもの。重賞まで上がったカモには、G1 が近いのでぜんぶ出す。
 * @param first はじめての日の、1羽目のカモか
 */
export function easeOf({ races, stage }: Career, first: boolean): Ease {
  const all = !first || stage === 'junkessho' || stage === 'kessho';
  return { memo: all || races.length >= MEMO_AFTER, goal: all || races.length >= GOAL_AFTER };
}
