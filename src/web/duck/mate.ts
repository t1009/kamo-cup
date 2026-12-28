/**
 * いっしょに練習する先輩のカモ（併せ鴨。D388）の、見た目の番号と名前。
 */
import { LOOK_COUNT } from '../../core/ducklooks.ts';
import { duckNamesFor } from '../../core/ducknames.ts';
import type { Practice } from '../../core/duckpractice.ts';

/** 併せ鴨の先輩のカモの、見た目の番号と名前。 */
export interface Mate {
  look: number;
  name: string;
}

/** 併せ鴨の先輩のカモ（併せ鴨でなければ null）。date は卵の日（名前の表を決める）。 */
export function mateOf(p: Practice | null, date: string): Mate | null {
  if (p?.kind !== 'awase') return null;
  const names = duckNamesFor(date);
  return { look: Math.floor(p.pick * LOOK_COUNT), name: names[Math.floor(p.pick * names.length)] ?? '' };
}
