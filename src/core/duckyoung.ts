/**
 * 若いカモの決まり（決まりの版22。D402。持ち主の「8戦目までは毎回格上挑戦」「Lを勝てばG1が出る」「G1を勝てば KAMO DERBY になる」）。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { rulesFor, YOUNG_RULES } from './duckrules.ts';

/** 若いカモとして走れる戦数。ここまでは重賞のクラスの格上の札が G1 になり、G1 を勝った次の1戦に KAMO DERBY を選べる。 */
export const YOUNG_RACES = 8;
/** KAMO DERBY の、記録の cup に残す番号（0 は KAMO CUP の本戦、1〜は版1の夜の組）。 */
export const DERBY_CUP = 100;
/** KAMO DERBY の、レース名の番号（raceTitle で名前になる）。 */
export const DERBY_TITLE = -3;
/** KAMO DERBY の名前（日本語も英語も同じ）。 */
export const DERBY_NAME = 'KAMO DERBY';

/** 重賞のクラスの、格上の札の格。 */
export const gradedUp = (rules: number, raced: number): 'g2' | 'kessho' => (rules >= YOUNG_RULES && raced < YOUNG_RACES ? 'kessho' : 'g2');

/** G1 を勝ったカモの最後の1戦が、KAMO DERBY か（raced はそこまでに走った数。若いうちに出なければ KAMO CUP になる）。 */
export const isDerby = (rules: number, raced: number): boolean => rules >= YOUNG_RULES && raced <= YOUNG_RACES;

/**
 * デビュー戦か（D405。持ち主の「初戦は他のカモもデビュー戦にしたほうがいい」）: 未勝利戦の1戦目は、相手のカモもみんな初出走。raced はそこまでに走った数。
 * 変わるのは出走表の戦績と、相手に選ぶ人のカモだけ（CPU の強さと走りの計算は変えないので、版は分けない）。
 */
export const isDebutRace = (date: string, stage: string, raced: number): boolean => rulesFor(date) >= YOUNG_RULES && stage === 'maiden' && raced === 0;
