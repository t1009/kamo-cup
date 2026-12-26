/**
 * カモの見た目の番号（体・頭・かぶりもの）と、番号から決まる性別（duckrace.ts から分けた。D396）。強さとは関係しない。
 *
 * 番号のけた: 生まれつきの 0〜999（一の位 体の色・十の位 頭の模様・百の位 かぶりもの）＋ 着せ替えたかぶりもの × 1000（D214）
 * ＋ もようの組 × 100000（羽のもよう11 × 頭のもようの組2。版22の卵から。D402）。
 */
import { hashSeed, rng } from './duckrng.ts';
import { rulesFor, YOUNG_RULES } from './duckrules.ts';

/** 体の色・頭の模様・かぶりものの組の数（番号は 0〜999。版21までの卵は、これだけ）。 */
export const LOOK_COUNT = 1000;
/** もようの組の番号をのせるけた（着せ替えたかぶりものの番号より上）。 */
const EXTRA_UNIT = 100_000;
/** 羽のもようの数（「なし」もふくむ。assets/kamo/parts.json の patterns）。 */
export const PATTERN_COUNT = 11;
/** 頭のもようの組の数（はじめの10と、版22で足した10）。 */
const HEAD_SETS = 2;
/** 生まれつきの見た目の数（1000 × 11 × 2 = 22,000）。 */
export const LOOK_KINDS = LOOK_COUNT * PATTERN_COUNT * HEAD_SETS;
const SEX_HASH = { mul: 0x9e3779b1, topBit: 31 } as const;
/** オス・メス（D127）。見た目の番号で決まる（半分ずつ）。見た目と名前だけで、能力には関係しない。 */
export type Sex = 'm' | 'f';
export const SEX_LABEL: Record<Sex, string> = { m: 'オス', f: 'メス' };
/** 見た目の番号から性別を決める（番号をかき混ぜて、オスとメスが半分ずつになるように）。 */
export function sexOf(look: number): Sex {
  // 着せ替えた番号（D214）は、生まれつきの番号で決める（かぶりものを変えても性別は変わらない）
  const born = look % LOOK_COUNT;
  // かけ算のいちばん上のビット（下のビットだと、体の色＝番号の一の位で性別が決まってしまう）
  return Math.imul(born + 1, SEX_HASH.mul) >>> SEX_HASH.topBit === 0 ? 'm' : 'f';
}

/** 見た目の番号の1けた（一の位・十の位・百の位がそれぞれ 0〜9）。 */
const LOOK_DIGIT = 10;

/** 画面に出す見た目の番号の、いちばん短いけた数。 */
const LOOK_NO_LEN = 3;

/**
 * 見た目の番号を部品に分ける（一の位が体の色・十の位が頭の模様・百の位がかぶりもの）。
 * 着せ替えた番号（dressedLook）は、千の位から1を引いたものが、かぶりもの（D214）。
 */
export function lookParts(look: number): { body: number; head: number; hat: number; pattern: number } {
  const extra = Math.floor(look / EXTRA_UNIT);
  const dressed = Math.floor((look % EXTRA_UNIT) / LOOK_COUNT);
  const hat = dressed > 0 ? dressed - 1 : Math.floor(look / 100) % LOOK_DIGIT;
  const head = (Math.floor(look / LOOK_DIGIT) % LOOK_DIGIT) + Math.floor(extra / PATTERN_COUNT) * LOOK_DIGIT;
  return { body: look % LOOK_DIGIT, head, hat, pattern: extra % PATTERN_COUNT };
}

/** 0〜999 の見た目に、種 seed で決まるもようの組（羽のもよう・頭のもようの組）を足した番号（版22の卵から。D402）。 */
export const withExtra = (look: number, seed: number): number => look + (seed % (PATTERN_COUNT * HEAD_SETS)) * EXTRA_UNIT;

/** 画面に出す見た目の番号（3けたから。もようの組は千の位から上に。000〜21999）。 */
export const lookNo = (look: number): string => String(Math.floor(look / EXTRA_UNIT) * LOOK_COUNT + (look % LOOK_COUNT)).padStart(LOOK_NO_LEN, '0');

/** 生まれつきの見た目の番号か（着せ替えた番号や、ありえない番号ではないか）。 */
export const isBornLook = (n: number): boolean => n >= 0 && n < PATTERN_COUNT * HEAD_SETS * EXTRA_UNIT && n % EXTRA_UNIT < LOOK_COUNT;

/**
 * 着せ替えた見た目の番号（D214。お店のかぶりもの）。hat が null なら生まれつきのまま。
 * 百の位をそのまま置きかえると、番号から決める性別（sexOf）が変わってしまうので、
 * 生まれつきの番号に「(かぶりもの + 1) × 1000」を足す。絵を描くときだけ使い、図鑑・肩書き・記録は生まれつきの番号のまま。
 */
export function dressedLook(look: number, hat: number | null): number {
  if (hat === null) return look;
  return bornLook(look) + (hat + 1) * LOOK_COUNT;
}

/**
 * 着せ替えた見た目の番号から、生まれつきの見た目の番号にもどす（D217）。生まれつきの番号はそのまま。
 * レースの出走表には持ち主のかぶりものをかぶった番号が入るので、図鑑（一緒に走った見た目）に数えるときはこれでもどす。
 */
export function bornLook(look: number): number {
  return look - (look % EXTRA_UNIT) + (look % LOOK_COUNT);
}

/** 日付（YYYY-MM-DD）の文字数。 */
const DATE_LEN = 10;

/** 見た目の番号（その人とその日で1つに決まる。引き直しはできない）。date のうしろには、何羽目かの番号がつくことがある（「2026-12-27#1」）。 */
export function lookFor(playerKey: string, date: string): number {
  const look = hashSeed(`look:${playerKey}:${date}`) % LOOK_COUNT;
  return patternedLook(rulesFor(date.slice(0, DATE_LEN)), look, `${playerKey}:${date}`);
}

/**
 * 0〜999 の見た目 look に、版22からは羽と頭のもようを足した番号（もようは key で決める。レースの乱数は引かない。D402）。
 * hashSeed の下のほうのビットは、文字が同じなら体の色のほうの種とそろってしまう（組の半分が出ない）ので、乱数を1回通す。
 */
export function patternedLook(rules: number, look: number, key: string): number {
  if (rules < YOUNG_RULES) return look;
  return withExtra(look, Math.floor(rng(hashSeed(`pattern:${key}`))() * PATTERN_COUNT * HEAD_SETS));
}
