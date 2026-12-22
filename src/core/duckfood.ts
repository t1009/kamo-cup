/**
 * エサの表と、効き目（D158・D242・D277・D388）。duckrace.ts が長くなったので分けた。
 * 版12（D388。持ち主の「ケーキとかあんまりつかわないエサのメリットが見えない」「効果が小さすぎるような気もする」）で、効き目を大きくした。とくべつなエサは、1つずつちがう効き方にした（「餌の効果がワンパターンにならないように」。前は、調子か伸びの数字がちがうだけだった）。
 */
import { SECTIONS, type Section } from './duckcourse.ts';
import { rulesFor } from './duckrules.ts';

/** いつものエサ（区間と結びつく。好物はこの中の1つ）。 */
export type BaseFood = 'pan' | 'sakana' | 'aona';
/**
 * エサ。いつものエサ3つと、とくべつなエサ（D158）。とくべつなエサは一長一短で、区間とは結びつかない。
 * サイダーはいつでも・おかゆはやる気が下がっているとき・お祝いケーキは勝ったあと（どれも無料）。
 * 特上ごちそう・プロテインは pt で買うエサだった（D158）。D207 で外したので選べないが、古い手順を再現するために残す。
 */
export type Food = BaseFood | 'cider' | 'okayu' | 'cake' | 'gochiso' | 'protein' | 'donguri' | 'hachimitsu' | 'koori' | 'kinomi';
/** とくべつなエサ。 */
export type SpecialFood = Exclude<Food, BaseFood>;
export const FOOD_LABEL: Record<Food, string> = {
  pan: 'パン',
  sakana: '小魚',
  aona: '青菜',
  cider: 'サイダー',
  okayu: 'おかゆ',
  cake: 'お祝いケーキ',
  gochiso: '特上ごちそう',
  protein: 'プロテイン',
  donguri: 'どんぐり',
  hachimitsu: 'はちみつ湯',
  koori: '氷のかけら',
  kinomi: '木の実',
};
export const FOOD_SECTION: Record<BaseFood, Section> = { pan: 'fly', sakana: 'swim', aona: 'run' };
export const BASE_FOODS: readonly BaseFood[] = ['pan', 'sakana', 'aona'];
/** いつものエサ（区間と結びつくもの）か。とくべつなエサと分ける。 */
export const isBaseFood = (f: Food): f is BaseFood => f in FOOD_SECTION;

/** エサの好みとエサの組み合わせの決まりの版（D277。持ち主の「このみはもうちょっとパターンが欲しい」「ほかの餌でも好物あってもいい」「餌と調教の組み合わせによっては、くせが治る」）。 */
export const FOOD_LIKE_RULES = 5;
/** エサの効き目を大きくした決まりの版（D388）。 */
export const BIG_FOOD_RULES = 12;

/** 調教の伸びの倍率。match は、いつものエサと同じ区間の調教（小魚 × 泳ぎこみ など）。 */
interface GrowTable {
  match: number;
  special: Partial<Record<Food, number>>;
}
/** 版11までの倍率（そろう調教は版5から。D277）と、版12の倍率。 */
const GROW_V5: GrowTable = { match: 1.4, special: { cider: 0.5, protein: 3, kinomi: 1.5 } };
const GROW_V12: GrowTable = { match: 1.6, special: { cider: 0.5, protein: 3 } };
/** エサを食べたときのひとことのうち、版12で変わったもの（ケーキとはちみつ湯は、体が重くならなくなった）。 */
const FED_TEXT_V12: Partial<Record<Food, string>> = {
  cake: 'お祝いケーキに大喜び！ 元気いっぱいの顔',
  hachimitsu: 'はちみつ湯で、体がぽかぽか。雨もへっちゃらの顔',
};
/** 木の実（版12）: 調教と別に、陸・水・空のどれもが伸びる大きさ（調教1回の伸びに対する割合）。ひと休みの日でも伸びる。 */
const KINOMI_SPREAD = 0.8;
/** 調教と別に、どの区間も伸びる大きさ（調教1回の伸びに対する割合。なければ 0）。 */
export const foodSpread = (rules: number, f: Food | undefined): number => (rules >= BIG_FOOD_RULES && f === 'kinomi' ? KINOMI_SPREAD : 0);

