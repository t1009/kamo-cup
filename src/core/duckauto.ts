/**
 * 「おまかせで出走」のレースとエサの選び方（D137）。画面（src/web/duck/main.ts の autoPick）と、
 * 動画のカモを探す道具（scripts/story-plan.ts。D365）が同じものを使う（前は道具に書き写していて、画面を直すと道具だけ古くなった）。
 * 調教は duckpreptip.ts の trainAdvice（D362・D363）。
 */
import type { Fit } from './duckmemo.ts';
import { BASE_FOODS, FOOD_SECTION, type BaseFood, type RaceOption, type RaceRecord } from './duckrace.ts';
import { tailRun } from './streak.ts';

/** 合いそうの印ごとの点（大きいほど先に選ぶ。印がない・まだ分からないは 1）。 */
const FIT_RANK: Partial<Record<Fit['mark'], number>> = { '◎': 3, '○': 2, '△': 0 };
/** 印がないときの点（ふつうと合わなさそうのあいだ）。 */
const NO_MARK_RANK = 1;
/** 同じエサがこの回数続いたら、次はほかのエサ（すねる見こみが出る）。 */
const FOOD_STREAK_MAX = 2;

/**
 * おまかせのレース: 札ごとの合いそうの印（1戦目は読みメモがないので null）から、いちばん強い札の番号（同じなら前の札）。
 */
export function autoOption(marks: readonly (Fit['mark'] | null)[]): number {
  const rank = (k: number): number => {
    const m = marks[k];
    return (m ? FIT_RANK[m] : undefined) ?? NO_MARK_RANK;
  };
  let best = 0;
  for (let k = 1; k < marks.length; k++) if (rank(k) > rank(best)) best = k;
  return best;
}

/**
 * おまかせのエサ: 好物と分かったもので続けすぎていないもの → いちばん長い区間に合うもの（きらいと分かったもの・続けすぎたものはさける）→ 前に使っていないもの。
 * races は走ったレースの記録（エサと、エサへの反応の手がかり）。
 */
export function autoFood(races: readonly Pick<RaceRecord, 'food' | 'clues'>[], option: RaceOption): BaseFood {
  const history = races.flatMap((r) => (r.food ? [r.food] : []));
  const loved = new Set(races.filter((r) => r.food && (Boolean(r.clues?.loveSection) || r.clues?.liked === 'love')).map((r) => r.food));
  const disliked = new Set(races.filter((r) => r.food && r.clues?.liked === 'dislike').map((r) => r.food));
  const ok = (f: BaseFood): boolean => tailRun(history, f) < FOOD_STREAK_MAX && !disliked.has(f);
  let longest = option.course.segments[0]!;
  for (const g of option.course.segments) if (g.len > longest.len) longest = g;
  return (
    BASE_FOODS.find((f) => loved.has(f) && ok(f)) ??
    BASE_FOODS.find((f) => FOOD_SECTION[f] === longest.kind && ok(f)) ??
    BASE_FOODS.find((f) => tailRun(history, f) === 0) ??
    BASE_FOODS[0]!
  );
}
