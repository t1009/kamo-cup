/**
 * 作戦の読み合い（決まりの版31。D435。持ち主の「作戦の読み合い」「性格で前につけるか、後ろを責めるかになるかな」）。
 * 走るところは、前・まんなか・後ろの3つ。前にいる相手が少なければ前が残り、多ければ前がばてて後ろが届く。
 * そのうえ、カモの性格で合うところがちがう。相手の並び（出走表）と、読みとった性格の両方を見て決める。
 * 数はシミュレーションで決めた（docs/sample/d435）。duckrace.ts から読むので、ここからは読み込まない。
 */
import type { Section } from './duckcourse.ts';
import type { Pace } from './duckpace.ts';
import { FIELD_RULES } from './duckrules.ts';
import { FINAL_ADJ, PACE_STAMINA, RACE_LEN, STRETCH, TACTIC_SHAPE } from './duckposition.ts';
import type { Quirk } from './duckquirk.ts';
import { isCloser, isFront, type Tactic } from './ducktactic.ts';

/** 走るところ: 前・まんなか・後ろ。 */
export type Side = 'front' | 'middle' | 'back';
/** 走るところの、すべて（画面に並べる順）。 */
export const SIDES: readonly Side[] = ['front', 'middle', 'back'];
/** その作戦で走るところ。 */
export function sideOf(t: Tactic | undefined): Side {
  if (isFront(t)) return 'front';
  return isCloser(t) ? 'back' : 'middle';
}

/** 性格の向き: 1 は前が合う、-1 は後ろが合う。書いていない性格は、どちらでもない。 */
const QUIRK_LEAN: Readonly<Partial<Record<Quirk, 1 | -1>>> = {
  ochoshi: 1,
  medachi: 1,
  makezugirai: 1,
  oikomi: -1,
  nonbiri: -1,
  kowagari: -1,
  nebosuke: -1,
};
/** 性格2つの向きの足し算（-2〜+2。＋は前が合う）。 */
export const leanOf = (quirks: readonly (Quirk | undefined)[]): number => quirks.reduce((sum, q) => sum + (q ? (QUIRK_LEAN[q] ?? 0) : 0), 0);
/** 性格が、走るところにどれだけ合うか（-2〜+2。まんなかはいつも 0）。 */
export function fitOf(lean: number, side: Side): number {
  if (side === 'middle' || lean === 0) return 0;
  return side === 'front' ? lean : -lean;
}

/** CPU の作戦の選ばれやすさ（版31）。前へ行くカモが、版4より少し多い（前が 0〜1羽・2羽・3羽からのレースが、どれもよく出るように）。 */
export const CPU_SIDE_WEIGHT: Record<Tactic, number> = { oonige: 1, nige: 2.5, senko: 2.5, jizai: 6, sashi: 5.5, oikomi: 4.5 };

/** ペースの境目: 前にいるカモ（自分もふくむ）が slowMax 羽までならスロー、highMin 羽からハイ。 */
export interface PaceLine {
  slowMax: number;
  highMin: number;
}
const USUAL_LINE: PaceLine = { slowMax: 1, highMin: 3 };
/** 羽数の多いレースの境目（版32。同じ境目のままだと、10羽ではハイばかりになる）。 */
const WIDE_LINE: PaceLine = { slowMax: 2, highMin: 4 };
/** 羽数が多いとみる、いちばん少ない羽数。 */
const WIDE_FROM = 10;
/** そのレースの、ペースの境目。 */
export const paceLine = (rules: number, runners: number): PaceLine => (rules >= FIELD_RULES && runners >= WIDE_FROM ? WIDE_LINE : USUAL_LINE);
/** ペースが境目から1段ずれる割合（半分は遅いほう、半分は速いほう）。 */
const PACE_SLIP = 0.15;
/** ペースの、遅い順。 */
const PACES: readonly Pace[] = ['slow', 'mid', 'high'];
/** 前にいるカモの数からの、運を入れないペース。 */
export function paceOfFronts(fronts: number, line: PaceLine): Pace {
  if (fronts <= line.slowMax) return 'slow';
  return fronts >= line.highMin ? 'high' : 'mid';
}
/** レースのペース。luck は 0 以上 1 未満の運。 */
export function paceBy(fronts: number, luck: number, line: PaceLine): Pace {
  const usual = PACES.indexOf(paceOfFronts(fronts, line));
  const half = PACE_SLIP / 2;
  const shift = Number(luck > 1 - half) - Number(luck < half);
  return PACES[Math.min(PACES.length - 1, Math.max(0, usual + shift))]!;
}

