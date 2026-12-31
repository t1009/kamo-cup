/**
 * 人と人の対戦（挑戦状。D107）の、出走表と組み立ての計算。
 * 今日のカモ（その日の途中のまま）か、カモ小屋の引退したカモ（引退したときのまま）を、そのとき選んだ調教・エサ・作戦で走らせる。順位には入らない（エキシビション）。
 * ハンデ戦（D154）: 強いカモほど後ろからスタートする（オートレースのハンデ戦と同じ。段ごとの距離は HANDICAP_BACK）。
 * 画面とサーバーは同じこの関数を使う。結果はサーバーが決め、画面は同じ種でレースの絵を作る。
 */
import {
  COURSES,
  PLAIN_FOODS,
  TACTICS,
  WEATHERS,
  classIndex,
  rng,
  type Career,
  type Course,
  type Entrant,
  type Food,
  type Tactic,
  type Training,
  type Weather,
} from './duckrace.ts';
import { TRAININGS, prepareTurn } from './duckturn.ts';

/** 対戦の前に選ぶもの。 */
export interface VersusPrep {
  training: Training;
  food: Food;
  tactic: Tactic;
}

/** 段ごとのスタートを下げる距離（m）。 */
const BACK_M = { maiden: 0, l: 14, graded: 24, g1: 32, g1win: 36 } as const;

/**
 * ハンデ: 段ごとの、スタートを下げる距離（m。未勝利・L・重賞・G1・G1 優勝）。出走するカモのうち、いちばん下の段を 0 m にそろえる。
 * 段の間の能力の差は同じではない（未勝利と L の差が大きく、G1 と G1 優勝の差は小さい）ので、段ごとに決める（scripts/duck-handicap.ts。D154）。
 */
export const HANDICAP_BACK: readonly number[] = [BACK_M.maiden, BACK_M.l, BACK_M.graded, BACK_M.g1, BACK_M.g1win];
/** ハンデの段の名前（引退カードに出ている段と同じ考え方）。 */
export const HCAP_LABEL = ['未勝利', 'L', '重賞', 'G1', 'G1 優勝'] as const;

/**
 * ハンデの段（未勝利 0・L 1・重賞 2・G1 3・G1 優勝 4）。いちばん上まで行ったクラスで決める（隠れた能力は使わない。ハンデから得意がばれないように）。
 * 格上に挑んだだけのクラスも数える（強い相手と走ったカモのほうが育っているため。引退カードの見出しは、版22から挑んだだけでは数えない。D456）。
 */
export function handicapStep(c: Career): number {
  const top = Math.max(c.peak ?? 0, classIndex(c.stage), ...c.races.map((r) => classIndex(r.stage)), 0);
  return top + (c.races.some((r) => r.stage === 'kessho' && r.place === 1) ? 1 : 0);
}

/** 何も選ばなかったときの手順（休ませて、パン、おまかせ）。 */
export const DEFAULT_PREP: VersusPrep = { training: 'rest', food: 'pan', tactic: 'jizai' };

/** 送られた手順が正しい形か。 */
export function validVersusPrep(x: unknown): x is VersusPrep {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return TRAININGS.includes(o.training as Training) && PLAIN_FOODS.includes(o.food as Food) && TACTICS.includes(o.tactic as Tactic);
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
  const e: Entrant = { ...me, tactic: p.tactic, owner, hcap: handicapStep(c) };
  delete e.isPlayer;
  return e;
}

/** 対戦のコースと天気の種に混ぜる値（出走表の枠の乱数とずらす）。 */
const COURSE_SEED_SALT = 0x68e31da4;

/** 対戦のコースと天気（種で決まる。待っているあいだに見せて、調教を考えてもらう）。 */
export function versusCourse(seed: number): { course: Course; weather: Weather } {
  const r = rng(seed ^ COURSE_SEED_SALT);
  return { course: COURSES[Math.floor(r() * COURSES.length)]!, weather: WEATHERS[Math.floor(r() * WEATHERS.length)]! };
}

/** 対戦の1レースの最大の頭数（羽。枠は1から）。 */
export const VERSUS_MAX = 6;

/**
 * 出走表（枠の順）。人のカモだけで走る（CPU は入れない。2〜6羽）。枠は種で決める。
 * ハンデ: いちばん下の段のカモを 0 m にして、段ごとの距離の差だけ後ろからスタートする（back）。
 * @param humans 人のカモ（6羽まで）
 * @param table 段ごとの距離（測るときだけ変える）
 * @returns 出走表と、humans の k 番目が出走表の何番目か（at）
 */
export function versusField(humans: readonly Entrant[], seed: number, table: readonly number[] = HANDICAP_BACK): { field: Entrant[]; at: number[] } {
  const r = rng(seed);
  const lanes = Array.from({ length: VERSUS_MAX }, (_, i) => i + 1);
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j]!, lanes[i]!];
  }
  const backOf = (h: Entrant) => table[Math.max(0, Math.min(table.length - 1, h.hcap ?? 0))]!;
  const low = Math.min(...humans.slice(0, VERSUS_MAX).map(backOf));
  const list = humans.slice(0, VERSUS_MAX).map((h, k) => {
    const back = backOf(h) - low;
    const e: Entrant = { ...h, lane: lanes[k]! };
    if (back > 0) e.back = back;
    else delete e.back;
    return e;
  });
  const field = list.toSorted((x, y) => x.lane - y.lane);
  return { field, at: list.map((h) => field.findIndex((e) => e.lane === h.lane)) };
}
