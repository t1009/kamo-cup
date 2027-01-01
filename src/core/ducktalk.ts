/**
 * 実況の言いまわし（KAMO CUP。D197）。同じ場面でも、レースごとにちがう言いまわしでしゃべる（持ち主の「実況のボキャブラリーが少ない」）。
 * 言いまわしは、レースの種と場面の鍵から決める。レースのでたらめの数（rng）は使わないので、着順やタイムは変わらない。
 * 英語の画面の訳は src/web/duck/trx.ts と strings-en.ts（tests/i18n.test.ts が、出うる文を一通り確かめる）。
 */
import type { Pace } from './duckpace.ts';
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

/** ペース（D327。画面では、先頭のカモの名前を入れた TALK_FLOW に言いかえる）。 */
export const PACE_TALK: Record<Pace, string> = {
  slow: 'ゆったりしたペース。前のカモは楽な展開',
  mid: 'ペースは平均的。勝負は直線へ',
  high: 'ペースが速い！ 前のカモは最後まで持つか',
};
/** ペースの言いかえ（先頭のカモの名前。D459。「4回目にはもう読まない」）。 */
export const TALK_FLOW: Record<Pace, readonly ((lead: string) => string)[]> = {
  slow: [
    (x) => `先頭は${x}。ペースはゆっくりで、まだ元気`,
    (x) => `${x}が引っぱって、ゆったりした流れ`,
    (x) => `${x}が先頭で、のんびり進む。うしろは、とどくか`,
  ],
  mid: [(x) => `先頭は${x}。速くもおそくもない流れ`, (x) => `${x}が先頭。みんな、まだ力をためている`],
  high: [(x) => `${x}がとばす！ 最後までもつか`, (x) => `先頭は${x}。ペースが速い！ うしろにもチャンス`],
};
/** ためた力で伸びる（直線。自分のカモだけ。D327）。 */
export const TALK_SPURT: readonly ((name: string) => string)[] = [(x) => `${x}、ためた力で、ぐんと伸びる！`];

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

/** 好位から前へ（自分のカモが、作戦どおりに好位から動くとき）。 */
export const TALK_KOUI: readonly ((name: string) => string)[] = [(x) => `${x}、好位から抜け出しにかかる！`];

// ここから下は、直線で、そのときの順位を見て言う行（D459。duckcast.ts）

/** まとめてかわした（名前・抜いた数・いまの着順）。 */
export const TALK_SURGE: readonly ((name: string, n: number, place: number) => string)[] = [
  (x, n, p) => (p === 1 ? `${x}、${n}羽まとめてかわして先頭！` : `${x}、${n}羽まとめてかわして${p}番手！`),
  (x, n, p) => (p === 1 ? `${x}、${n}羽ごぼう抜きで先頭！` : `${x}、${n}羽ごぼう抜き！ いま${p}番手！`),
];
/** うしろから一気に先頭へ。 */
export const TALK_LEAP: readonly ((name: string) => string)[] = [(x) => `${x}、うしろから一気に先頭へ！`, (x) => `${x}が来た！ 一気に先頭！`];
/** ほかのカモが、うしろから上がってきた。 */
export const TALK_RISE: readonly ((name: string) => string)[] = [(x) => `${x}、うしろからぐんぐん来た！`, (x) => `うしろから${x}！ すごい勢い！`];
/** 自分のカモが下がった（自分のカモ・かわしたカモ）。着順の数は言わない（出るまでのあいだに順位が変わると、順位の帯と食いちがう）。 */
export const TALK_DROP: readonly ((name: string, rival: string) => string)[] = [
  (x, a) => `${x}、${a}にかわされた……`,
  (x, a) => `${a}が来た！ ${x}は下がっていく……`,
];
/** 先頭にいた自分のカモが、かわされた（自分のカモ・かわしたカモ）。 */
export const TALK_PASSED: readonly ((name: string, lead: string) => string)[] = [
  (x, a) => `${x}、${a}にかわされた！ 食い下がれ！`,
  (x, a) => `${x}、${a}にかわされた！ まだ終わらない！`,
];
/** 2番手が差をつめて、並んだ（先頭・2番手）。 */
export const TALK_DUEL: readonly ((lead: string, second: string) => string)[] = [(a, b) => `${b}が、${a}に並んだ！`];
/** 先頭の2羽が、並んだまま競り合う。 */
export const TALK_SIDE: readonly ((lead: string, second: string) => string)[] = [(a, b) => `${a}と${b}、びっしり競り合う！`];
/** 2番手が差をつめている（2番手・先頭）。 */
export const TALK_CLOSE_IN: readonly ((second: string, lead: string) => string)[] = [
  (b, a) => `${b}、先頭の${a}に迫る！`,
  (b, a) => `先頭は${a}！ ${b}が差をつめる！`,
];
/** 自分のカモが先頭のまま。 */
export const TALK_HOLD: readonly ((name: string) => string)[] = [(x) => `${x}、先頭のまま直線！`, (x) => `${x}、まだ先頭！ ゆずらない！`];
/** 自分のカモが前を追う（順位の数は言わない。字が残るうちに順位が変わり、「いま3番手！」のまま5番手になっていた）。 */
export const TALK_PUSH: readonly ((name: string) => string)[] = [(x) => `${x}、前を追う！`, (x) => `${x}、ここから伸びるか！`];
/** 先頭が離れている。 */
export const TALK_FRONT: readonly ((name: string) => string)[] = [(x) => `先頭は${x}！ このまま行くか！`, (x) => `先頭は${x}！ 前に出て、とばす！`];
/** 自分のカモの着順を「！」で言う、いちばん下の着順。 */
const PROUD_PLACE = 3;
/** 自分のカモが1着でなく、ゴールの線を越えた（名前・着順）。 */
export const TALK_OWN_GOAL = (name: string, place: number): string => `${name}、${String(place)}着でゴール${place <= PROUD_PLACE ? '！' : ''}`;
/** 自分のカモが勝った（goal は、1着のゴールの行）。 */
export const TALK_MY_WIN = (goal: string): string => `やった！ ${goal}`;
/** 写真判定を待つあいだ（争っている2羽の番号）。番号の順に言い、どちらが勝ったかは、まだ言わない。 */
export const TALK_PHOTO = (lanes: readonly number[]): string =>
  `${lanes
    .toSorted((a, b) => a - b)
    .map((lane) => `${String(lane)}番か`)
    .join('、')}……！`;
