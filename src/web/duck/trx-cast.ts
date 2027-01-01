/**
 * 直線の実況と、自分のカモのゴール（D459。src/core/duckcast.ts）の、英語の型。trx.ts の PATTERNS に入る。
 */
import { ordinal, who } from './trx-words.ts';

/** 文の型と、英語の組み立て方。 */
export const CAST_PATTERNS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^(\d+)番 (.+?)、(\d+)羽まとめてかわして先頭！$/, (m) => `${who(m[1]!, m[2]!)} sweeps past ${m[3]!} ducks into the lead!`],
  [/^(\d+)番 (.+?)、(\d+)羽ごぼう抜きで先頭！$/, (m) => `${who(m[1]!, m[2]!)} storms past ${m[3]!} to take the lead!`],
  [/^(\d+)番 (.+?)、(\d+)羽まとめてかわして(\d+)番手！$/, (m) => `${who(m[1]!, m[2]!)} sweeps past ${m[3]!} ducks into ${ordinal(Number(m[4]))}!`],
  [/^(\d+)番 (.+?)、(\d+)羽ごぼう抜き！ いま(\d+)番手！$/, (m) => `${who(m[1]!, m[2]!)} storms past ${m[3]!}! Now ${ordinal(Number(m[4]))}!`],
  [/^(\d+)番 (.+?)、うしろから一気に先頭へ！$/, (m) => `${who(m[1]!, m[2]!)} charges from behind to the front!`],
  [/^(\d+)番 (.+?)が来た！ 一気に先頭！$/, (m) => `Here comes ${who(m[1]!, m[2]!)}! Straight to the front!`],
  [/^(\d+)番 (.+?)、うしろからぐんぐん来た！$/, (m) => `${who(m[1]!, m[2]!)} is flying up from behind!`],
  [/^うしろから(\d+)番 (.+?)！ すごい勢い！$/, (m) => `${who(m[1]!, m[2]!)} from behind! What speed!`],
  [/^(\d+)番 (.+?)、(\d+)番 (.+?)にかわされた……$/, (m) => `${who(m[3]!, m[4]!)} passes ${who(m[1]!, m[2]!)}…`],
  [/^(\d+)番 (.+?)が来た！ (\d+)番 (.+?)は下がっていく……$/, (m) => `Here comes ${who(m[1]!, m[2]!)}! ${who(m[3]!, m[4]!)} is dropping back…`],
  [/^(\d+)番 (.+?)、(\d+)番 (.+?)にかわされた！ 食い下がれ！$/, (m) => `${who(m[3]!, m[4]!)} passes ${who(m[1]!, m[2]!)}! Hang on!`],
  [/^(\d+)番 (.+?)、(\d+)番 (.+?)にかわされた！ まだ終わらない！$/, (m) => `${who(m[3]!, m[4]!)} passes ${who(m[1]!, m[2]!)}! It isn't over!`],
  [/^(\d+)番か、(\d+)番か……！$/, (m) => `#${m[1]!} or #${m[2]!}…?`],
  [/^(\d+)番 (.+?)が、(\d+)番 (.+?)に並んだ！$/, (m) => `${who(m[1]!, m[2]!)} draws level with ${who(m[3]!, m[4]!)}!`],
  [/^(\d+)番 (.+?)と(\d+)番 (.+?)、びっしり競り合う！$/, (m) => `${who(m[1]!, m[2]!)} and ${who(m[3]!, m[4]!)}, side by side!`],
  [/^(\d+)番 (.+?)、先頭の(\d+)番 (.+?)に迫る！$/, (m) => `${who(m[1]!, m[2]!)} is closing in on the leader, ${who(m[3]!, m[4]!)}!`],
  [/^先頭は(\d+)番 (.+?)！ (\d+)番 (.+?)が差をつめる！$/, (m) => `${who(m[1]!, m[2]!)} leads! ${who(m[3]!, m[4]!)} is cutting the gap!`],
  [/^(\d+)番 (.+?)、先頭のまま直線！$/, (m) => `${who(m[1]!, m[2]!)} still leads down the stretch!`],
  [/^(\d+)番 (.+?)、まだ先頭！ ゆずらない！$/, (m) => `${who(m[1]!, m[2]!)} is still in front and won't give way!`],
  [/^(\d+)番 (.+?)、前を追う！$/, (m) => `${who(m[1]!, m[2]!)} gives chase!`],
  [/^(\d+)番 (.+?)、ここから伸びるか！$/, (m) => `Can ${who(m[1]!, m[2]!)} find another gear?`],
  [/^先頭は(\d+)番 (.+?)！ このまま行くか！$/, (m) => `${who(m[1]!, m[2]!)} leads! Can it hold on?`],
  [/^先頭は(\d+)番 (.+?)！ 前に出て、とばす！$/, (m) => `${who(m[1]!, m[2]!)} leads and keeps pushing!`],
  [/^(\d+)番 (.+?)、(\d+)着でゴール(！?)$/, (m) => `${who(m[1]!, m[2]!)} finishes ${ordinal(Number(m[3]))}${m[4] ? '!' : '.'}`],
];
