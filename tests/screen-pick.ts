/**
 * 札のない決まりの版（版18まで）の、画面の「おまかせ」と同じ選び方の1戦（作戦を選べるレースは、いつも先行）。わざのテストが使う。
 */
import { autoFood, autoOption } from '../src/core/duckauto.ts';
import { optionFit, trustOf } from '../src/core/duckmemo.ts';
import { memoOf } from '../src/core/duckplan.ts';
import { trainAdvice } from '../src/core/duckpreptip.ts';
import { canPickTactic, raceOptions, type Career } from '../src/core/duckrace.ts';
import { rulesOf } from '../src/core/duckrules.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';

/** おまかせの1戦。 */
export function screenPick(c: Career, key: string): TurnChoice {
  const options = raceOptions(c, key);
  const memo = c.races.length > 0 ? memoOf(c) : null;
  const option = autoOption(options.map((o) => (memo ? optionFit(memo, o).mark : null)));
  const race = options[option]!;
  const last = c.races.at(-1)?.training ?? null;
  const training = trainAdvice(race, last, c.motivation, { trust: trustOf(c.races), races: c.races.length, stage: c.stage }).pick;
  return { option, training, food: autoFood(c.races, race, rulesOf(c)), ...(canPickTactic(c) ? { tactic: 'senko' as const } : {}) };
}
