/**
 * 調教の突発の出来事（版12。D388。持ち主の「苦手を練習すると一気に上達しやすくなる、みたいなバフ要素。突発的な」「たまに練習が併せ鴨になるとか」）。
 * 調教を選ぶ前に知らせるので、「今日のレースに効く調教」か「いまだけ大きく伸びる調教」かを選ぶことになる。
 * - コツの日: いちばん苦手な区間のコツをつかみそう。その区間の調教をすると、一気に伸びる
 * - 併せ鴨: 先輩のカモが、いっしょに練習してくれる。どの区間の調教でも、大きく伸びる
 * ほかのモジュールを読み込まない（duckrace.ts から読む。区間の型は、同じ字の並びをここにも書く）。
 */
type Sec = 'run' | 'swim' | 'fly';

/** 突発の出来事がある決まりの版。 */
export const PRACTICE_RULES = 12;

/** 突発の出来事。併せ鴨の pick は、先輩のカモの見た目と名前を決める 0 以上 1 未満の数。 */
export type Practice = { kind: 'kotsu'; section: Sec } | { kind: 'awase'; pick: number };

/**
 * 起きやすさと、伸びの倍率（シミュレーションで決めた。D388）。
 * 2戦目（sureAfter 戦を走ったあと）は必ず起きる（2戦目のあたりでやめる人が多く、「自分は何もしていない」と言われたので、早いうちに1回選んでもらう）。
 */
export const PRACTICE = { sureAfter: 1, chance: 0.25, kotsuShare: 0.6, kotsuGrow: 5, awaseGrow: 2.5 } as const;

/** この1戦の前に起きる出来事（なければ null）。races は走った数、weakest はいちばん苦手な区間、random は決まった種の乱数、chance は起きる見込み（版31からは少ない。D434）。 */
export function pickPractice(races: number, weakest: Sec, random: () => number, chance: number = PRACTICE.chance): Practice | null {
  if (races < PRACTICE.sureAfter) return null;
  const happens = random() < chance || races === PRACTICE.sureAfter;
  if (!happens) return null;
  return random() < PRACTICE.kotsuShare ? { kind: 'kotsu', section: weakest } : { kind: 'awase', pick: random() };
}

/** その調教をしたときの、出来事での伸びの倍率（効かない調教は 1）。 */
export function practiceGrow(p: Practice | null, training: string): number {
  if (p?.kind === 'kotsu') return training === p.section ? PRACTICE.kotsuGrow : 1;
  if (p?.kind === 'awase') return ['run', 'swim', 'fly'].includes(training) ? PRACTICE.awaseGrow : 1;
  return 1;
}
