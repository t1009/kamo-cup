/**
 * 3枚の札の「勝ちやすさ」（D451。計算は src/core/duckwinrate.ts）を、いま画面に見えていることだけから出す。
 */
import { compareFits } from '../../core/duckfit.ts';
import type { Memo } from '../../core/duckmemo.ts';
import type { PlanCard } from '../../core/duckplan.ts';
import type { Career } from '../../core/duckrace.ts';
import { winBars } from '../../core/duckwinrate.ts';
import { isTold } from './luck-view.ts';

/** 札ごとの目盛り。札が1枚だけの日は、くらべるものがないので null。memo は、読みメモを見せる前（はじめの数戦）なら null（合い方を入れない）。 */
export function cardBars(c: Career, cards: readonly PlanCard[], memo: Memo | null): (number | null)[] {
  if (cards.length <= 1) return cards.map(() => null);
  const races = cards.map((card) => card.race);
  const fits = memo ? compareFits(races, memo) : [];
  return cards.map((card, at) => winBars(c, card, { fit: fits[at] ?? null, told: isTold(c, card) }));
}
