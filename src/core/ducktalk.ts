/**
 * 実況の言いまわし（KAMO CUP。D197）。同じ場面でも、レースごとにちがう言いまわしでしゃべる（持ち主の「実況のボキャブラリーが少ない」）。
 * 言いまわしは、レースの種と場面の鍵から決める。レースのでたらめの数（rng）は使わないので、着順やタイムは変わらない。
 * 英語の画面の訳は src/web/duck/trx.ts と strings-en.ts（tests/i18n.test.ts が、出うる文を一通り確かめる）。
 */
import type { Section } from './duckrace.ts';

/** 文字列のハッシュ（FNV-1a 32ビット）の初めの値。 */
const FNV_OFFSET = 0x811c9dc5;
/** 文字列のハッシュ（FNV-1a 32ビット）にかける素数。 */
const FNV_PRIME = 16_777_619;

/** 言いまわしを1つ選ぶ（同じ種と鍵なら、いつも同じ）。 */
export function pickTalk<T>(pool: readonly T[], seed: number, ...keys: (string | number)[]): T {
  const s = `${seed}|${keys.join('|')}`;
  let h = FNV_OFFSET;
  for (let k = 0; k < s.length; k++) {
    h ^= s.charCodeAt(k);
    h = Math.imul(h, FNV_PRIME);
  }
  return pool[(h >>> 0) % pool.length]!;
}

/** スタート（コース名・天気・頭数）。 */
export const TALK_START: readonly ((course: string, weather: string, n: number) => string)[] = [
  (c, w, n) => `${c}、天気は${w}。${n}羽そろって、よーい……スタート！`,
  (c, w, n) => `${c}は${w}。${n}羽がいっせいにスタート！`,
  (c, w, n) => `${w}の${c}。${n}羽のゲートが開いた！`,
];

/** 覚醒した（版26。D418。名前のあとに続ける）。 */
export const TALK_AWAKE = '目が光った……！ これは、覚醒だ！';

/** 先頭が替わった（名前は「1番 ガー子」）。 */
export const TALK_LEAD: readonly ((name: string) => string)[] = [
  (x) => `${x}が先頭に立った！`,
  (x) => `${x}が先頭をうばった！`,
  (x) => `先頭は${x}に替わった！`,
  (x) => `${x}、するすると先頭へ！`,
  (x) => `${x}、ぐいっと前に出て先頭！`,
];

/** 先頭が次の区間に入った（「先頭が」に続ける）。 */
export const TALK_ENTER: Record<Section, readonly string[]> = {
  run: ['陸に上がった！ ここから走りの区間！', '岸にぺたぺた上がった！ 走りの区間へ！', '陸へかけ上がった！ 足の見せどころ！'],
  swim: ['池に飛びこんだ！ ここから水の区間！', 'ざぶんと水に入った！ 水の区間へ！', '水にすべりこんだ！ 水かきの見せどころ！'],
  fly: ['飛び立った！ ここから空の区間！', 'つばさを広げて舞い上がった！ 空の区間へ！', '風に乗って空へ！ つばさの見せどころ！'],
};

/** 区間の中で順位を大きく上げた（名前・区間・抜いた数。得意かもしれない、という読みの手がかり）。 */
export const TALK_GAIN: readonly ((name: string, sec: string, n: number) => string)[] = [
  (x, s, n) => `${x}、${s}で${n}羽抜いた！ ${s}が得意なのかも`,
  (x, s, n) => `${x}、${s}でごぼう抜き！ ${n}羽かわした。${s}が得意？`,
  (x, s, n) => `${x}、${s}に入って見ちがえる動き！ ${n}羽抜いた`,
];

/** 区間の中で順位を大きく下げた（名前・区間）。 */
export const TALK_FADE: readonly ((name: string, sec: string) => string)[] = [
  (x, s) => `${x}、${s}でずるずる後退……`,
  (x, s) => `${x}、${s}で伸びない……苦手なのかな`,
  (x, s) => `${x}、${s}でつらそう。どんどん下がる……`,
];

/** 差しのカモの追い上げ。 */
export const TALK_SASHI: readonly ((name: string) => string)[] = [
  (x) => `${x}、外から一気に差してきた！`,
  (x) => `${x}、大外からすごい勢い！`,
  (x) => `${x}、外をまわって、ぐんぐん迫る！`,
];

/** 得意な区間での追い上げ（名前・区間）。 */
export const TALK_CHASE_GOOD: readonly ((name: string, sec: string) => string)[] = [
  (x, s) => `${x}、得意の${s}で、うしろから追い上げてきた！`,
  (x, s) => `${x}、${s}で本領発揮！ うしろから追い上げる！`,
];

/** 追い上げ。 */
export const TALK_CHASE: readonly ((name: string) => string)[] = [
  (x) => `${x}、うしろから追い上げてきた！`,
  (x) => `${x}、うしろから猛然と来た！`,
  (x) => `${x}、まだあきらめない！ うしろから迫る！`,
];

/** 先行が多くて、前がばてる。 */
export const TALK_PACE: readonly string[] = [
  '先行勢、苦しくなってきた！ 最後の直線！',
  '前のカモたち、息が上がってきた！ 最後の直線！',
  '先行勢がばててきた！ 最後の直線、うしろの組にチャンス！',
];

/** 前がふさがって外へ。 */
export const TALK_BOXED: readonly ((name: string) => string)[] = [
  (x) => `${x}、前がふさがって、外へ持ち出した！`,
  (x) => `${x}、前が詰まった！ 外へ切りかえる！`,
];

/** 内のラチ沿いへ。 */
export const TALK_RAIL: readonly ((name: string) => string)[] = [(x) => `${x}、ラチ沿いの内につけた`, (x) => `${x}、内のラチぎわをするする進む`];

/** 障害物で転んだ（D198。石・流木）。 */
export const TALK_TRIP: Record<'ishi' | 'ryuboku', readonly ((name: string) => string)[]> = {
  ishi: [(x) => `${x}、石につまずいて、ころん！`, (x) => `${x}、石につまずいた！ ごろんと一回転……`],
  ryuboku: [(x) => `${x}、流木にぶつかって、くるりん！`, (x) => `${x}、流木にぶつかった！ 目がまわってる……`],
};

/** 障害物を飛びこえた（自分のカモだけ言う）。 */
export const TALK_HOP: Record<'ishi' | 'ryuboku', (name: string) => string> = {
  ishi: (x) => `${x}、石をぴょんと飛びこえた！`,
  ryuboku: (x) => `${x}、流木をひょいっと乗りこえた！`,
};

/** 1着のゴール（2着との差で言いまわしを変える）。 */
export const TALK_GOAL: Record<'close' | 'normal' | 'big', readonly ((name: string) => string)[]> = {
  close: [(x) => `${x}、くちばしの差で1着！`, (x) => `${x}、ゴール前の競り合いを制して1着！`],
  normal: [(x) => `${x}、1着でゴール！`, (x) => `${x}、そのまま1着でゴール！`, (x) => `${x}、先頭でゴールイン！`],
  big: [(x) => `${x}、ぶっちぎりの1着！`, (x) => `${x}、独走で1着ゴール！`],
};
