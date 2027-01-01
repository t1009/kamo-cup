/**
 * ペースの言いかえと、そのカモの話（D459 の5周目。src/core/ducktalk.ts の TALK_FLOW・src/core/duckstory.ts）の、英語の型。trx.ts の PATTERNS に入る。
 */
import { ordinal, who } from './trx-words.ts';

/** ハプニングがあっても、の英語（文の頭に置く）。 */
const DESPITE: Record<string, string> = {
  ころんでも: 'Even after a tumble',
  すべっても: 'Even after a slip',
  パンくずに寄り道しても: 'Even after a bread-crumb detour',
  迷子になっても: 'Even after getting lost',
};
/** 上の言葉のどれか（文の型に入れる）。 */
const DESPITE_ANY = Object.keys(DESPITE).join('|');

/** 作戦と、走っているところの英語。 */
const PLAN: Record<string, string> = { 前へ行く: 'front', まんなかの: 'middle', 後ろからの: 'back' };
const RAN: Record<string, string> = { 前へ行って: 'up front', まんなかを走って: 'in the middle', 後ろを走って: 'at the back' };

/** 文の型と、英語の組み立て方。 */
export const STORY_PATTERNS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^先頭は(\d+)番 (.+?)。ペースはゆっくりで、まだ元気$/, (m) => `${who(m[1]!, m[2]!)} leads at a slow pace, still fresh`],
  [/^(\d+)番 (.+?)が引っぱって、ゆったりした流れ$/, (m) => `${who(m[1]!, m[2]!)} sets an easy pace`],
  [/^(\d+)番 (.+?)が先頭で、のんびり進む。うしろは、とどくか$/, (m) => `${who(m[1]!, m[2]!)} leads in no hurry. Can the rest catch up?`],
  [/^先頭は(\d+)番 (.+?)。速くもおそくもない流れ$/, (m) => `${who(m[1]!, m[2]!)} leads at a steady pace`],
  [/^(\d+)番 (.+?)が先頭。みんな、まだ力をためている$/, (m) => `${who(m[1]!, m[2]!)} leads. Everyone is saving energy`],
  [/^(\d+)番 (.+?)がとばす！ 最後までもつか$/, (m) => `${who(m[1]!, m[2]!)} goes all out! Can it last?`],
  [/^先頭は(\d+)番 (.+?)。ペースが速い！ うしろにもチャンス$/, (m) => `${who(m[1]!, m[2]!)} leads a fast pace! A chance for those behind`],
  [/^(\d+)番 (.+?)、最後のレース。(\d+)戦目の (.+?)、スタート！$/, (m) => `${who(m[1]!, m[2]!)}'s last race: the ${m[4]!}, race ${m[3]!}. And they're off!`],
  [/^(\d+)番 (.+?)、はじめての G1。いざ、スタート！$/, (m) => `${who(m[1]!, m[2]!)}'s first G1. And they're off!`],
  [/^(\d+)番 (.+?)、(\d+)戦目。はじめての1勝をめざして、スタート！$/, (m) => `Race ${m[3]!} for ${who(m[1]!, m[2]!)}, chasing a first win. And they're off!`],
  [
    /^(\d+)番 (.+?)、(KAMO [A-Z]+) は(\d+)着。最後まで走りきった！$/,
    (m) => `${who(m[1]!, m[2]!)} finishes the ${m[3]!} in ${ordinal(Number(m[4]))}. A full race to the end!`,
  ],
  [/^(\d+)番 (.+?)、1着と同じタイムの(\d+)着！$/, (m) => `${who(m[1]!, m[2]!)} is ${ordinal(Number(m[3]))}, in the same time as the winner!`],
  [/^(\d+)番 (.+?)、(\d+)着！ はじめての1勝まで、あと少し！$/, (m) => `${who(m[1]!, m[2]!)} is ${ordinal(Number(m[3]))}! So close to a first win!`],
  [/^(\d+)番 (.+?)、(\d+)着。はじめての1勝に、とどかなかった$/, (m) => `${who(m[1]!, m[2]!)} is ${ordinal(Number(m[3]))}. The first win stays out of reach`],
  [new RegExp(String.raw`^(\d+)番 (.+?)、(${DESPITE_ANY})、くちばしの差で1着！$`), (m) => `${DESPITE[m[3]!]!}, ${who(m[1]!, m[2]!)} wins by a beak!`],
  [
    /^(前へ行く|まんなかの|後ろからの)作戦を忘れて、(前へ行って|まんなかを走って|後ろを走って)いる$/,
    (m) => `forgot the plan (${PLAN[m[1]!]!}) and is ${RAN[m[2]!]!}`,
  ],
  [
    new RegExp(String.raw`^(\d+)番 (.+?)、(${DESPITE_ANY})(\d+)着！$`),
    (m) => {
      const how = m[4] === '1' ? 'wins' : 'is ' + ordinal(Number(m[4]));
      return `${DESPITE[m[3]!]!}, ${who(m[1]!, m[2]!)} ${how}!`;
    },
  ],
];
