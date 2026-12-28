/**
 * 成長の型（D204・D235・D395）: 早熟は生まれつき強く早く衰える、晩成は弱く生まれてよく伸び、遅く衰える。決まりの版ごとの数の表（duckrace.ts から分けた）。
 */
import { GROWTH_PEAK_RULES } from './duckrules.ts';

export type GrowthType = 'soujuku' | 'futsu' | 'bansei';
export const GROWTH_LABEL: Record<GrowthType, string> = { soujuku: '早熟', futsu: 'ふつう', bansei: '晩成' };

/**
 * 成長の型ごとの数: born 生まれつきの区間の能力の足し引き、grow 調教の伸びの倍率、peak この戦数までは衰えない、
 * life この戦数で衰えきる（版4までは引退。版5からは、G1 を勝ったカモが KAMO CUP だけを選べる戦数）。
 */
interface GrowthBase {
  born: number;
  grow: number;
  peak: number;
  life: number;
}
/** 決まりの版の、型の数: maiden 未勝利戦を走れる戦数、decline peak 戦を過ぎてから1戦ごとに下がる区間の能力。 */
export interface GrowthSpec extends GrowthBase {
  maiden: number;
  decline: number;
}

/** 版2: 早熟は8戦・ふつうは11戦・晩成は15戦で引退（持ち主の「7〜15戦くらい」）。 */
export const GROWTH: Record<GrowthType, GrowthBase> = {
  soujuku: { born: 0.8, grow: 0.8, peak: 4, life: 8 },
  futsu: { born: 0, grow: 1, peak: 7, life: 11 },
  bansei: { born: -0.8, grow: 1.5, peak: 10, life: 15 },
};
/** 未勝利戦を走れる戦数（版2まで）と、1戦ごとの衰え（版16まで）は、どの型も同じ。 */
const MAIDEN_V2 = 7;
const DECLINE_V2 = 0.3;

/**
 * 晩成の手直し（D235。決まりの版3から。持ち主の「晩成だと未勝利のまま終わりやすい」）。晩成は未勝利戦を9戦まで走れ、生まれつきの弱さも小さい。
 * 育成ゲームの晩成と同じく、デビューからしばらくは勝ちにくいが、待つと伸びる。
 */
const GROWTH_FIX_RULES = 3;
const FIX_V3: Record<GrowthType, { born: number; maiden: number }> = {
  soujuku: { born: 0.8, maiden: 7 },
  futsu: { born: 0.3, maiden: 8 },
  bansei: { born: -0.6, maiden: 9 },
};

/** 版2からの、今日の卵の1日の戦数の上限（成長の型の引退より大きい。夜の G1 の1戦と、その前後の分のゆとり）。版30からは、20戦目で G1 を勝ったカモだけもう1戦あるので、その日に走れる数は dayRaceCap（duckrace.ts）を使う。 */
export const DAY_RACES_MAX_V2 = 20;
/** 版17の life: 型によらず、1日の最後の1戦だけを KAMO CUP のために残す。 */
const LIFE_V17 = DAY_RACES_MAX_V2 - 1;
/**
 * 版17（D395）: いちばん強いのが、早熟は6戦目・ふつうは10戦目・晩成は14戦目（走り終えると衰えはじめるので、peak は1つ前の戦数）。
 * 「おまかせ」で走らせて、KAMO CUP に着くのが8・12・15戦目ごろ、着く割合がどの型も1割ほどになるように決めた（前は、早熟 5%・ふつう 11%・晩成 19%）。
 */
const GROWTH_V17: Record<GrowthType, GrowthSpec> = {
  soujuku: { born: 2.4, grow: 1, peak: 5, life: LIFE_V17, maiden: 7, decline: 0.8 },
  futsu: { born: 0.6, grow: 0.9, peak: 9, life: LIFE_V17, maiden: 8, decline: 0.5 },
  bansei: { born: -0.4, grow: 1, peak: 13, life: LIFE_V17, maiden: 9, decline: 0.4 },
};

/** その決まりの版の、型の数。 */
export function growthSpec(rules: number, type: GrowthType): GrowthSpec {
  if (rules >= GROWTH_PEAK_RULES) return GROWTH_V17[type];
  return { ...GROWTH[type], maiden: MAIDEN_V2, decline: DECLINE_V2, ...(rules >= GROWTH_FIX_RULES ? FIX_V3[type] : {}) };
}
