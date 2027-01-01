/**
 * 英語の文を組み立てるときの、小さな部品（trx.ts と trx-cast.ts で使う）。
 */

/** 「1番 ガー子」を「#1 ガー子」に。 */
export const who = (no: string, name: string): string => `#${no} ${name}`;
/** 英語の序数の語尾（1〜3着。ほかは th）。 */
const ORDINAL_SUFFIX: Partial<Record<number, string>> = { 1: 'st', 2: 'nd', 3: 'rd' };
/** 着順を英語の序数に（1st・2nd・3rd・4th）。 */
export const ordinal = (n: number): string => `${String(n)}${ORDINAL_SUFFIX[n] ?? 'th'}`;
