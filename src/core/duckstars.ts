/**
 * 名物の CPU のカモ（D144。持ち主の「強い CPU のカモを入れて、それを親にすればいい」「特徴が無いほうがいい」）。
 * - 人が少ない夜の G1（メインレース）で、名無しの CPU の代わりに出る。強さは G1 並み。ただし区間の得意は平ら、気質もなし（読みで突ける弱点がない、正統派）。
 * - 種カモとして、初日から父に選べる。ただし何も受け継がない（得意の寄りも天気もなし。子の読みやすさは親なしと同じ）。血統の物語（〇〇の仔・何代目）だけ。
 * 名前・見た目・紹介は、ここ1か所で直す（見た目の番号はオスのもの。tests/duckrace.test.ts で確かめる）。実在の馬の名前には似せない。
 */
import { OPPONENT_LEVEL, SECTIONS, hashSeed, makeAbility, rng, type Ability, type Entrant } from './duckrace.ts';

export interface Star {
  /** 種カモとしての番号（引退の記録の番号と重ならないように、負の数）。 */
  id: number;
  name: string;
  /** 見た目の番号（オス）。 */
  look: number;
  /** ひとことの紹介（出走表の短評と、親を選ぶ欄に出す）。 */
  note: string;
}

export const STARS: readonly Star[] = [
  { id: -1, name: 'クロガネ', look: 100, note: 'どの区間も同じように速い' },
  { id: -2, name: 'シロタエ', look: 231, note: '崩れない正統派' },
  { id: -3, name: 'ハヤテマル', look: 341, note: 'いつも全力' },
  { id: -4, name: 'ミナモオウ', look: 451, note: 'G1 の常連' },
  { id: -5, name: 'ソラノスケ', look: 561, note: 'だれにでも同じ走り' },
  { id: -6, name: 'ドンブラコ', look: 671, note: '夜のレースの古株' },
];

/** 名物のカモか（名前で見る。持ち主のない枠だけ）。 */
export function starByName(name: string): Star | undefined {
  return STARS.find((s) => s.name === name);
}

/** 名物のカモの能力（G1 並み。区間は平ら、気質はなし。毎回同じ）。 */
export function starAbility(star: Star): Ability {
  const base = makeAbility(rng(hashSeed(`star:${star.id}`)), OPPONENT_LEVEL.kessho);
  const avg = Math.round((base.run + base.swim + base.fly) / SECTIONS.length);
  return { ...base, run: avg, swim: avg, fly: avg, weight: 0, temper: 0, wits: 0, grit: 0 };
}

/** 出走表に入れる名物のカモ（作戦は自在）。 */
export function starEntrant(star: Star): Entrant {
  return { name: star.name, lane: 0, ability: starAbility(star), cond: 0, look: star.look, tactic: 'jizai' };
}