/** その調教と同じ区間の、いつものエサか（版5は伸びが大きい。D277）。 */
export function foodMatches(f: Food | undefined, t: string): boolean {
  return f !== undefined && isBaseFood(f) && FOOD_SECTION[f] === t;
}

/**
 * エサでの調教の伸びの倍率（とくべつなエサの倍率 × いつものエサと調教の区間がそろう倍率。D333）。
 * サーバーの伸びの計算と、画面のエサの札・あげたあとの1行で同じ数を使う。
 * @param date 卵の日（決まりの版を決める）
 */
export function foodGrow(date: string, f: Food | undefined, t: string): number {
  return growIn(rulesFor(date), f, t);
}
/** foodGrow を、決まりの版で。 */
export function growIn(rules: number, f: Food | undefined, t: string): number {
  const table = rules >= BIG_FOOD_RULES ? GROW_V12 : GROW_V5;
  const match = rules >= FOOD_LIKE_RULES && foodMatches(f, t) ? table.match : 1;
  return ((f && table.special[f]) ?? 1) * match;
}

/** 伸びの倍率の書き方（2 → 「100%UP」、0.5 → 「50%DOWN」。持ち主の「1.4倍よりは40%UP」。D388）。 */
export function growPercent(x: number): string {
  const percent = Math.round(Math.abs(x - 1) * 100);
  return `${String(percent)}%${x < 1 ? 'DOWN' : 'UP'}`;
}

/** エサでその1戦だけ変わること: 調子（速さの割合）と、気質の足し引き。 */
interface RaceShift {
  cond: number;
  weight?: number;
  temper?: number;
  grit?: number;
  /** 持久力の足し引き（最後の区間のばてにくさ）。 */
  stamina?: number;
  /** 出だしが速くなる（レースのはじめだけ）。 */
  fizz?: true;
  /** 賢いカモのように走る（作戦を忘れにくく、差し・追い込みがよく決まる。賢さそのものは変えない）。 */
  cool?: true;
  /** 雨に強くなる（得意な天気が雨のカモと同じ走り。雨ぎらいも出ない）。 */
  warm?: true;
}
/** 版11までの、その1戦の変わり方（D158・D242）。 */
const SHIFT_V1: Partial<Record<Food, RaceShift>> = {
  cake: { cond: 0.03, weight: 1 },
  gochiso: { cond: 0.06, temper: 1 },
  protein: { cond: -0.04 },
  donguri: { cond: 0, grit: 1, temper: -1 },
  hachimitsu: { cond: 0.05, weight: 1 },
  koori: { cond: -0.02, temper: -1 },
};
/** 版12: 効くところを1つずつ変える。サイダーは出だし・どんぐりは最後・氷のかけらは作戦・はちみつ湯は雨・ケーキは調子（前の氷のかけらは、あげると損だった）。 */
const SHIFT_V12: Partial<Record<Food, RaceShift>> = {
  ...SHIFT_V1,
  cider: { cond: 0, fizz: true },
  cake: { cond: 0.1 },
  donguri: { cond: 0, stamina: 1, grit: 1, temper: -1 },
  hachimitsu: { cond: 0, warm: true },
  koori: { cond: 0, cool: true },
};
/** そのエサで、その1戦だけ変わること（何も変わらないエサは調子 0）。 */
export function foodShift(f: Food, rules: number): RaceShift {
  return (rules >= BIG_FOOD_RULES ? SHIFT_V12 : SHIFT_V1)[f] ?? { cond: 0 };
}

