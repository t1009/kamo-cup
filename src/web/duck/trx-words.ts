/**
 * 英語の文を組み立てるときの、小さな部品（trx.ts・trx-cast.ts と、着順や数を出す画面で使う）。
 */
import { lang } from './i18n.ts';

/** 「1番 ガー子」を「#1 ガー子」に。 */
export const who = (no: string, name: string): string => `#${no} ${name}`;
/** 英語の序数の語尾（1〜3着。ほかは th）。 */
const ORDINAL_SUFFIX: Partial<Record<number, string>> = { 1: 'st', 2: 'nd', 3: 'rd' };
/** 着順を英語の序数に（1st・2nd・3rd・4th）。 */
export const ordinal = (n: number): string => `${String(n)}${ORDINAL_SUFFIX[n] ?? 'th'}`;
/** 画面に出す着順の数（英語は序数。「finished 2.」と出ていた）。 */
export const placed = (place: number): string | number => (lang === 'en' ? ordinal(place) : place);
/** 英語の「1 races」「1 wins」を単数に（2.1 や 11 のうしろの1は、そのまま）。 */
export const singular = (text: string): string => text.replaceAll(/(?<![\d.])1 (race|win)s\b/g, '1 $1');
