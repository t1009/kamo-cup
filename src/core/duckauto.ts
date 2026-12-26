/**
 * 「おまかせで出走」のレースとエサの選び方（D137）。画面（src/web/duck/main.ts の autoPick）と、
 * 動画のカモを探す道具（scripts/story-plan.ts。D365）が同じものを使う（前は道具に書き写していて、画面を直すと道具だけ古くなった）。
 * 調教は duckpreptip.ts の trainAdvice（D362・D363）。
 */
import type { Fit } from './duckmemo.ts';
import { BASE_FOODS, BIG_FOOD_RULES, FOOD_SECTION, type BaseFood, type Food, type RaceOption, type RaceRecord, type Section } from './duckrace.ts';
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
  let best = 0;
  for (const [k, m] of marks.entries()) if (rankOf(m) > rankOf(marks[best] ?? null)) best = k;
  return best;
}

/** 合いそうの印の点。 */
const rankOf = (m: Fit['mark'] | null): number => (m ? FIT_RANK[m] : undefined) ?? NO_MARK_RANK;

/** そのレースのコースに、その区間があるか。 */
const hasSection = (o: RaceOption, s: Section): boolean => o.course.segments.some((g) => g.kind === s);
/** 札の格の順（低いほうから。格のない札は、いまのクラスのレース）。 */
const GRADE_ORDER: readonly RaceOption['grade'][] = [undefined, 'junkessho', 'g2', 'kessho'];
/** 札の格の高さ（GRADE_ORDER の何番目か）。 */
const gradeRank = (o: RaceOption): number => GRADE_ORDER.indexOf(o.grade);

/**
 * おまかせのレース（D393）: チャンス（コツの日・併せ鴨）で区間 trained を鍛えたら、その区間があるコースを選ぶ（鍛えた直後のコースにその区間がないことが、3回に1回あった）。
 * 同じ格の札を先に見て、なければ格下の札（区間のために、いつもの札より格上のレースには出さない）。鍛えていない・そういう札がないときは、いつもの札。
 */
export function autoOptionFor(options: readonly RaceOption[], marks: readonly (Fit['mark'] | null)[], trained: Section | null): number {
  const usual = autoOption(marks);
  if (!trained || !options[usual] || hasSection(options[usual], trained)) return usual;
  const usualRank = gradeRank(options[usual]);
  const on = [...options.keys()].filter((k) => hasSection(options[k]!, trained) && gradeRank(options[k]!) <= usualRank);
  const sameGrade = on.filter((k) => gradeRank(options[k]!) === usualRank);
  const from = sameGrade.length > 0 ? sameGrade : on;
  let best = from[0] ?? usual;
  for (const k of from) if (rankOf(marks[k] ?? null) > rankOf(marks[best] ?? null)) best = k;
  return best;
}

/** チャンスで区間 s を鍛えて、おまかせで走るコースに、その区間があるか（チャンスの知らせに、そのコースで走ると書けるか）。 */
export function runsTrained(options: readonly RaceOption[], marks: readonly (Fit['mark'] | null)[], s: Section): boolean {
  const o = options[autoOptionFor(options, marks, s)];
  return o !== undefined && hasSection(o, s);
}

/** エサについて分かったこと: 使ったエサの順・好物と分かったもの・きらいと分かったもの。 */
export interface FoodKnowledge {
  history: Food[];
  loved: Set<Food>;
  disliked: Set<Food>;
}

/**
 * 走ったレースの記録から、エサについて分かったこと（画面の出走前の表示と、おまかせのエサが同じものを使う。前は画面にも同じ式があった。6回目のレビュー）。
 */
export function foodKnowledge(races: readonly Pick<RaceRecord, 'food' | 'clues'>[]): FoodKnowledge {
  const fed = races.flatMap((r) => (r.food ? [{ food: r.food, clues: r.clues }] : []));
  return {
    history: fed.map((r) => r.food),
    loved: new Set(fed.filter((r) => Boolean(r.clues?.loveSection) || r.clues?.liked === 'love').map((r) => r.food)),
    disliked: new Set(fed.filter((r) => r.clues?.liked === 'dislike').map((r) => r.food)),
  };
}

/** おまかせのエサが見る、走ったレースの記録。 */
type AutoRace = Pick<RaceRecord, 'food' | 'clues'> & Partial<Pick<RaceRecord, 'place'>>;

/**
 * おまかせのエサ: 版12からは、勝ったあとならお祝いケーキ（続けて勝っても、いつもケーキにはしない。D388）→ 好物と分かったもので続けすぎていないもの → いちばん長い区間に合うもの（きらいと分かったもの・続けすぎたものはさける）→ 前に使っていないもの（きらいと分かったものはさける）。
 * races は走ったレースの記録（エサと、エサへの反応の手がかり）。
 */
export function autoFood(races: readonly AutoRace[], option: RaceOption, rules = 1): Food {
  if (rules >= BIG_FOOD_RULES && races.at(-1)?.place === 1 && races.at(-1)?.food !== 'cake') return 'cake';
  const { history, loved, disliked } = foodKnowledge(races);
  const ok = (f: BaseFood): boolean => tailRun(history, f) < FOOD_STREAK_MAX && !disliked.has(f);
  let longest = option.course.segments[0]!;
  for (const g of option.course.segments) if (g.len > longest.len) longest = g;
  return (
    BASE_FOODS.find((f) => loved.has(f) && ok(f)) ??
    BASE_FOODS.find((f) => FOOD_SECTION[f] === longest.kind && ok(f)) ??
    BASE_FOODS.find((f) => tailRun(history, f) === 0 && !disliked.has(f)) ??
    BASE_FOODS.find((f) => !disliked.has(f)) ??
    BASE_FOODS[0]!
  );
}
