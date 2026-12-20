/**
 * カモの名前の「ほかの案」（D384。持ち主の「ランダム名前が規則正しくなっているので、ちゃんとパターンを用意してランダムで」）。
 * 前は名前の表を決まった数ずつとばしてたどっていた（D220）ので、種類が決まった順で回り、同じ種類の中も表の順に進んでいた。
 * いまは、作り方（パターン）を出やすさの重みでランダムに選び、その中の部品もランダムに選ぶ。
 * 案は画面に出すだけで、レースの再現にかかわらない（決めた名前は記録に残る）ので、乱数は呼ぶ側が渡す（画面は Math.random、テストは種つきの rng）。
 */
import { LEGENDS, NAME_PARTS } from './ducknames.ts';

/** 名前の作り方。word: 1語の名前（種類を選んでから1つ）／combo: 頭＋しっぽ（ポチャ丸）／short-tail: 短い言葉＋しっぽ（ムギ助）／double: 重ねことば（モフモフ）。 */
export type NamePattern = 'word' | 'combo' | 'short-tail' | 'double';

/** 1語の名前の出やすさ（重み。いちばん多く出す）。 */
const WORD_WEIGHT = 50;
/** 頭＋しっぽの出やすさ（重み）。 */
const COMBO_WEIGHT = 25;
/** 短い言葉＋しっぽの出やすさ（重み）。 */
const SHORT_TAIL_WEIGHT = 15;
/** 重ねことばの出やすさ（重み。似た形が続くとくどいので少なめ）。 */
const DOUBLE_WEIGHT = 10;

/** 作り方ごとの出やすさ（重みを合計で割る）。 */
const PATTERN_WEIGHTS: readonly (readonly [NamePattern, number])[] = [
  ['word', WORD_WEIGHT],
  ['combo', COMBO_WEIGHT],
  ['short-tail', SHORT_TAIL_WEIGHT],
  ['double', DOUBLE_WEIGHT],
];

/** 短い言葉につける、どの言葉にも合うしっぽ（「美」「之丞」は言葉によっては変になる。「スケ」は「コンブスケ」のように NG ワードを作る。「ッチ」はエッチ・ビッチや変な形を作る）。 */
const SHORT_TAILS = ['丸', '太', '助', '坊', '号', '吉'];

/** 頭につけるしっぽ（表のしっぽから「ッチ」を外す。チビッチ・ドンッチなどになる）。 */
const COMBO_TAILS = NAME_PARTS.tails.filter((t) => t !== 'ッチ');

/** 短い言葉の長さ（文字。2〜3文字のカタカナ）。しっぽをつけても8文字に収まる。 */
const SHORT_WORD = /^[ァ-ヶー]{2,3}$/;

/** 重ねことばのもと（2文字。重ねると、カモのようす・音になるもの）。 */
const DOUBLE_ROOTS = [
  'ポン',
  'ピコ',
  'モフ',
  'フワ',
  'ピヨ',
  'コロ',
  'キラ',
  'モチ',
  'ペタ',
  'パタ',
  'ヨチ',
  'トコ',
  'テク',
  'プク',
  'ムク',
  'ポコ',
  'タプ',
  'ユラ',
  'フク',
  'ポテ',
  'ピカ',
  'ニコ',
  'ゆら',
  'ころ',
  'ぷく',
  'もち',
  'ふわ',
  'ぽて',
  'ぴよ',
  'とこ',
  'ぽか',
  'ぬく',
];

/** 案に出さない名前: 名物のカモとレジェンド（名前で見分けている）と、組み合わせると実在のキャラクター・商品・人の名前と同じになるもの（AGENTS.md。既存の作品に似せない）。 */
const AVOID_NAMES = new Set([
  ...LEGENDS.map((l) => l.name),
  'プクリン',
  'コロ助',
  'コロスケ',
  'ゴン太',
  'チビ太',
  'チビ丸',
  'ドン兵衛',
  'ピヨリン',
  'フク助',
  'フクスケ',
  'スイッチ',
  'チャプリン',
  'ピコタロウ',
  'ポン太',
  'モフリン',
  'マル子',
  'ゴンスケ',
  'ペンスケ',
  'モモタロウ',
]);

/** しっぽをつける短い言葉（1語の名前の表から、2〜3文字のカタカナだけ）。 */
const SHORT_WORDS = [...new Set(NAME_PARTS.words.flat().filter((w) => SHORT_WORD.test(w)))];

/** もう見せた名前や名物のカモの名前を避けて組み立てなおす、いちばん多い回数。 */
const RETRY_MAX = 50;

/** 表から1つ、ランダムに選ぶ。 */
function pick<T>(list: readonly T[], rand: () => number): T {
  return list[Math.floor(rand() * list.length)]!;
}

/** 作り方を、出やすさの重みでランダムに選ぶ。 */
function pickPattern(rand: () => number): NamePattern {
  const total = PATTERN_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [p, w] of PATTERN_WEIGHTS) {
    r -= w;
    if (r < 0) return p;
  }
  return 'word';
}

/** 作り方にしたがって、名前を1つ組み立てる。 */
function build(pattern: NamePattern, rand: () => number): string {
  switch (pattern) {
    case 'word': {
      return pick(pick(NAME_PARTS.words, rand), rand);
    }
    case 'combo': {
      return pick(NAME_PARTS.heads, rand) + pick(COMBO_TAILS, rand);
    }
    case 'short-tail': {
      return pick(SHORT_WORDS, rand) + pick(SHORT_TAILS, rand);
    }
    case 'double': {
      const root = pick(DOUBLE_ROOTS, rand);
      return root + root;
    }
  }
}

/**
 * 名前の案を1つ出す。作り方を重みでランダムに選び、部品もランダムに選ぶ。どの作り方も8文字に収まる部品だけを使う（tests/ducknamesuggest.test.ts）。
 * @param rand 0以上1未満の乱数
 * @param avoid もう見せた名前（出さない。名物のカモ・実在の名前に似たものは、いつも出さない）
 */
export function suggestName(rand: () => number, avoid: ReadonlySet<string> = new Set()): { name: string; pattern: NamePattern } {
  let last = { name: '', pattern: 'word' as NamePattern };
  for (let i = 0; i < RETRY_MAX; i++) {
    const pattern = pickPattern(rand);
    const name = build(pattern, rand);
    last = { name, pattern };
    if (!avoid.has(name) && !AVOID_NAMES.has(name)) return last;
  }
  return last;
}

/** 組み立てうる名前の全部（案に出さない名前を除く。テストで全部を名前のきまりに通すため）。 */
export function allSuggestNames(): string[] {
  const all = [
    ...NAME_PARTS.words.flat(),
    ...NAME_PARTS.heads.flatMap((h) => COMBO_TAILS.map((t) => h + t)),
    ...SHORT_WORDS.flatMap((w) => SHORT_TAILS.map((t) => w + t)),
    ...DOUBLE_ROOTS.map((r) => r + r),
  ];
  return [...new Set(all)].filter((n) => !AVOID_NAMES.has(n));
}
