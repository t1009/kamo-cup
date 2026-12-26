/**
 * 巣の卵（決まりの版18。D396。持ち主の「血統のシステム要らない」「卵の種類には、〜が得意とかが確定してる」「前の卵での成績に準じて若干有利に」）。
 * 重賞を勝ったカモが引退すると、いちばん速かった区間の卵が巣に残る。次の日からの、1日の1羽目の卵を割るときに使える。
 * - 陸・水・空の卵: その区間が、生まれつきいちばん得意と決まっている
 * - 星: 前のカモが上まで行くほど多く、少し強く生まれる（重賞を勝つ1・G1 を勝つ2・KAMO CUP で優勝3）
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { SECTIONS, type Section } from './duckcourse.ts';

/** 巣の卵の星の数。 */
export type Stars = 1 | 2 | 3;

/** 巣の卵（残したカモの引退の記録から決まる）。 */
export interface NestEgg {
  /** 残したカモの引退の記録の番号（kamo_run の id）。 */
  id: number;
  /** 残したカモの名前と見た目。 */
  name: string;
  look: number;
  section: Section;
  stars: Stars;
}

/** 巣に置ける卵の数（新しいほうから）。 */
export const NEST_MAX = 3;
/** 星の数ごとの、生まれつきの能力の合計に足す分（卵の合計は15。毎日続けても積み上がらない）。 */
const STAR_BONUS: Record<Stars, number> = { 1: 0.3, 2: 0.6, 3: 1 };

/** 陸・水・空の3つの能力。 */
type Sections = Record<Section, number>;

/** その卵の星で、区間ごとに足す分。 */
export const starShift = (egg: NestEgg | undefined): number => (egg ? STAR_BONUS[egg.stars] / SECTIONS.length : 0);

/** いちばん強い区間（同じ強さなら陸・水・空の順）。 */
const strongest = (a: Sections): Section => SECTIONS.toSorted((x, y) => a[y] - a[x])[0]!;
/** いちばん弱い区間（同じ強さなら陸・水・空の順。コツの日の区間と、「きたえる」の札の区間）。 */
export const weakest = (a: Sections): Section => SECTIONS.toSorted((x, y) => a[x] - a[y])[0]!;

/**
 * 区間 s が、ただ1つのいちばん得意になるように並べかえた能力（合計は変えない）。
 * いちばん高い区間と入れかえ、同じ高さの区間が残るときは、そこから1つ分けてもらう。
 */
export function bestAt(a: Sections, s: Section): Sections {
  const best = strongest(a);
  const top = a[best] > a[s] ? best : s;
  const out: Sections = { run: a.run, swim: a.swim, fly: a.fly, [top]: a[s], [s]: a[top] };
  const tied = SECTIONS.find((k) => k !== s && out[k] === out[s]);
  return tied ? { ...out, [s]: out[s] + 1, [tied]: out[tied] - 1 } : out;
}

/** KAMO CUP を勝ったカモの卵の星。 */
const CUP_STARS = 3;

/** 星を決めるのに見る、1戦の記録。 */
interface StarRace {
  stage: string;
  place: number;
  cup?: number;
}

/** レースの記録から、残せる卵の星の数（重賞を勝っていなければ 0）。 */
export function starsOf(races: readonly StarRace[]): 0 | Stars {
  const wins = races.filter((r) => r.place === 1);
  if (wins.some((r) => r.cup !== undefined)) return CUP_STARS;
  if (wins.some((r) => r.stage === 'kessho')) return 2;
  return wins.some((r) => r.stage === 'junkessho' || r.stage === 'g2') ? 1 : 0;
}

/** 引退したカモが巣に残す卵（重賞を勝っていなければ null）。区間は、引退したときにいちばん速かったもの（同じ強さなら陸・水・空の順）。 */
export function nestEggOf(id: number, c: { ability: Sections; races: readonly StarRace[]; name: string; look: number }): NestEgg | null {
  const stars = starsOf(c.races);
  if (stars === 0) return null;
  return { id, name: c.name, look: c.look, section: strongest(c.ability), stars };
}
