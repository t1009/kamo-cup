/**
 * 出走前の「使いどき」と効き目（D360。持ち主の「特殊餌をあげる理由が分からない」「使い時に感じて、書いてあげるといい。効果を教えてあげるべき」）。
 * エサと調教の札ごとに、いまが使いどきか（use）・やめたほうがよいか（warn）と、その理由（why）を返す。文は画面（src/web/duck/preptip.ts）が持つ。
 * 決まりそのもの（すねる確率・くせの直り方・伸びの倍率）は src/core/duckrace.ts のものを使い、ここでは「いつ効くか」だけを決める。
 */
import { recommendedTraining, TRUST_FOR } from './duckmemo.ts';
import {
  BIG_FOOD_RULES,
  FOOD_LIKE_RULES,
  FOOD_SECTION,
  isBaseFood,
  MOTIVATION_MAX,
  SECTIONS,
  sulkOdds,
  type Food,
  type Kuse,
  type Motivation,
  type RaceOption,
  type Section,
  type Stage,
  type Training,
} from './duckrace.ts';
import { tailRun } from './streak.ts';

/** 出走前のようす（分かっていることだけ。隠れた能力は使わない）。 */
export interface TipContext {
  /** 卵の決まりの版（エサと調教の組み合わせ・くせが直る決まりは版5から。D277）。 */
  rules: number;
  /** いまのやる気。 */
  motivation: Motivation;
  /** これまでにあげたエサ（古い順）。 */
  history: readonly Food[];
  /** 好物と分かっているエサ。 */
  loved: ReadonlySet<Food>;
  /** きらいと分かっているエサ。 */
  disliked: ReadonlySet<Food>;
  /** 決めた調教（まだなら null）。 */
  training: Training | null;
  /** 生まれつきのくせ（画面に出ている）。 */
  kuse: readonly Kuse[];
  /** 選んだレース（まだなら null）。 */
  option: RaceOption | null;
  /** 作戦を選べるか（1戦目は選べない）。 */
  canTactic: boolean;
}

/** エサの使いどき・やめたほうがよい理由。 */
export type FoodWhy =
  | 'dislike'
  | 'sulk'
  | 'love'
  | 'rainy'
  | 'sunny'
  | 'graded'
  | 'restGrow'
  | 'okayuFull'
  | 'okayu'
  | 'cake'
  | 'ciderLift'
  | 'ciderBridge'
  | 'growNow'
  | 'batekuse'
  | 'kiokure'
  | 'amegirai'
  | 'yosomi'
  | 'match';

/** エサの札の見立て。tenths はすねる見こみ（何割）。 */
export interface FoodTip {
  use: boolean;
  warn: boolean;
  why: FoodWhy | null;
  tenths?: number;
}

/** 確率を「何割」にする掛け数。 */
const TENTHS = 10;

/** 区間の調教か（ひと休み・ふれあうは何も伸びない）。 */
const isSection = (t: Training | null): t is Section => t !== null && (SECTIONS as readonly string[]).includes(t);

/** くせを直す組み合わせ（版5から。src/core/duckrace.ts の kuseCured と同じ組み合わせ）。当てはまらなければ null。 */
function cureWhy(f: Food, context: TipContext): FoodWhy | null {
  if (context.rules < FOOD_LIKE_RULES) return null;
  const has = (k: Kuse) => context.kuse.includes(k);
  if (f === 'kinomi' && has('batekuse') && context.training === 'run') return 'batekuse';
  if (f === 'donguri' && has('kiokure')) return 'kiokure';
  if (f === 'hachimitsu' && has('amegirai') && context.option?.weather === 'ame') return 'amegirai';
  if (f === 'koori' && has('yosomi') && context.training === 'rest') return 'yosomi';
  return null;
}

/** 選んだレースで効くとくべつなエサ（版12。D388）: 雨のはちみつ湯・晴れの氷のかけら（作戦を選べるとき）・重賞のどんぐり。 */
function raceWhy(f: Food, { option, canTactic }: TipContext): FoodWhy | null {
  if (f === 'hachimitsu' && option?.weather === 'ame') return 'rainy';
  if (f === 'koori' && canTactic && option?.weather === 'hare') return 'sunny';
  const graded = option?.grade === 'junkessho' || option?.grade === 'g2' || option?.grade === 'kessho';
  return f === 'donguri' && graded ? 'graded' : null;
}

