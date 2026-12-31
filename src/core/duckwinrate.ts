/**
 * 出走前の札の「勝ちやすさ」（1〜5。D451。持ち主の「『勝ちやすさ』の目盛り1本の形で」）。
 * 前は「いちばん合う」「相手が強い」「疲れて、勝つ見こみ半分」など、勝ちやすさの話が札のあちこちに言葉で分かれていて、くらべられなかった。
 * 数は、同じ場面で3枚とも走らせた勝率から（約1万5千羽。docs/sample/d451/pair.mts と、未勝利は maid.mts。相手の強さ・疲れ・仕上げの決まりを変えたら、測り直す）。
 */
import type { CardFit } from './duckfit.ts';
import { isEased } from './duckease.ts';
import { polishOf } from './duckgoal.ts';
import type { PlanCard } from './duckplan.ts';
import type { Plan } from './duckplanrules.ts';
import type { Career } from './duckrace.ts';
import { rulesOf, TIRED_RULES, TRIES_RULES } from './duckrules.ts';
import { tiredNow, tiredStep } from './ducktired.ts';

/** 目盛りの数。 */
export const WIN_BARS = 5;
/** 目盛りが2つ・3つ・4つ・5つになる、勝率（%）の下限。 */
const BAR_FROM = { two: 9, three: 14, four: 21, five: 39 } as const;

/** 勝率（%）。疲れぎみ・くたくたの日に変わるなら、それも（書いていなければ、元気な日と同じ）。 */
interface Rate {
  fresh: number;
  tired?: number;
  worn?: number;
}
/** いまの疲れの段（tiredStep）の名前。 */
const STEPS = ['fresh', 'tired', 'worn'] as const;
/** クラスごとの、札の勝率。 */
type Rates<T> = Readonly<Partial<Record<Career['stage'], T>>>;
const RATE: Rates<Record<Plan, Rate>> = {
  maiden: { win: { fresh: 30 }, drill: { fresh: 20, tired: 19, worn: 16 }, up: { fresh: 11 } },
  yosen: { win: { fresh: 23 }, drill: { fresh: 16, tired: 13, worn: 13 }, up: { fresh: 15 } },
  junkessho: { win: { fresh: 19 }, drill: { fresh: 11 }, up: { fresh: 10 } },
  kessho: { win: { fresh: 23 }, drill: { fresh: 7 }, up: { fresh: 5 } },
};
/** 相手が弱い、はじめの未勝利戦（duckease.ts）。 */
const EASY_RATE: Record<Plan, Rate> = { win: { fresh: 41, tired: 38 }, drill: { fresh: 37, tired: 32 }, up: { fresh: 8 } };
/** 版32まで（きたえる日の疲れが大きく、G1 のクラスの「勝ちにいく」が G2 だった）の、ちがうところ。 */
const RATE_V32: Rates<Partial<Record<Plan, Rate>>> = {
  maiden: { drill: { fresh: 20 } },
  kessho: { win: { fresh: 17 }, drill: { fresh: 16 }, up: { fresh: 8 } },
};
/** G1 のクラスのカモが G1 に挑むときの、仕上げ1つごとに上がる勝率（%。測ると、仕上げ 0〜3 で 4・6・8・13%。版34からは 5・6・8・15%。D455）。 */
const G1_PER_POLISH = 2.6;
const G1_PER_POLISH_V34 = 3.2;
/** コースの合い方の倍率（読みメモから。まだ読めなければ1倍）。 */
const FIT_RATE: Record<CardFit, number> = { best: 1.2, mid: 0.9, poor: 0.7 };
/** 予告のあるチャンスの日の「勝ちにいく」の倍率（体が軽くて、速く走れる）。 */
const TOLD_RATE = 1.25;

/** 目盛りを決めるのに使う、画面に見えていること。 */
export interface WinHints {
  /** 3枚をくらべた、コースの合い方（まだ読めなければ null）。 */
  fit: CardFit | null;
  /** 予告のあるチャンスの札か。 */
  told: boolean;
}

/** クラス・札・疲れ・仕上げからの勝率（%）。 */
function baseRate(c: Career, plan: Plan): number {
  const old = rulesOf(c) < TIRED_RULES ? RATE_V32[c.stage]?.[plan] : undefined;
  const rate = old ?? (isEased(c) ? EASY_RATE : RATE[c.stage])?.[plan];
  if (!rate) return 0;
  const step = STEPS[tiredStep(tiredNow(c))] ?? 'worn';
  const each = rulesOf(c) < TRIES_RULES ? G1_PER_POLISH : G1_PER_POLISH_V34;
  const polish = c.stage === 'kessho' && plan === 'up' ? each * polishOf(c) : 0;
  return (rate[step] ?? rate.fresh) + polish;
}

/** 札の「勝ちやすさ」の目盛り（1〜5）。 */
export function winBars(c: Career, { plan }: Pick<PlanCard, 'plan'>, { fit, told }: WinHints): number {
  const rate = baseRate(c, plan) * (fit ? FIT_RATE[fit] : 1) * (told && plan === 'win' ? TOLD_RATE : 1);
  return 1 + Object.values(BAR_FROM).filter((from) => rate >= from).length;
}
