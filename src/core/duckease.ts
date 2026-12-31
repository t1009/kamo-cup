/**
 * はじめの数戦を勝ちやすく（版10。D344。持ち主の「勝てなさすぎるとか？」）。
 * 「おまかせ」で走ると、1戦目に勝つのは13%・3戦目までに勝つのは39%で、1回も勝てなかった人がそのままやめていた。
 * その日の1羽目の卵（みんなと同じ出走表）の、未勝利戦の最初の数戦だけ、CPU の調子を下げる。
 * 2羽目からの卵・格上挑戦・ほかの人のカモ（自動マッチング）・4戦目からは前のまま。
 */
import { rulesFor } from './duckrules.ts';

/** CPU の調子を下げる決まりの版。 */
const EASE_RULES = 10;
/** CPU の調子を下げる戦数（未勝利戦の1戦目から）。 */
export const EASE_RACES = 3;
/**
 * はじめの数戦で、CPU の調子から引く分（速さの割合。0.01 で 1%）。レースはみんなの平均からの速さの差を3割に縮める（D287）ので、走りで見える差は約5%。
 * 2週間分の卵を「おまかせ」で走らせて決めた: 1戦目に勝つ 35%・3戦目までに勝つ 71%（11/26〜29 の卵は 13%・39%）（0.12 では 28%・62%、0.2 では 40%・77%）。
 */
const EASE_COND = 0.17;

/** 相手が弱いかを決めるもの。 */
interface Beginner {
  date: string;
  eggNo: number;
  stage: string;
  races: readonly unknown[];
}
/** 次の未勝利戦の相手（CPU）が、弱いか。 */
export const isEased = (c: Beginner): boolean => rulesFor(c.date) >= EASE_RULES && c.eggNo === 0 && c.stage === 'maiden' && c.races.length < EASE_RACES;

/** はじめの数戦で、CPU の調子から引く分（当たらないレースは 0）。 */
export const beginnerEase = (c: Beginner, grade: string): number => (isEased(c) && grade === 'maiden' ? EASE_COND : 0);
