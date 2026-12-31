/**
 * 3枚の札の「勝ちやすさ」（D451。計算は src/core/duckwinrate.ts）を、いま画面に見えていることと、カモの力の平均（オッズと同じ）から出す。
 */
import { compareFits } from '../../core/duckfit.ts';
import type { Memo } from '../../core/duckmemo.ts';
import type { PlanCard } from '../../core/duckplan.ts';
import type { Career } from '../../core/duckrace.ts';
import { winBarsOf } from '../../core/duckwinrate.ts';
import { isTold } from './luck-view.ts';

/** 札ごとの目盛り。札が1枚だけの日は、くらべるものがないので null。memo は、読みメモを見せる前（はじめの数戦）なら null（合い方を入れない）。 */
export function cardBars(c: Career, cards: readonly PlanCard[], memo: Memo | null): (number | null)[] {
  if (cards.length <= 1) return cards.map(() => null);
  const races = cards.map((card) => card.race);
  const fits = memo ? compareFits(races, memo) : [];
  return winBarsOf(
    c,
    cards.map((card, at) => ({ plan: card.plan, hints: { fit: fits[at] ?? null, told: isTold(c, card) } })),
  );
}
