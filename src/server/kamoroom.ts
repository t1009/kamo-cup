/**
 * リスナー参戦の部屋（D243）。持ち主の「Youtuberとか配信者が、このゲームの実況プレイしたい。と思わせるように」。
 * 配信者が部屋（合言葉6文字。その日だけ）を作り、リンクで入ったリスナーのカモが、配信者のレースの相手に先に出る。
 * リスナーのレースには、配信者のカモが先に出る。部屋はプレイヤーの番号だけで持ち、名前などは持たない。
 */
import type { GameCtx } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import { HTTP } from './http.ts';
import { ownerNickname } from '../core/duckrace.ts';
import { jstDate } from './kamo.ts';

/** 合言葉の長さと、使う字（まぎらわしい字を除く）。 */
const ROOM_CODE_LEN = 6;
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 新しい合言葉。 */
function newRoomCode(): string {
  const b = new Uint8Array(ROOM_CODE_LEN);
  crypto.getRandomValues(b);
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

/** 部屋に入ったリスナーの数。 */
async function memberCount(ctx: GameCtx, code: string): Promise<number> {
  const row = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_room_member WHERE code = ?', code);
  return Number(row?.n ?? 0);
}

/** 今日の自分の部屋（配信者として）。なければ null。 */
async function hostRoom(ctx: GameCtx, playerId: string): Promise<string | null> {
  const row = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_room WHERE host_player_id = ? AND date = ?', playerId, jstDate(ctx.now()));
  return row?.code ?? null;
}

/** 部屋を作る（その日は同じ合言葉を返す）。 */
export async function openRoom(ctx: GameCtx, playerId: string): Promise<{ code: string; members: number }> {
  const before = await hostRoom(ctx, playerId);
  if (before) return { code: before, members: await memberCount(ctx, before) };
  const today = jstDate(ctx.now());
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_room (code, host_player_id, date, created_at) VALUES (?, ?, ?, ?)',
    newRoomCode(),
    playerId,
    today,
    new Date(ctx.now()).toISOString(),
  );
  const code = await hostRoom(ctx, playerId);
  if (!code) throw new GameError('部屋を作れませんでした', HTTP.serverError);
  return { code, members: 0 };
}

/** 今日の部屋のようす: 配信者なら合言葉とリスナーの数、リスナーなら入っている部屋の配信者の呼び名。 */
export async function roomState(
  ctx: GameCtx,
  playerId: string,
): Promise<{ code: string | null; members: number; joined: { code: string; host: string } | null }> {
  const code = await hostRoom(ctx, playerId);
  const m = await ctx.db.get<{ code: string; host_player_id: string }>(
    'SELECT r.code, r.host_player_id FROM kamo_room_member m JOIN kamo_room r ON r.code = m.code WHERE m.player_id = ? AND m.date = ?',
    playerId,
    jstDate(ctx.now()),
  );
  return { code, members: code ? await memberCount(ctx, code) : 0, joined: m ? { code: m.code, host: ownerNickname(m.host_player_id) } : null };
}

/** 合言葉で部屋に入る（今日の部屋だけ。自分の部屋には入れない）。配信者の呼び名を返す。 */
export async function joinRoom(ctx: GameCtx, playerId: string, raw: unknown): Promise<{ host: string }> {
  const code = textOf(raw ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
  if (code.length !== ROOM_CODE_LEN) throw new GameError('合言葉は6文字です');
  const today = jstDate(ctx.now());
  const room = await ctx.db.get<{ host_player_id: string }>('SELECT host_player_id FROM kamo_room WHERE code = ? AND date = ?', code, today);
  if (!room) throw new GameError('部屋が見つからないか、もう閉じています', HTTP.notFound);
  if (room.host_player_id === playerId) throw new GameError('自分の部屋には入れません');
  await ctx.db.run(
    'INSERT OR REPLACE INTO kamo_room_member (player_id, date, code, joined_at) VALUES (?, ?, ?, ?)',
    playerId,
    today,
    code,
    new Date(ctx.now()).toISOString(),
  );
  return { host: ownerNickname(room.host_player_id) };
}

/**
 * 自動マッチングで先に出す、部屋の仲間（date の日）。配信者なら部屋のリスナー全員、リスナーなら配信者。
 * role は相手から見た札（listener: リスナーのカモ、streamer: 配信者のカモ）。
 */
export async function roomMates(ctx: GameCtx, playerId: string, date: string): Promise<{ playerId: string; role: 'listener' | 'streamer' }[]> {
  const host = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_room WHERE host_player_id = ? AND date = ?', playerId, date);
  if (host) {
    const rows = await ctx.db.all<{ player_id: string }>('SELECT player_id FROM kamo_room_member WHERE code = ? ORDER BY joined_at', host.code);
    return rows.map((r) => ({ playerId: r.player_id, role: 'listener' as const }));
  }
  const m = await ctx.db.get<{ host_player_id: string }>(
    'SELECT r.host_player_id FROM kamo_room_member m JOIN kamo_room r ON r.code = m.code WHERE m.player_id = ? AND m.date = ?',
    playerId,
    date,
  );
  return m ? [{ playerId: m.host_player_id, role: 'streamer' }] : [];
}
