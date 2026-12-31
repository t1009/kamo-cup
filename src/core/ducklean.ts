/**
 * 性格の向き（前が合うか・後ろが合うか）を、走らせて読む（決まりの版31。D435）。
 * 手がかりは画面に出たものだけ: 結果の「着順のわけ」の、走ったところが性格に合ったか（確か）と、実況や練習で見えた性格（1つだけなら見こみ）。
 */
import type { Course } from './duckcourse.ts';
import type { Pace } from './duckpace.ts';
import type { Quirk } from './duckquirk.ts';
import { fitOf, leanOf, paceOfFronts, payOf, SIDES, sideOf, type PaceLine, type Side } from './duckside.ts';
import type { Tactic } from './ducktactic.ts';

/** 合う（1）・どちらでもない（0）・合わない（-1）。 */
export type Suit = 1 | 0 | -1;
/** 走ってみて分かった、走ったところと、それが性格に合ったか（Clues に残す）。 */
export interface SideClue {
  side: Side;
  suits: Suit;
}
/** 符号だけにする。 */
const sign = (x: number): Suit => (x === 0 ? 0 : (Math.sign(x) as Suit));

/** 走った作戦が、性格に合ったか（まんなかを走ったレースでは分からないので undefined）。 */
export function sideClue(ability: { quirk: Quirk; quirk2?: Quirk }, ran: Tactic | undefined): SideClue | undefined {
  const side = sideOf(ran);
  return side === 'middle' ? undefined : { side, suits: sign(fitOf(leanOf([ability.quirk, ability.quirk2]), side)) };
}

/** 手がかりのうち、性格の向きを読むのに使うもの（duckmemo.ts の Clues の一部）。 */
interface Seen {
  ran?: SideClue;
  traits?: Quirk[];
}
/** 性格は1羽に2つ。 */
const QUIRKS_PER_DUCK = 2;
/** いままでに分かった性格の向き: 1 は前が合う・-1 は後ろが合う・0 はどちらも同じ・null はまだ分からない。 */
export function leanSeen(history: readonly Seen[]): Suit | null {
  const sure = history.findLast((h) => h.ran !== undefined)?.ran;
  if (sure) return sure.side === 'front' ? sure.suits : sign(-sure.suits);
  const quirks = [...new Set(history.flatMap((h) => h.traits ?? []))];
  const lean = sign(leanOf(quirks));
  return lean === 0 && quirks.length < QUIRKS_PER_DUCK ? null : lean;
}

/** 性格の向きを、前か後ろを走らせて確かめたか（まだなら、見えた性格からの見こみ）。 */
export const leanSure = (history: readonly Seen[]): boolean => history.some((h) => h.ran !== undefined);

/** 作戦の見立て: いちばんよい走るところとの、ゴールでの差（m）が good 以内なら合った、bad 以上なら合わなかった。 */
export const GAP = { good: 0.5, bad: 3 } as const;
/** 走ったレースの、走るところの損得を決めるもの。 */
interface SideRace {
  ran: Tactic;
  pace: Pace;
  ability: { quirk: Quirk; quirk2?: Quirk };
  course: Course;
  lengthM: number;
}
/** 走るところごとの、ゴールでの差（m）。 */
function paysOf({ pace, ability, course, lengthM }: SideRace): { side: Side; pay: number }[] {
  const at = { pace, lean: leanOf([ability.quirk, ability.quirk2]), lengthM, last: course.segments.at(-1)!.kind };
  return SIDES.map((side) => ({ side, pay: payOf({ ...at, side }) }));
}
/** 走るところの選び方を見るのに使うもの。fronts は前へ行ったカモの数（自分もふくむ）、line はペースの境目。 */
export interface SidePick extends SideRace {
  fronts: number;
  line: PaceLine;
}
/** 走るところの選び方の見立て（D450）。 */
export interface SideChoice {
  /** いちばん前でゴールできたところ。 */
  side: Side;
  /** そこが、性格に合うところか。 */
  suits: boolean;
  /** そこへ行くと、ゴールでどれだけ前か（m）。 */
  gain: number;
  /** 前へ行っていたら、走ったところよりどれだけ前か（m。損ならマイナス）。 */
  frontGain: number;
  /** ペースが運でずれた日に、本当のペースで見た、いちばんよいところとの差（m）。ずれなかった日は 0。 */
  slipLoss: number;
}
/** 走る前に分かったこと（前へ行くカモの数からのペース）でくらべる。自分が前を出入りすると、ペースも変わる。 */
export function sideChoice(run: SidePick): SideChoice {
  const ran = sideOf(run.ran);
  const rivals = run.fronts - Number(ran === 'front');
  const pays = SIDES.map((side) => {
    const pace = paceOfFronts(rivals + Number(side === 'front'), run.line);
    return paysOf({ ...run, pace }).find((x) => x.side === side)!;
  });
  const payAt = (side: Side): number => pays.find((x) => x.side === side)!.pay;
  const top = Math.max(...pays.map((x) => x.pay));
  const { side } = pays.find((x) => x.pay === top)!;
  const suits = fitOf(leanOf([run.ability.quirk, run.ability.quirk2]), side) > 0;
  const slipped = run.pace !== paceOfFronts(run.fronts, run.line);
  return { side, suits, gain: top - payAt(ran), frontGain: payAt('front') - payAt(ran), slipLoss: slipped ? gapOf(run) : 0 };
}

/** 走ったところと、いちばんよいところの、ゴールでの差（m）。 */
function gapOf(run: SideRace): number {
  const pays = paysOf(run);
  return Math.max(...pays.map((x) => x.pay)) - pays.find((x) => x.side === sideOf(run.ran))!.pay;
}

/** 走ったところが、ペースと性格に合ったか（結果の「作戦とペース」の行）。suits は性格に合ったか（まんなかなら undefined）。 */
export function sideLevel(run: SideRace): {
  level: 'good' | 'mid' | 'bad';
  suits?: Suit;
} {
  const { ran, pace, ability } = run;
  const side = sideOf(ran);
  const suits = sideClue(ability, ran)?.suits;
  const gap = gapOf(run);
  const more = suits === undefined ? {} : { suits };
  if (gap <= GAP.good) return { level: side === 'middle' ? 'mid' : 'good', ...more };
  // まんなかは損もしない。平均ペースなら、性格に合わないときだけ「合わなかった」と言う
  const blame = side !== 'middle' && (pace !== 'mid' || suits === -1);
  return { level: blame && gap >= GAP.bad ? 'bad' : 'mid', ...more };
}
