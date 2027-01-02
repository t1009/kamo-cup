/**
 * KAMO CUP・KAMO DERBY で優勝したカモの見出し（引退カード・今週の画面）。
 * 毎晩21時の回と毎時の予想レースは D465 で外した。「2組」などの番号は、そのころに優勝したカモの記録を読むために残す。
 */
import { DERBY_CUP, DERBY_NAME } from './duckyoung.ts';

/** 優勝の見出し（引退カード・今週の画面）。heat はその組の番号（0 が本戦。1から先は、毎晩21時の回の2組・3組…の古い記録）。 */
export function cupWinHead(heat: number): string {
  if (heat === DERBY_CUP) return `${DERBY_NAME} 優勝`;
  return heat === 0 ? 'KAMO CUP 優勝' : `KAMO CUP ${heat + 1}組 優勝`;
}
