/**
 * 作戦の、ふつうの言葉（競馬の言葉が分からない人向け）。出走前の作戦の札と、結果の画面の「着順のわけ」で使う。
 */
import type { Tactic } from '../../core/duckrace.ts';

export const TACTIC_PLAIN: Record<Tactic, string> = {
  oonige: 'はじめから飛ばす',
  nige: '先頭で逃げる',
  senko: '前の方で粘る',
  jizai: 'おまかせ',
  sashi: '後ろから追いこむ',
  oikomi: '最後方から一気',
};
