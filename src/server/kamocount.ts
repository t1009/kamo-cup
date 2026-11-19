/**
 * KAMO CUP の「どこでやめているか」を日ごとに数える（D099。宣伝のプラン P1）。
 * 画面が決まった名前の出来事を送り、サーバーは「その日にその出来事をした人の数」だけを足す（1人1日1回）。
 * 何を選んだか・どの画面を何秒見たかなどは残さない。1人1日1回を見分けるための端末の番号は、3日たったら消す。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { ISO_DATE_LEN } from './time.ts';
import { PERMILLE, PERMILLE_PER_PERCENT } from './numbers.ts';

/** 数える出来事（この順で、ひとつ前からどれだけ残ったかを見る）。 */
export const COUNT_EVENTS = [
  'open', // 画面を開いた
  'land', // シェアの着地ページを開いた
  'land_play', // 着地ページから「遊ぶ」を押した
  'hatch', // 卵を割った（遊び始めた）
  'race1', // 1レース目を走り終えた
  'race2', // 2レース目に出走した
  'retire', // 引退した（今日の卵）
  'share', // シェア・画像の保存・縦の画像・文のコピーのどれかを押した
  'again', // おかわりの卵を始めた
  'final_pick', // 今夜の予想レースを予想した
  'league_join', // 招待リンクからリーグに入った
  'duel_run', // 挑戦状に挑んだ（D107）
  'live_join', // いっせいレースに入った（D107）
] as const;
export type CountEvent = (typeof COUNT_EVENTS)[number];

/** 1人1日1回を見分ける記録を残す日数。 */
const SEEN_KEEP_DAYS = 3;
/** 管理の集計で一度に見られる日数の上限 */
const REPORT_DAYS_MAX = 60;

/** 日付（YYYY-MM-DD）から n 日前。 */
function daysBefore(date: string, n: number): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - n);
  return t.toISOString().slice(0, ISO_DATE_LEN);
}

/** 出来事を1つ数える（同じ人の同じ日の2回目からは数えない）。 */
export async function countEvent(ctx: GameCtx, playerId: string, date: string, raw: unknown): Promise<{ ok: true }> {
  const name = raw && typeof raw === 'object' ? (raw as { name?: unknown }).name : undefined;
  if (typeof name !== 'string' || !(COUNT_EVENTS as readonly string[]).includes(name)) throw new GameError('数えられない出来事です');
  const res = await ctx.db.run('INSERT OR IGNORE INTO kamo_count_seen (date, name, player_id) VALUES (?, ?, ?)', date, name, playerId);
  if (res.changes > 0) {
    await ctx.db.run('INSERT INTO kamo_count (date, name, n) VALUES (?, ?, 1) ON CONFLICT (date, name) DO UPDATE SET n = n + 1', date, name);
    // その日の最初の1件のときだけ、古い見分けの記録を消す（毎回は消さない）
    if (name === 'open') await ctx.db.run('DELETE FROM kamo_count_seen WHERE date < ?', daysBefore(date, SEEN_KEEP_DAYS));
  }
  return { ok: true };
}

/** 日ごとの人数と、ひとつ前の出来事から残った割合（管理用）。 */
export async function countReport(
  ctx: GameCtx,
  today: string,
  days: number,
): Promise<{ date: string; counts: Record<CountEvent, number>; rates: Record<string, number | null> }[]> {
  const span = Math.max(1, Math.min(REPORT_DAYS_MAX, Math.floor(days)));
  const from = daysBefore(today, span - 1);
  const rows = await ctx.db.all<{ date: string; name: string; n: number }>('SELECT date, name, n FROM kamo_count WHERE date >= ? ORDER BY date DESC', from);
  const out: { date: string; counts: Record<CountEvent, number>; rates: Record<string, number | null> }[] = [];
  for (let k = 0; k < span; k++) {
    const date = daysBefore(today, k);
    const counts = Object.fromEntries(COUNT_EVENTS.map((e) => [e, 0])) as Record<CountEvent, number>;
    for (const r of rows) if (r.date === date && r.name in counts) counts[r.name as CountEvent] = Number(r.n);
    const rate = (a: CountEvent, b: CountEvent) => (counts[a] > 0 ? Math.round((counts[b] / counts[a]) * PERMILLE) / PERMILLE_PER_PERCENT : null);
    out.push({
      date,
      counts,
      rates: {
        '着地→遊ぶ': rate('land', 'land_play'),
        '開いた→卵': rate('open', 'hatch'),
        '卵→1戦目': rate('hatch', 'race1'),
        '1戦目→2戦目': rate('race1', 'race2'),
        '卵→引退': rate('hatch', 'retire'),
        '引退→シェア': rate('retire', 'share'),
        '引退→おかわり': rate('retire', 'again'),
      },
    });
  }
  return out;
}
