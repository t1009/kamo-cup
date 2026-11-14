/**
 * 人と人の対戦（挑戦状・いっせいレース。D107）の、出走表と組み立ての計算。
 * 今週のカモ（シーズンの途中のまま）を、そのとき選んだ調教・エサ・作戦で走らせる。シーズンの戦績と順位には入らない（エキシビション）。
 * 画面とサーバーは同じこの関数を使う。結果はサーバーが決め、画面は同じ種でレースの絵を作る。
 */
import {
  COURSES, TACTICS, WEATHERS, rng,
  type Career, type Course, type Entrant, type Food, type Tactic, type Training, type Weather,
} from './duckrace.ts';
import { FOODS, TRAININGS, prepareTurn } from './duckturn.ts';

/** 対戦の前に選ぶもの。 */
export interface VersusPrep {
  training: Training;
  food: Food;
  tactic: Tactic;
}

/** 何も選ばなかったときの手順（休ませて、パン、おまかせ）。 */
export const DEFAULT_PREP: VersusPrep = { training: 'rest', food: 'pan', tactic: 'jizai' };

/** 送られた手順が正しい形か。 */
export function validVersusPrep(x: unknown): x is VersusPrep {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return TRAININGS.includes(o.training as Training) && FOODS.includes(o.food as Food) && TACTICS.includes(o.tactic as Tactic);
}

/**
 * 今週のカモを、選んだ手順で走らせるときの1羽（調教・エサ・やる気・わざは本番と同じ計算）。
 * @param c 今週のカモ（シーズンの途中のまま。引退していてもよい）
 * @param key その人の鍵（サーバーが決めたもの）
 * @param owner 持ち主の呼び名
 */
export function versusEntrant(c: Career, key: string, p: VersusPrep, owner: string): Entrant {
  const prep = prepareTurn(c, key, { option: 0, training: p.training, food: p.food, tactic: p.tactic });
  const me = prep.field.find((e) => e.isPlayer)!;
  // 作戦は、未勝利戦のカモでも選べる（対戦では全員が選ぶ）
  const e: Entrant = { ...me, tactic: p.tactic, owner };
  delete e.isPlayer;
  return e;
}

/** 対戦のコースと天気（種で決まる。待っているあいだに見せて、調教を考えてもらう）。 */
export function versusCourse(seed: number): { course: Course; weather: Weather } {
  const r = rng(seed ^ 0x68e31da4);
  return { course: COURSES[Math.floor(r() * COURSES.length)]!, weather: WEATHERS[Math.floor(r() * WEATHERS.length)]! };
}

/**
 * 出走表（枠の順）。人のカモだけで走る（CPU は入れない。2〜6羽）。枠は種で決める。
 * @param humans 人のカモ（6羽まで）
 * @returns 出走表と、humans の k 番目が出走表の何番目か（at）
 */
export function versusField(humans: readonly Entrant[], seed: number): { field: Entrant[]; at: number[] } {
  const r = rng(seed);
  const lanes = [1, 2, 3, 4, 5, 6];
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j]!, lanes[i]!];
  }
  const list = humans.slice(0, 6).map((h, k) => ({ ...h, lane: lanes[k]! }));
  const field = [...list].sort((x, y) => x.lane - y.lane);
  return { field, at: list.map((h) => field.findIndex((e) => e.lane === h.lane)) };
}