/** とくべつなエサの説明（選んだときに出す）。{x} は調教の伸び（「150%UP」）。 */
const NOTE_V1: Record<SpecialFood, string> = {
  cider: 'やる気が上がる。そのかわり、調教の伸びは{x}',
  okayu: 'やる気が下がっているときだけ。やる気を1つ戻す',
  cake: '勝ったあとだけ。やる気と調子が上がる。そのかわり、このレースは体が重い',
  gochiso: '調子がとても上がる。そのかわり、このレースは気が強くなって入れ込みやすい',
  protein: '調教の伸びが{x}。そのかわり、おなかが重くて、このレースは調子が下がる',
  donguri: '根性が出て、競り合いに強い。そのかわり、このレースは出だしがのんびり',
  hachimitsu: '雨のレースだけ。体があたたまって調子が上がる。そのかわり、このレースは体が重い',
  koori: '晴れのレースだけ。頭が冷えて、入れ込まない。そのかわり、調子が少し下がる',
  kinomi: '調教の伸びが{x}。そのかわり、やる気は上がらない',
};
const NOTE_V12: Record<SpecialFood, string> = {
  ...NOTE_V1,
  cider: 'しゅわっと元気に。やる気が上がって、出だしも速い。そのかわり、調教の伸びは{x}',
  okayu: 'やる気が下がっているときだけ。どんなに下がっていても、ふつうまで戻る',
  cake: '勝ったあとだけのごほうび。やる気が上がって、このレースは調子がとてもいい',
  donguri: 'おなかにたまって、最後の区間でばてない。そのかわり、出だしがのんびり',
  hachimitsu: '雨のレースだけ。体があたたまって、雨が得意なカモと同じように走れる。雨ぎらいも出ない',
  koori: '晴れのレースだけ。頭が冷えて作戦を忘れにくく、差し・追い込みがよく決まる。そのかわり、逃げると先頭で手を抜く',
  kinomi: '調教していない区間も、ぜんぶ伸びる。ひと休みの日でも伸びる。そのかわり、やる気は上がらない',
};
/** とくべつなエサの説明の文（{x} が入る）。 */
export const foodNote = (f: SpecialFood, rules: number): string => (rules >= BIG_FOOD_RULES ? NOTE_V12 : NOTE_V1)[f];

/** とくべつなエサの札に、いつも出しておく「いいこと」（版12。押さなくても分かるように。D388）。 */
export const FOOD_MERIT: Record<SpecialFood, string> = {
  cider: '出だしが速い',
  okayu: 'やる気が元どおり',
  cake: '調子がとてもいい',
  gochiso: '調子UP',
  protein: '伸びUP',
  donguri: '最後にばてない',
  hachimitsu: '雨に強くなる',
  koori: '差し・追い込みに効く',
  kinomi: 'ぜんぶの区間が伸びる',
};
/** 区間の調教か（伸びるのは区間の調教だけ）。 */
export const isSectionTraining = (t: string | null): t is Section => t !== null && (SECTIONS as readonly string[]).includes(t);

/** とくべつなエサを食べたときのひとこと（bigEater は、くいしんぼうか）。 */
export function fedText(f: SpecialFood, rules: number, bigEater: boolean): string {
  const SPECIAL_TEXT: Record<SpecialFood, string> = {
    cider: 'サイダーをごくごく。しゅわっと気分が上がった',
    okayu: 'おかゆで、ほっとひと息',
    cake: 'お祝いケーキに大喜び！ ちょっと食べすぎたかも',
    gochiso: '特上ごちそうに目の色が変わった！ 気合いが入りすぎ？',
    protein: bigEater ? 'プロテインもぺろり！ おなかがちょっと重そう' : 'プロテインをぐびぐび。おなかがちょっと重そう',
    donguri: 'どんぐりをかりかり。根性がついた。少しのんびりした顔',
    hachimitsu: 'はちみつ湯で、体がぽかぽか。ちょっとおなかが重そう',
    koori: '氷のかけらをかじって、頭がすっきり。少し寒そう',
    kinomi: '木の実をこつこつ。体がしっかりしそう',
  };
  return (rules >= BIG_FOOD_RULES ? FED_TEXT_V12[f] : undefined) ?? SPECIAL_TEXT[f];
}