/** ペースごとの、ゴールで前に出る（＋）・下がる（−）距離（m）。 */
const PAY: Record<Pace, Record<Side, number>> = {
  slow: { front: 2, middle: 0, back: -1.5 },
  mid: { front: 1, middle: 0, back: 0.5 },
  high: { front: -1.5, middle: 0, back: 2.5 },
};
/** 性格が1つ合うごとに、前に出る距離（m）。 */
const FIT_M = 3;
/** 長いコースの後ろの得: from m をこえると、per m ごとに 1m（max m まで）。前は、同じだけ損。 */
const LONG = { from: 160, per: 80, max: 1.5 } as const;
/** 後ろが少し得をする長さのコースか。 */
export const favorsBack = (lengthM: number): boolean => lengthM > LONG.from;
/** 最後の区間が陸なら後ろが、空なら前が得をする距離（m）。水は、どちらでもない。 */
const LAST_M: Record<Section, number> = { run: 0.4, swim: 0, fly: -0.4 };
/** 後ろの得を、走るところの向きにする（前は逆・まんなかは 0）。 */
const BACKWARD: Record<Side, number> = { front: -1, middle: 0, back: 1 };

/** ゴールでの差を決めるもの。 */
export interface SideRun {
  pace: Pace;
  side: Side;
  /** 性格の向き（leanOf）。 */
  lean: number;
  /** コースの全長（m）。 */
  lengthM: number;
  /** 最後の区間。 */
  last: Section;
}
/** ゴールで、走るところと性格の分だけ前に出る（＋）・下がる（−）距離（m）。 */
export function payOf({ pace, side, lean, lengthM, last }: SideRun): number {
  const long = Math.min(LONG.max, Math.max(0, (lengthM - LONG.from) / LONG.per));
  return PAY[pace][side] + FIT_M * fitOf(lean, side) + BACKWARD[side] * (long + LAST_M[last]);
}

/** 作戦を守る見込み: ふつうは base ＋ 賢さ×perWits。合わないところを走らせると、1つごとに balk 下がる。 */
const KEEP = { base: 0.95, perWits: 0.05, balk: 0.1 } as const;
/** 作戦を守る見込み（0〜1）。fit は fitOf。 */
export const keepOf = (wits: number, fit: number): number => Math.min(1, Math.max(0, KEEP.base + KEEP.perWits * wits + KEEP.balk * Math.min(0, fit)));

/** 直線の持久力の効き方の倍率（どの距離でも同じ。版30までは距離に比例していたので、短いコースではそれより強く、200m からは弱い）。 */
const STAMINA_SHARE = 0.6;
/** 位置どりを決めるもの。 */
export interface SideMove {
  tactic: Tactic | undefined;
  /** 進み具合（0〜1）。 */
  prog: number;
  /** コースの全長（m）。 */
  raceLen: number;
  stamina: number;
  last: Section;
  /** ゴールでの差（m。payOf）。 */
  end: number;
}
/** みんなの平均より、どれだけ前（＋）・後ろ（−）を走るか（m）。前半は作戦の位置へ、直線ではゴールの差へ動く。 */
export function sideOffset({ tactic, prog, raceLen, stamina, last, end }: SideMove): number {
  const lead = (tactic ? TACTIC_SHAPE.lead[tactic] : 0) * (raceLen / RACE_LEN);
  const p = Math.min(1, Math.max(0, prog));
  if (p < TACTIC_SHAPE.rise) return lead * (p / TACTIC_SHAPE.rise);
  if (p <= STRETCH) return lead;
  const q = (p - STRETCH) / (1 - STRETCH);
  // 前から下がるときは、直線の後ろほど大きく（最後に沈む）。後ろの伸びは、まっすぐ
  const move = end < lead && lead > 0 ? q * q : q;
  const kick = (stamina - PACE_STAMINA.mid) * PACE_STAMINA.kick * FINAL_ADJ[last].kick * STAMINA_SHARE * q;
  return lead + (end - lead) * move + kick;
}