/**
 * とくべつなエサの使いどき（くせを直す組み合わせ・その場の条件）。当てはまらなければ null。
 * やる気を上げるエサは、やる気が絶好調なら使いどきにしない（もう上がらない）。版12のケーキは調子が大きく上がるので、絶好調でも使いどき。
 */
function specialWhy(f: Food, context: TipContext): FoodWhy | null {
  const cure = cureWhy(f, context);
  if (cure) return cure;
  const top = context.motivation >= MOTIVATION_MAX;
  const v12 = context.rules >= BIG_FOOD_RULES;
  if (f === 'okayu') return v12 ? 'okayuFull' : 'okayu';
  if (f === 'cake' && (v12 || !top)) return 'cake';
  if (f === 'kinomi' && top && isSection(context.training)) return 'growNow';
  if (v12 && f === 'kinomi' && context.training === 'rest') return 'restGrow';
  return v12 ? raceWhy(f, context) : null;
}

/**
 * サイダーの使いどき。やる気が下がっていて好物が分からないとき（好物を読むあいだは、いつものエサのほうがよい。サイダーは伸びが半分で、好物も分からない）と、
 * やる気がふつう以下で、分かっている好物がどれも続いてすねそうなとき（つなぎ）。
 */
function ciderWhy(context: TipContext): FoodWhy | null {
  if (context.motivation > 0) return null;
  if (context.loved.size === 0) return context.motivation < 0 ? 'ciderLift' : null;
  const safeLove = [...context.loved].some((l) => l !== 'cider' && sulkOdds(tailRun(context.history, l)) === 0 && !context.disliked.has(l));
  return safeLove ? null : 'ciderBridge';
}

/**
 * エサの札の見立て（D360）。きらい・すねそうなら warn。好物・くせを直す組み合わせ・その場で効くとくべつなエサなら use。
 */
export function foodTip(f: Food, context: TipContext): FoodTip {
  if (context.disliked.has(f)) return { use: false, warn: true, why: 'dislike' };
  const odds = sulkOdds(tailRun(context.history, f));
  if (odds > 0) return { use: false, warn: true, why: 'sulk', tenths: Math.round(odds * TENTHS) };
  const special = specialWhy(f, context);
  if (special) return { use: true, warn: false, why: special };
  if (context.loved.has(f) && context.motivation < MOTIVATION_MAX) return { use: true, warn: false, why: 'love' };
  const cider = f === 'cider' ? ciderWhy(context) : null;
  if (cider) return { use: true, warn: false, why: cider };
  if (context.rules >= FOOD_LIKE_RULES && isBaseFood(f) && FOOD_SECTION[f] === context.training) return { use: false, warn: false, why: 'match' };
  return { use: false, warn: false, why: null };
}

/** いちどに出すとくべつなエサの数の上限（好物と分かったものは、別に出す）。 */
const SPECIAL_SHOWN = 2;
/** 使いどきが重なったときに、先に出すとくべつなエサの順。 */
const SPECIAL_ORDER: readonly Food[] = ['cake', 'okayu', 'hachimitsu', 'koori', 'cider', 'kinomi', 'donguri'];

/**
 * 出走前に出すエサ（D388。持ち主の「使わない餌が出るのがどうなんだろな」）: いつもの3つ・好物と分かったもの・いま使いどきのとくべつなエサ（多くて SPECIAL_SHOWN つ）。
 * usable は、いま選べるエサ（天気などの条件に合うもの）。
 */
export function shownFoods(usable: readonly Food[], context: TipContext): ReadonlySet<Food> {
  const loved = (f: Food): boolean => context.loved.has(f) && !context.disliked.has(f);
  const timely = new Set(SPECIAL_ORDER.filter((f) => usable.includes(f) && !loved(f) && foodTip(f, context).use).slice(0, SPECIAL_SHOWN));
  return new Set(usable.filter((f) => isBaseFood(f) || loved(f) || timely.has(f)));
}

