/**
 * リスナー参戦の部屋（D243）。持ち主の「Youtuberとか配信者が、このゲームの実況プレイしたい。と思わせるように」。
 * 配信者が部屋（合言葉6文字。その日だけ）を作り、リンクで入ったリスナーのカモが、配信者のレースの相手に先に出る。
 * リスナーのレースには、配信者のカモが先に出る。部屋はプレイヤーの番号だけで持ち、名前などは持たない。
 */
import type { GameCtx } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import { HTTP } from './http.ts';
import { ownerNickname, parimutuelOdds } from '../core/duckrace.ts';
import type { Who } from './ctx.ts';
import { credit } from './kamowallet.ts';
import { jstDate } from './kamo.ts';

/** 合言葉の長さと、使う字（まぎらわしい字を除く）。 */
const ROOM_CODE_LEN = 6;
// 配信の画面で読み上げたり写したりしやすいよう、まぎらわしい字（0・O・1・I・L・2・Z・5・S・8・B）を除く（D248）
const CODE_CHARS = '34679ACDEFGHJKMNPQRTUVWXY';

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
): Promise<{
  code: string | null;
  members: number;
  joined: { code: string; host: string } | null;
  predict: { raceNo: number; counts: Record<RoomChoice, number> } | null;
}> {
  const code = await hostRoom(ctx, playerId);
  const m = await ctx.db.get<{ code: string; host_player_id: string }>(
    'SELECT r.code, r.host_player_id FROM kamo_room_member m JOIN kamo_room r ON r.code = m.code WHERE m.player_id = ? AND m.date = ?',
    playerId,
    jstDate(ctx.now()),
  );
  return {
    code,
    members: code ? await memberCount(ctx, code) : 0,
    joined: m ? { code: m.code, host: ownerNickname(m.host_player_id) } : null,
    // みんなで予想（D244）の人数（配信者に見せる）
    predict: await hostVotes(ctx, playerId),
  };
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

// ---------------------------------------------------------------- みんなで予想（D244）

/** 予想の選びかた（勝つ・2〜3着・4着以下）。 */
export type RoomChoice = 'win' | 'top3' | 'out';
const ROOM_CHOICES: readonly RoomChoice[] = ['win', 'top3', 'out'];
/** 2〜3着の、いちばん後ろの着。 */
const TOP3_LAST = 3;
/** 当たりの払い戻しのもと（pt。倍率をかける。毎時の予想レースと同じ）。 */
const ROOM_PICK_BASE = 20;
/** 同じ回線のまとまりから数える人数（毎時の予想レースと同じ）。 */
const ROOM_PER_NETWORK = 3;
/** 精算で見る、さかのぼる日数。 */
const ROOM_SETTLE_DAYS = 3;
/** 倍率の計算で、予想1人を数える賭けの量（毎時の予想レースと同じ）。 */
const ROOM_STAKE = 100;
/** 1日のミリ秒。 */
const DAY_MS = 86_400_000;

/** 着から、当たりの選びかた。 */
export const roomChoiceOf = (place: number): RoomChoice => (place === 1 ? 'win' : place <= TOP3_LAST ? 'top3' : 'out');

/** 配信者の今日の卵の番号と、次に走るレースの番号（引退していれば null）。 */
async function hostNext(ctx: GameCtx, hostId: string, date: string): Promise<{ eggNo: number; raceNo: number } | null> {
  const row = await ctx.db.get<{ egg_no: number; turns: string; stage: string }>(
    'SELECT egg_no, turns, stage FROM kamo_season WHERE player_id = ? AND week = ?',
    hostId,
    date,
  );
  if (!row) return { eggNo: 0, raceNo: 0 };
  if (row.stage === 'retired') return null;
  return { eggNo: Number(row.egg_no), raceNo: (JSON.parse(row.turns) as unknown[]).length };
}

/** そのレースの選びかたごとの人数（同じ回線のまとまりからは ROOM_PER_NETWORK 人まで）。 */
async function roomCounts(ctx: GameCtx, code: string, eggNo: number, raceNo: number): Promise<Record<RoomChoice, number>> {
  const rows = await ctx.db.all<{ choice: string; n: number }>(
    'WITH c AS (SELECT choice, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY created_at, player_id) AS rn FROM kamo_room_pick WHERE code = ? AND egg_no = ? AND race_no = ?) SELECT choice, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY choice',
    code,
    eggNo,
    raceNo,
    ROOM_PER_NETWORK,
  );
  const out: Record<RoomChoice, number> = { win: 0, top3: 0, out: 0 };
  for (const r of rows) if ((ROOM_CHOICES as readonly string[]).includes(r.choice)) out[r.choice as RoomChoice] = Number(r.n);
  return out;
}

/** 今日入っている部屋（リスナーとして）。 */
async function memberRoom(ctx: GameCtx, playerId: string): Promise<{ code: string; hostId: string } | null> {
  const m = await ctx.db.get<{ code: string; host_player_id: string }>(
    'SELECT r.code, r.host_player_id FROM kamo_room_member m JOIN kamo_room r ON r.code = m.code WHERE m.player_id = ? AND m.date = ?',
    playerId,
    jstDate(ctx.now()),
  );
  return m ? { code: m.code, hostId: m.host_player_id } : null;
}

/** 配信者の次のレースの予想を受け取る（部屋のリスナーだけ。配信者が走るまでは出し直すと置きかわる）。 */
export async function placeRoomPick(ctx: GameCtx, who: Who, raw: unknown): Promise<void> {
  const choice = (raw as { choice?: unknown } | null)?.choice;
  if (typeof choice !== 'string' || !(ROOM_CHOICES as readonly string[]).includes(choice)) throw new GameError('予想が読めません');
  const room = await memberRoom(ctx, who.playerId);
  if (!room) throw new GameError('配信者の部屋に入っていません');
  const next = await hostNext(ctx, room.hostId, jstDate(ctx.now()));
  if (!next) throw new GameError('配信者のカモは引退しました。次の卵を待ちましょう');
  await ctx.db.run(
    `INSERT INTO kamo_room_pick (player_id, code, egg_no, race_no, choice, network_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id, code, egg_no, race_no) DO UPDATE SET choice = excluded.choice, created_at = excluded.created_at`,
    who.playerId,
    room.code,
    next.eggNo,
    next.raceNo,
    choice,
    who.networkKey,
    new Date(ctx.now()).toISOString(),
  );
}

/** 配信者のレースの着を残す（配信者が走ったとき。部屋がなければ何もしない）。予想の締め切りと精算に使う。 */
export async function recordRoomResult(ctx: GameCtx, hostId: string, date: string, eggNo: number, raceNo: number, place: number): Promise<void> {
  const room = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_room WHERE host_player_id = ? AND date = ?', hostId, date);
  if (!room) return;
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_room_result (code, egg_no, race_no, place, created_at) VALUES (?, ?, ?, ?, ?)',
    room.code,
    eggNo,
    raceNo,
    place,
    new Date(ctx.now()).toISOString(),
  );
}

