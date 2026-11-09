/**
 * 時刻のきまり（日本時間の21時締切、霧、季節）。
 * 保存は UTC の ISO 文字列、計算はミリ秒で行う。
 */

/** 日本時間と UTC の差（ミリ秒）。日本は夏時間がないので固定でよい。 */
export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** 締切の時刻（日本時間の21時）。 */
export const CLOSE_HOUR_JST = 21;
/** 霧が出るのは締切の何ミリ秒前か。 */
export const FOG_BEFORE_MS = 60 * 60 * 1000;
/** 1季節の日数。 */
export const SEASON_DAYS = 28;
/** 季節の数え始め（日本時間の日付）。 */
export const SEASON_EPOCH_JST = '2026-11-02';

/** 日本時間の日付文字列（YYYY-MM-DD）を返す。 */
export function jstDate(ms: number): string {
  return new Date(ms + JST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 日本時間の曜日（0=日曜〜6=土曜）。 */
export function jstWeekday(dateJst: string): number {
  return new Date(`${dateJst}T00:00:00Z`).getUTCDay();
}

/** 日本時間の日付に日数を足す。 */
export function addDays(dateJst: string, days: number): string {
  return new Date(Date.parse(`${dateJst}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** その日付（日本時間）の締切時刻（21時）を UTC ミリ秒で返す。 */
export function closeAtFor(dateJst: string): number {
  return Date.parse(`${dateJst}T${String(CLOSE_HOUR_JST).padStart(2, '0')}:00:00+09:00`);
}

/**
 * ある時刻に「受付中」であるべきお題の締切日（日本時間）を返す。
 * 21時より前ならその日、21時以降なら翌日。
 */
export function currentCloseDate(nowMs: number): string {
  const today = jstDate(nowMs);
  return nowMs < closeAtFor(today) ? today : addDays(today, 1);
}

/** 季節の番号（1始まり）。 */
export function seasonOf(dateJst: string): number {
  const days = Math.floor((Date.parse(`${dateJst}T00:00:00Z`) - Date.parse(`${SEASON_EPOCH_JST}T00:00:00Z`)) / DAY_MS);
  return Math.floor(days / SEASON_DAYS) + 1;
}

/** 締切までの残り時間を「3:12:45」の形にする。 */
export function formatRemain(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