/** そのレースのコースで、区間 s の長さの合計（m）。 */
export function sectionMeters(option: RaceOption, s: Training): number {
  return option.course.segments.filter((g) => g.kind === s).reduce((a, g) => a + g.len, 0);
}

/** 調教の効き目の理由。 */
export type TrainWhy = 'repeat' | 'rest' | 'fureai' | 'deokure' | 'long' | 'some' | 'none';

/** 調教の札の見立て。len はその区間のコースでの長さ（m）。 */
export interface TrainTip {
  warn: boolean;
  why: TrainWhy | null;
  use?: boolean;
  len?: number;
}

/**
 * 調教の札の見立て（D360）。前と同じ調教はあきてやる気が下がる（ひと休みは別）。出遅れぐせのカモは、ふれあうと直る（D236）。
 * 区間の調教は、選んだレースでいちばん長い区間か・コースにある区間か・ない区間か（ない区間は今日の速さに効かず、伸びるだけ）。
 */
export function trainTip(t: Training, last: Training | null, option: RaceOption | null, kuse: readonly Kuse[] = []): TrainTip {
  if (t === 'rest') return { warn: false, why: 'rest' };
  if (t === last) return { warn: true, why: 'repeat' };
  if (t === 'fureai') return kuse.includes('deokure') ? { warn: false, use: true, why: 'deokure' } : { warn: false, why: 'fureai' };
  if (!option) return { warn: false, why: null };
  const meters = sectionMeters(option, t);
  if (recommendedTraining(option.course) === t) return { warn: false, why: 'long', len: meters };
  return meters > 0 ? { warn: false, why: 'some', len: meters } : { warn: false, why: 'none' };
}

/** 調教のおすすめの理由（D362）。 */
export type AdviceWhy = 'long' | 'even' | 'repeatRest' | 'repeatKeep' | 'low' | 'trust';

/** ふれあうをすすめる段（D363。重賞からは今日の速さを優先する。L のカモの格上挑戦の G3 も、レースの格で見る）。 */
const TRUST_STAGES: ReadonlySet<Stage> = new Set(['maiden', 'yosen']);

/** 読みの進み（D363）: 信頼・走ったレースの数・いまの段。 */
export interface ReadState {
  trust: number;
  races: number;
  stage: Stage;
}

/** 調教のおすすめ（D362）。ties は、いちばん長い区間が同じ長さで並ぶときの区間（コースの順。並ばないときはない）。 */
export interface TrainAdvice {
  pick: Training;
  why: AdviceWhy;
  ties?: Section[];
}

/**
 * 調教のおすすめ（D362。持ち主の「調教選んでるときにガイドは多少あったほうがいい」）。読みきった人のシミュレーション（D360）と同じ選び方:
 * やる気が下がっていればひと休み。いちばん長い区間が前と同じ調教なら、やる気がふつう以下でひと休み・好調以上で続ける。ほかは、いちばん長い区間。
 * いちばん長い区間が同じ長さで並ぶときは、その中で前と同じでないもの（どれも今日の効き目は同じで、あきない）。「おまかせで出走」も、これで選ぶ。
 * read（読みの進み）を渡すと、信頼が0のまま2戦目に来て L までの段なら、ふれあう（信頼1で読みメモの区間の印と「合いそう」が出る。D363）。
 * 本当の得意を知っているシミュレーションの読みきった人は、read を渡さない。
 */
export function trainAdvice(option: RaceOption, last: Training | null, motivation: Motivation, read?: ReadState): TrainAdvice {
  if (motivation < 0) return { pick: 'rest', why: 'low' };
  if (read && read.trust < TRUST_FOR.sections && read.races > 0 && TRUST_STAGES.has(option.grade ?? read.stage)) return { pick: 'fureai', why: 'trust' };
  const max = Math.max(...option.course.segments.map((g) => g.len));
  const top = [...new Set(option.course.segments.filter((g) => g.len === max).map((g) => g.kind))];
  const pick = top.find((k) => k !== last) ?? top[0]!;
  if (pick === last) return motivation > 0 ? { pick, why: 'repeatKeep' } : { pick: 'rest', why: 'repeatRest' };
  return top.length > 1 ? { pick, why: 'even', ties: top } : { pick, why: 'long' };
}
