/**
 * 好きな天気の手がかり（決まりの版36。D462）: 好きな天気で走ると、3戦めまでに必ず1度は、楽しそうにする（実況が言う）。
 * 前は1戦ごとに3割の運まかせで、4羽に1羽が、楽しそうな日を一度も見せないまま引退していた。変わるのは実況の言葉だけで、走りの計算には入らない。
 * 必ず見せるので、3戦走っても楽しそうでなかった天気は「ちがう」と言える。
 */
import { lifeClues } from './duckclues.ts';
import { WEATHERS, type Career, type Weather } from './duckrace.ts';
import { GLAD_RULES, rulesOf } from './duckrules.ts';

/** 好きな天気で、この数を走るまでに、必ず1度は楽しそうにする。 */
const GLAD_BY = 3;

/** これから走るレースで、必ず楽しそうにするか（好きな天気の3戦めで、まだ1度も楽しそうにしていない）。weather は、そのレースの天気。 */
export function owesGlad(c: Career, weather: Weather): boolean {
  if (rulesOf(c) < GLAD_RULES || weather !== c.ability.weather) return false;
  const { runs, happy } = lifeClues(c.races).weather[weather];
  return happy === 0 && runs + 1 >= GLAD_BY;
}

/** 好きな天気ではないと分かっている天気（3戦走っても、楽しそうでなかった）。 */
export function notFavorites(c: Career): Weather[] {
  if (rulesOf(c) < GLAD_RULES) return [];
  const { weather } = lifeClues(c.races);
  return WEATHERS.filter((w) => weather[w].runs >= GLAD_BY && weather[w].happy === 0);
}
