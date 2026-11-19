/**
 * ひとことを送る（D185）: 遊んだ人が、画面から運営に感想を送る。ベータの30人の声を、次に直すところを決める材料にする。
 * 送れるのは500字まで・1人1日5回まで。だれが書いたかは cookie の人の印だけで、名前や連絡先はとらない（書かないよう画面で頼む）。
 * 運営は管理の API（/api/admin/kamo/feedback）か scripts/kamo-feedback.ts で読む。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';

/** 1回に送れる長さと、1人が1日に送れる回数。 */
export const FEEDBACK_MAX = 500;
export const FEEDBACK_PER_DAY = 5;

/** 運営が読む1件。 */
export interface FeedbackRow {
  id: number;
  date: string;
  /** どの画面から送ったか（「卵」「レースの結果」など。画面が決めた短い名前）。 */
  screen: string;
  text: string;
  /** 送った人の印の頭（同じ人の声をまとめて読むため。全部は出さない）。 */
  who: string;
  created_at: string;
}

/**
 * ひとことを残す。
 * @param date 日本時間の今日
 */
export async function postFeedback(ctx: GameCtx, playerId: string, date: string, body: unknown): Promise<{ ok: true }> {
  const b = (body ?? {}) as { text?: unknown; screen?: unknown };
  const text = typeof b.text === 'string' ? b.text.replace(/\r\n?/g, '\n').trim() : '';
  if (!text) throw new GameError('ひとことを書いてください', 400);
  if (Array.from(text).length > FEEDBACK_MAX) throw new GameError(`${FEEDBACK_MAX}字までにしてください`, 400);
  const screen = typeof b.screen === 'string' ? b.screen.slice(0, 40) : '';
  const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_feedback WHERE player_id = ? AND date = ?', playerId, date);
  if (Number(n?.n ?? 0) >= FEEDBACK_PER_DAY) throw new GameError('今日はもう送れません。また明日どうぞ', 429);
  await ctx.db.run(
    'INSERT INTO kamo_feedback (player_id, date, screen, text, created_at) VALUES (?, ?, ?, ?, ?)',
    playerId,
    date,
    screen,
    text,
    new Date(ctx.now()).toISOString(),
  );
  return { ok: true };
}

/** 新しい順のひとこと（days 日ぶん、多くて500件）。 */
export async function listFeedback(ctx: GameCtx, today: string, days: number): Promise<FeedbackRow[]> {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - (Math.max(1, Math.min(90, days)) - 1) * 86400e3).toISOString().slice(0, 10);
  const rows = await ctx.db.all<FeedbackRow & { player_id: string }>(
    'SELECT id, date, screen, text, player_id, created_at FROM kamo_feedback WHERE date >= ? ORDER BY id DESC LIMIT 500',
    from,
  );
  return rows.map((r) => ({ id: Number(r.id), date: r.date, screen: r.screen, text: r.text, who: String(r.player_id).slice(0, 6), created_at: r.created_at }));
}
