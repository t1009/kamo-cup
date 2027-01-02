/**
 * 時間の長さと日付の文字列の位置をまとめる。サーバーの各所で使う「1日のミリ秒」などを1か所で決める。
 */

/** 1秒のミリ秒 */
export const SECOND_MS = 1000;
/** 1分の秒数 */
export const MINUTE_SECONDS = 60;
/** 1時間の分数 */
export const HOUR_MINUTES = 60;
/** 1分のミリ秒 */
export const MINUTE_MS = 60_000;
/** 1時間のミリ秒 */
export const HOUR_MS = 3600e3;
/** 1日の時間数 */
export const DAY_HOURS = 24;
/** 1日のミリ秒 */
export const DAY_MS = 86_400e3;
/** 日本時間と UTC の差（時間） */
export const JST_OFFSET_HOURS = 9;
/** 日本時間と UTC の差（ミリ秒） */
export const JST_OFFSET_MS = JST_OFFSET_HOURS * HOUR_MS;
/** ISO の日時の文字列のうち、日付（YYYY-MM-DD）の長さ（字） */
export const ISO_DATE_LEN = 10;
/** 前の日の日付。 */
export const dayBefore = (date: string): string => new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
/** 日付（YYYY-MM-DD）の文字列で、月が始まる位置 */
export const DATE_MONTH_START = 5;
/** 日付（YYYY-MM-DD）の文字列で、月が終わる位置（この位置は含まない） */
export const DATE_MONTH_END = 7;
/** 日付（YYYY-MM-DD）の文字列で、日が始まる位置 */
export const DATE_DAY_START = 8;