/** みんなで予想の答え（D244）: 予想・着・当たりか・入った pt。 */
export interface RoomPickResult {
  raceNo: number;
  place: number;
  mine: RoomChoice;
  won: boolean;
  pt: number;
}

/** リスナーに見せる、次のレースの予想。 */
export interface RoomPickOpen {
  host: string;
  eggNo: number;
  raceNo: number;
  counts: Record<RoomChoice, number>;
  mine: RoomChoice | null;
}

/**
 * リスナーの「みんなで予想」の画面: 次のレース（予想できる）と、終わったレースの答え。終わったレースは、ここで精算する
 * （当たりは 20pt × 倍率。倍率は、その部屋のリスナーの予想の人数から。pt の記帳は同じレースに1回だけ）。
 */
export async function roomPredictView(ctx: GameCtx, playerId: string): Promise<{ open: RoomPickOpen | null; results: RoomPickResult[] }> {
  const room = await memberRoom(ctx, playerId);
  if (!room) return { open: null, results: [] };
  const since = new Date(ctx.now() - ROOM_SETTLE_DAYS * DAY_MS).toISOString();
  const done = await ctx.db.all<{ egg_no: number; race_no: number; choice: string; place: number }>(
    `SELECT p.egg_no, p.race_no, p.choice, r.place FROM kamo_room_pick p JOIN kamo_room_result r ON r.code = p.code AND r.egg_no = p.egg_no AND r.race_no = p.race_no
     WHERE p.player_id = ? AND p.code = ? AND p.created_at >= ? ORDER BY p.egg_no DESC, p.race_no DESC`,
    playerId,
    room.code,
    since,
  );
  const results: RoomPickResult[] = [];
  for (const d of done) {
    const mine = d.choice as RoomChoice;
    const counts = await roomCounts(ctx, room.code, Number(d.egg_no), Number(d.race_no));
    const odds = parimutuelOdds(ROOM_CHOICES.map((c) => counts[c] * ROOM_STAKE));
    const won = roomChoiceOf(Number(d.place)) === mine;
    const pt = won ? Math.floor(ROOM_PICK_BASE * odds[ROOM_CHOICES.indexOf(mine)]!) : 0;
    await credit(ctx, playerId, 'roompick', `${room.code}:${d.egg_no}:${d.race_no}`, pt, 'みんなで予想');
    results.push({ raceNo: Number(d.race_no), place: Number(d.place), mine, won, pt });
  }
  const next = await hostNext(ctx, room.hostId, jstDate(ctx.now()));
  if (!next) return { open: null, results };
  const counts = await roomCounts(ctx, room.code, next.eggNo, next.raceNo);
  const my = await ctx.db.get<{ choice: string }>(
    'SELECT choice FROM kamo_room_pick WHERE player_id = ? AND code = ? AND egg_no = ? AND race_no = ?',
    playerId,
    room.code,
    next.eggNo,
    next.raceNo,
  );
  return { open: { host: ownerNickname(room.hostId), ...next, counts, mine: (my?.choice as RoomChoice | undefined) ?? null }, results };
}

/** 配信者に見せる、次のレースの予想の人数（部屋がなければ null）。 */
export async function hostVotes(ctx: GameCtx, playerId: string): Promise<{ raceNo: number; counts: Record<RoomChoice, number> } | null> {
  const code = await hostRoom(ctx, playerId);
  if (!code) return null;
  const next = await hostNext(ctx, playerId, jstDate(ctx.now()));
  if (!next) return null;
  return { raceNo: next.raceNo, counts: await roomCounts(ctx, code, next.eggNo, next.raceNo) };
}
