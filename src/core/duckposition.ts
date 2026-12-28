/**
 * 作戦の位置どり（D319・D327）: 前半で作戦どおりの位置へ動き、直線で、ペースと持久力に合わせてゴールの位置へ動く（duckrace.ts から分けた。D435）。
 * 版31からの位置どりは duckside.ts。
 */
import type { Section } from './duckcourse.ts';
import { paceEnd, type Pace } from './duckpace.ts';
import type { Tactic } from './ducktactic.ts';

/** 基準の全長（m。版4まではどのコースもこの長さ。いまは、作戦の位置や末脚の長さを決めるもと）。 */
export const RACE_LEN = 300;

/** 最後の直線の始まり（距離の割合）。 */
export const STRETCH = 0.65;

/** 版7の作戦の位置（m。300m のコースで、前半の終わりに、みんなより前〈＋〉・後ろ〈−〉にいる距離。コースの長さに合わせてのびちぢみ）と、その位置まで動く前半の割合。 */
export const TACTIC_SHAPE = {
  lead: { oonige: 10, nige: 6, senko: 2.5, jizai: 0, sashi: -6, oikomi: -10 } as Record<Tactic, number>,
  rise: 0.25,
} as const;

/**
 * ペース配分（D327）: ハイペースのばては、持久力しだい。持久力が平均（mid）より1多いごとに、ばてが per だけ小さくなる（大きくなる）。小さくなるのは max まで。
 * どの作戦も、直線では持久力が平均より1多いごとに、ゴールで kick m（300m のコース）前に出る（同じ作戦どうしでも、ゴールに差がつく）。
 */
export const PACE_STAMINA = { mid: 5.5, per: 0.12, max: 0.6, kick: 1.5 } as const;

/**
 * 最後の区間の種類で変わる有利不利（D327。持ち主の「最後が土だったらこうとか、最後が空だと逆転しづらいとか」）。paceEnd に足す。
 * 陸（土）: 脚を使って差せる（前は残りにくく、後ろは前に出やすい）。空: 空では抜きにくい（前が残り、後ろは届きにくい）。水: 粘り比べ（持久力の差が kick 倍）。
 */
export const FINAL_ADJ: Record<Section, { front: number; back: number; kick: number }> = {
  run: { front: -0.4, back: -0.4, kick: 1 },
  fly: { front: 0.4, back: 0.4, kick: 1 },
  swim: { front: 0, back: 0, kick: 2 },
};

/** 版7の作戦の位置どり（m）。前半 rise までに作戦の位置へ動き、直線の入り口からゴールまでで 0 にもどる（D319）。 */
export function tacticOffset(tactic: Tactic | undefined, prog: number, lengthM: number): number {
  if (!tactic) return 0;
  const p = Math.min(1, Math.max(0, prog));
  const settled = p <= STRETCH ? 1 : (1 - p) / (1 - STRETCH);
  const shape = p < TACTIC_SHAPE.rise ? p / TACTIC_SHAPE.rise : settled;
  return TACTIC_SHAPE.lead[tactic] * shape * (lengthM / RACE_LEN);
}

/**
 * 版8の作戦の位置どり（m。D327）。前半は版7と同じ。直線では、ゴールで作戦の位置の paceEnd 倍になるように動く。
 * 前に行く作戦のハイペースのばては、持久力しだい（ペース配分）で、直線の後ろほど大きく出る（最後に沈む）。hold は、短い距離のハイペースで前が残る割合（版28。D425）。
 */
export function paceOffset(
  tactic: Tactic | undefined,
  prog: number,
  lengthM: number,
  pace: Pace,
  stamina: number,
  finalKind: Section = 'run',
  hold = 0,
): number {
  const scale = lengthM / RACE_LEN;
  const lead = (tactic ? TACTIC_SHAPE.lead[tactic] : 0) * scale;
  const p = Math.min(1, Math.max(0, prog));
  if (p < TACTIC_SHAPE.rise) return lead * (p / TACTIC_SHAPE.rise);
  if (p <= STRETCH) return lead;
  const u = (p - STRETCH) / (1 - STRETCH);
  const adj = FINAL_ADJ[finalKind];
  const kick = (stamina - PACE_STAMINA.mid) * PACE_STAMINA.kick * adj.kick * scale * u;
  if (lead === 0) return kick;
  const front = lead > 0;
  let end = paceEnd(pace, front, hold) + (front ? adj.front : adj.back);
  if (front && pace === 'high') {
    const help = Math.min(PACE_STAMINA.max, Math.max(-PACE_STAMINA.max, (stamina - PACE_STAMINA.mid) * PACE_STAMINA.per));
    end = end * (1 - help * (1 - hold));
  }
  // 前に行く作戦のばては、直線の後ろほど大きく（u の2乗）。後ろの伸びは、まっすぐ
  const w = front && end < 1 ? u * u : u;
  return lead * (1 + (end - 1) * w) + kick;
}
