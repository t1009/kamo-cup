/**
 * 毎日の投稿の下書きの数字を集める（P2・D180）。運営の毎朝の投稿用で、管理の API と予告カードの絵が使う。
 * 前の日の数字（遊んだ人・まぼろしのカモ）を使う。
 */
import type { GameCtx } from './ctx.ts';
import { ALL_EGGS_FROM, goingOf } from '../core/duckrace.ts';
import { COUNTED_EGG_SQL } from './kamo.ts';
import { nextDate, weekEvent } from '../core/duckevent.ts';
import type { DailyPostData, DailyYesterday } from '../core/dailypost.ts';
import { DAY_MS, ISO_DATE_LEN } from './time.ts';

/** 前の日の日付。 */
function prevDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
}

/** 前の日の数字（だれも遊んでいなければ null）。 */
async function yesterdayOf(ctx: GameCtx, date: string): Promise<DailyYesterday | null> {
  const y = prevDate(date);
  const row = await ctx.db.get<{ players: number; mabo: number }>(
    // 遊んだ人は人で数える（1日に何羽でも育てられるので、同じ人の2羽目からは数えない。D213）
    `SELECT COUNT(DISTINCT player_id) AS players, SUM(CASE WHEN top_percent IS NOT NULL AND top_percent <= 1 THEN 1 ELSE 0 END) AS mabo FROM kamo_run WHERE date = ? AND ${COUNTED_EGG_SQL}`,
    y,
    ALL_EGGS_FROM,
  );
  const players = Number(row?.players ?? 0);
  return players === 0 ? null : { date: y, players, mabo: Number(row?.mabo ?? 0) };
}

/**
 * その日の投稿の下書きの数字。
 * @param url 遊ぶ入口（公開している URL）
 */
export async function dailyPostData(ctx: GameCtx, date: string, url: string): Promise<DailyPostData> {
  const ev = weekEvent(date);
  return { date, event: { name: ev.name, note: ev.note }, going: goingOf(date), yesterday: await yesterdayOf(ctx, date), url };
}

/** 下書きを作ってよい日か（今日・前の日・次の日だけ。先の日の数字は、まだない）。 */
export function dailyDateOk(date: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && (date === today || date === prevDate(today) || date === nextDate(today));
}
