/**
 * レースのペース（D327）の、効き方の表と言葉（duckrace.ts から分けた）。
 * 版28（D425）から、短い距離ではハイペースでも前のカモが残る（持ち主の「短距離は多少のハイペースでも前が残っていいかと」）。
 * 前は 60m でも 180m と同じだけ前がばてて、ハイペースの1羽あたりの勝率は、前 10.6%・後ろ 17.6% だった。
 */
import { SPRINT_RULES } from './duckrules.ts';

/** レースのペース（D327）: スロー・平均・ハイ。 */
export type Pace = 'slow' | 'mid' | 'high';

/**
 * ゴールのときに、作戦の位置（前半の終わりの位置 lead）の何倍が残るか（D327）。front は前に行く作戦（lead が＋）、back は後ろで控える作戦（lead が−）。
 * スローは前が残り、後ろは届ききらない。ハイは前がばてて沈み（＋が−に）、後ろが伸びて前に出る（−が＋に）。
 */
const FRONT_END: Record<Pace, number> = { slow: 1.2, mid: 0.7, high: 0 };
const BACK_END: Record<Pace, number> = { slow: 0.8, mid: 0.4, high: -0.2 };
/** スタミナの減りにかける、ペースの倍率（D327）。 */
const BURN: Record<Pace, number> = { slow: 0.85, mid: 1, high: 1.25 };
/**
 * 末脚に使えるスタミナの上限（ペースごと。D327。持ち主の「使い切れないまま終わることもあり得る」）。
 * スローは前も脚が残っていて瞬発力の勝負になり、ためた脚を使いきれない（脚を余す）。ハイは前がばてて、ためた脚をぜんぶ使える。
 */
const SPURT_CAP: Record<Pace, number> = { slow: 0.1, mid: 0.2, high: 0.3 };

/** 前が残る割合（版28）: この長さ（m）までのコースで、ハイペースの効き方を、どれだけ平均ペースに近づけるか（1 で同じ）。短いほうから見る。 */
const HOLDS = [
  { upTo: 60, hold: 1 },
  { upTo: 120, hold: 0.5 },
] as const;

/** ハイペースでも前が残る割合（0〜1）。lengthM はコースの全長（m）。 */
export const sprintHold = (rules: number, lengthM: number): number => (rules < SPRINT_RULES ? 0 : (HOLDS.find(({ upTo }) => lengthM <= upTo)?.hold ?? 0));

/** 表から引く。ハイペースなら、hold の割合だけ平均ペースに近づける。 */
const held = (table: Record<Pace, number>, pace: Pace, hold: number): number => (pace === 'high' ? table.high + (table.mid - table.high) * hold : table[pace]);

/** ゴールで、作戦の位置の何倍が残るか。front は前に行く作戦か。 */
export const paceEnd = (pace: Pace, front: boolean, hold: number): number => held(front ? FRONT_END : BACK_END, pace, hold);
/** スタミナの減りの倍率。 */
export const paceBurn = (pace: Pace, hold: number): number => held(BURN, pace, hold);
/** 末脚に使えるスタミナの上限。 */
export const spurtCap = (pace: Pace, hold: number): number => held(SPURT_CAP, pace, hold);

/** 予想ペースのひとこと（出走前。D327）。 */
const HINT: Record<Pace, string> = {
  slow: '前に行く作戦が残りやすい',
  mid: 'どの作戦も勝負になる',
  high: '前がばてて、後ろが届きやすい',
};
/** 走ったあとのペースのふりかえり（D327）。 */
const REVIEW: Record<Pace, string> = {
  slow: 'ゆっくりの流れ（スローペース）で、前のカモが残りやすかった',
  mid: 'ふつうの流れだった',
  high: '速い流れ（ハイペース）で、前のカモがばてて、後ろが届いた',
};
/** 短い距離のハイペースの言葉（版28）: 前も残れる（60m）・前は少しばてる（120m）。 */
const HELD_WORDS = {
  full: { hint: '短いので、前も残れる', review: '速い流れ（ハイペース）でも、短いので前のカモも残りやすかった' },
  half: { hint: '前は少しばてるけど、短いので残ることもある', review: '速い流れ（ハイペース）で、前のカモは少しばてた。短いので、残ることもある' },
} as const;

/** 短い距離のハイペースなら、その言葉。ほかは null。 */
function heldWords(pace: Pace, hold: number): { hint: string; review: string } | null {
  if (pace !== 'high' || hold <= 0) return null;
  return hold >= 1 ? HELD_WORDS.full : HELD_WORDS.half;
}

/** 予想ペースのひとこと（出走前）。 */
export const paceHint = (pace: Pace, hold: number): string => heldWords(pace, hold)?.hint ?? HINT[pace];
/** 走ったあとのペースのふりかえり。 */
export const paceReview = (pace: Pace, hold: number): string => heldWords(pace, hold)?.review ?? REVIEW[pace];
