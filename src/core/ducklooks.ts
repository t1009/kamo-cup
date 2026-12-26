/**
 * カモの見た目の番号（体・頭・かぶりもの）と、番号から決まる性別（duckrace.ts から分けた。D396）。強さとは関係しない。
 */

/** 見た目の種類の数（番号は 0〜999）。 */
export const LOOK_COUNT = 1000;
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

/**
 * 見た目の番号を部品に分ける（一の位が体の色・十の位が頭の模様・百の位がかぶりもの）。
 * 着せ替えた番号（1000 以上。dressedLook）は、千の位から1を引いたものが、かぶりもの（D214）。
 */
export function lookParts(look: number): { body: number; head: number; hat: number } {
  const dressed = Math.floor(look / LOOK_COUNT);
  const hat = dressed > 0 ? dressed - 1 : Math.floor(look / 100) % LOOK_DIGIT;
  return { body: look % LOOK_DIGIT, head: Math.floor(look / LOOK_DIGIT) % LOOK_DIGIT, hat };
}

/**
 * 着せ替えた見た目の番号（D214。お店のかぶりもの）。hat が null なら生まれつきのまま。
 * 百の位をそのまま置きかえると、番号から決める性別（sexOf）が変わってしまうので、
 * 生まれつきの番号（0〜999）に「(かぶりもの + 1) × 1000」を足す。絵を描くときだけ使い、図鑑・肩書き・記録は生まれつきの番号のまま。
 */
export function dressedLook(look: number, hat: number | null): number {
  if (hat === null) return look;
  return bornLook(look) + (hat + 1) * LOOK_COUNT;
}

/**
 * 着せ替えた見た目の番号から、生まれつきの見た目の番号（0〜999）にもどす（D217）。生まれつきの番号はそのまま。
 * レースの出走表には持ち主のかぶりものをかぶった番号が入るので、図鑑（一緒に走った見た目）に数えるときはこれでもどす。
 */
export function bornLook(look: number): number {
  return look % LOOK_COUNT;
}
