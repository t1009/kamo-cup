/**
 * KAMO CUP（SG）の申し込みと昼の組（D215。持ち主の「KAMO CUP は G1 の上の SG。G1 を勝ったカモだけ」「10羽そろうたびに開催」「21時は必ず」）。
 * ここは表（kamo_sg_entry・kamo_sg）を読み書きするだけ。組を走らせるのは src/server/kamocup.ts。
 * - 申し込み: 組待ち（wait）→ 組が決まった（seated）→ 走った（done）。組待ちのあいだだけ取り消せる（行を消す）。
 * - 組待ちが10羽そろうたびに、古い順の10羽で昼の組を作り、10羽目の申し込みの15分後に発走する。
 * - 毎晩21時の組は、20時30分（出走表の締切）に組待ちの全員を座らせる（sg_id = 0。kamo_cup_night のほうに出走表がある）。
 * - 引退させたカモ・次の卵を割ったカモ（D213）の組待ちは、数える前に外す。組が決まったあとなら、走らせるときにその枠を空ける。
 */
import type { GameCtx } from './ctx.ts';
import { SG_SIZE, SG_START_DELAY_MIN } from '../core/duckcup.ts';
import { hashSeed, rng } from '../core/duckrace.ts';
import { DAY_MS, MINUTE_MS } from './time.ts';

/** 申し込みの状態（組待ち・組が決まった・走った）。 */
export type SgEntryState = 'wait' | 'seated' | 'done';

/** 申し込みの1行。 */
export interface SgEntry {
  id: number;
  playerId: string;
  eggNo: number;
  state: SgEntryState;
  /** 決まった組（kamo_sg の id。夜21時の組は NIGHT_SG_ID）。組待ちのあいだは null。 */
  sgId: number | null;
}

/** 昼の組の1行。 */
export interface DayCup {
  id: number;
  date: string;
  startAt: string;
  /** 枠順の player_id（1枠から）。 */
  seats: string[];
  state: 'open' | 'settling' | 'settled';
}

/** 夜21時の組の番号（kamo_sg の id は1から。夜の組は kamo_cup_night のほうにある）。 */
export const NIGHT_SG_ID = 0;
/** 昼の組を kamo_cup_heat に残すときの heat の番号の始まり（夜の組 0〜・ファイナルレース 100〜・おかわりの組 20000〜と重ならない）。 */
export const SG_HEAT_BASE = 30_000;
/** 10羽そろってから発走までの時間（ミリ秒）。 */
export const SG_START_DELAY_MS = SG_START_DELAY_MIN * MINUTE_MS;

/** その日の申し込みの締切（ミリ秒）: 昼の組が、その日のうち（0時の前）に発走できる最後の時刻。 */
export function sgEntryCloseAt(date: string): number {
  return Date.parse(`${date}T00:00:00+09:00`) + DAY_MS - SG_START_DELAY_MS;
}

/** DB の行を申し込みの形にする。 */
function toEntry(r: { id: number; player_id: string; egg_no: number; state: string; sg_id: number | null }): SgEntry {
  return {
    id: Number(r.id),
    playerId: r.player_id,
    eggNo: Number(r.egg_no),
    state: r.state === 'seated' ? 'seated' : r.state === 'done' ? 'done' : 'wait',
    sgId: r.sg_id === null ? null : Number(r.sg_id),
  };
}

/** 組待ちの申し込みから、もう出られないもの（引退した・次の卵を割った・G1 クラスにいない）を外す。 */
export async function purgeWaiting(ctx: GameCtx, date: string): Promise<void> {
  await ctx.db.run(
    `DELETE FROM kamo_sg_entry WHERE date = ? AND state = 'wait' AND (
       NOT EXISTS (SELECT 1 FROM kamo_season s WHERE s.player_id = kamo_sg_entry.player_id AND s.week = kamo_sg_entry.date AND s.egg_no = kamo_sg_entry.egg_no AND s.stage = 'kessho')
       OR EXISTS (SELECT 1 FROM kamo_run r WHERE r.player_id = kamo_sg_entry.player_id AND r.date = kamo_sg_entry.date AND r.egg_no = kamo_sg_entry.egg_no))`,
    date,
  );
}

/** 組待ちの申し込み（古い順）。 */
export async function waitingEntries(ctx: GameCtx, date: string): Promise<SgEntry[]> {
  const rows = await ctx.db.all<{ id: number; player_id: string; egg_no: number; state: string; sg_id: number | null }>(
    "SELECT id, player_id, egg_no, state, sg_id FROM kamo_sg_entry WHERE date = ? AND state = 'wait' ORDER BY id",
    date,
  );
  return rows.map(toEntry);
}

/** その卵の今の申し込み（組待ちか、組が決まって走る前のもの。なければ undefined）。 */
export async function liveEntry(ctx: GameCtx, playerId: string, date: string, eggNo: number): Promise<SgEntry | undefined> {
  const r = await ctx.db.get<{ id: number; player_id: string; egg_no: number; state: string; sg_id: number | null }>(
    "SELECT id, player_id, egg_no, state, sg_id FROM kamo_sg_entry WHERE player_id = ? AND date = ? AND egg_no = ? AND state IN ('wait', 'seated') ORDER BY id DESC LIMIT 1",
    playerId,
    date,
    eggNo,
  );
  return r ? toEntry(r) : undefined;
}

/** 組待ちに加える。 */
export async function addEntry(ctx: GameCtx, playerId: string, date: string, eggNo: number): Promise<void> {
  await ctx.db.run(
    "INSERT INTO kamo_sg_entry (date, player_id, egg_no, state, sg_id, created_at) VALUES (?, ?, ?, 'wait', NULL, ?)",
    date,
    playerId,
    eggNo,
    new Date(ctx.now()).toISOString(),
  );
}

/** 組待ちの申し込みを取り消す（組が決まったあとは取り消せない）。取り消せたら true。 */
export async function cancelEntry(ctx: GameCtx, playerId: string, date: string, eggNo: number): Promise<boolean> {
  const r = await ctx.db.run("DELETE FROM kamo_sg_entry WHERE player_id = ? AND date = ? AND egg_no = ? AND state = 'wait'", playerId, date, eggNo);
  return r.changes > 0;
}

/** 申し込みを、決まった組に座らせる（組待ちのものだけ）。 */
async function seatEntries(ctx: GameCtx, date: string, sgId: number, playerIds: readonly string[]): Promise<void> {
  if (!playerIds.length) return;
  await ctx.db.run(
    `UPDATE kamo_sg_entry SET state = 'seated', sg_id = ? WHERE date = ? AND state = 'wait' AND player_id IN (${playerIds.map(() => '?').join(', ')})`,
    sgId,
    date,
    ...playerIds,
  );
}

/** 夜21時の組に座らせる（20時30分に出走表を決めたとき）。 */
export async function seatNight(ctx: GameCtx, date: string, playerIds: readonly string[]): Promise<void> {
  await seatEntries(ctx, date, NIGHT_SG_ID, playerIds);
}

/** 組待ちが10羽そろっていれば、古い順の10羽で昼の組を作る（そろうたびに1つ。発走は今から15分後）。 */
export async function formDayCups(ctx: GameCtx, date: string): Promise<void> {
  await purgeWaiting(ctx, date);
  for (;;) {
    const waiting = await waitingEntries(ctx, date);
    if (waiting.length < SG_SIZE) return;
    const group = waiting.slice(0, SG_SIZE);
    // 枠順は申し込みの順にしない（組の番号から混ぜる。だれでも同じに再現できるが、結果の種は秘密の塩から）
    const seats = group.map((e) => e.playerId);
    const r = rng(hashSeed(`sg-lanes:${date}:${group[0]!.id}`));
    for (let i = seats.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    }
    const nowIso = new Date(ctx.now()).toISOString();
    const ins = await ctx.db.run(
      "INSERT INTO kamo_sg (date, start_at, seats, state, created_at) VALUES (?, ?, ?, 'open', ?)",
      date,
      new Date(ctx.now() + SG_START_DELAY_MS).toISOString(),
      JSON.stringify(seats),
      nowIso,
    );
    await seatEntries(ctx, date, ins.lastId, seats);
  }
}

/** DB の行を昼の組の形にする。 */
function toDayCup(r: { id: number; date: string; start_at: string; seats: string; state: string }): DayCup {
  return {
    id: Number(r.id),
    date: r.date,
    startAt: r.start_at,
    seats: JSON.parse(r.seats) as string[],
    state: r.state === 'settled' ? 'settled' : r.state === 'settling' ? 'settling' : 'open',
  };
}

/** 昼の組（なければ undefined）。 */
export async function dayCupOf(ctx: GameCtx, id: number): Promise<DayCup | undefined> {
  const r = await ctx.db.get<{ id: number; date: string; start_at: string; seats: string; state: string }>(
    'SELECT id, date, start_at, seats, state FROM kamo_sg WHERE id = ?',
    id,
  );
  return r ? toDayCup(r) : undefined;
}

/** 発走の時刻を過ぎて、まだ走らせていない昼の組。 */
export async function dueDayCups(ctx: GameCtx, date: string): Promise<DayCup[]> {
  const rows = await ctx.db.all<{ id: number; date: string; start_at: string; seats: string; state: string }>(
    "SELECT id, date, start_at, seats, state FROM kamo_sg WHERE date = ? AND state != 'settled' AND start_at <= ? ORDER BY id",
    date,
    new Date(ctx.now()).toISOString(),
  );
  return rows.map(toDayCup);
}

/** その組に座った申し込みの卵の番号（player_id → egg_no）。 */
export async function seatEggs(ctx: GameCtx, date: string, sgId: number): Promise<Map<string, number>> {
  const rows = await ctx.db.all<{ player_id: string; egg_no: number }>(
    "SELECT player_id, egg_no FROM kamo_sg_entry WHERE date = ? AND sg_id = ? AND state IN ('seated', 'done')",
    date,
    sgId,
  );
  return new Map(rows.map((r) => [r.player_id, Number(r.egg_no)]));
}

/** 組を走らせたあと、その組の申し込みを「走った」にする（また申し込めるようになる）。 */
export async function finishEntries(ctx: GameCtx, date: string, sgId: number): Promise<void> {
  await ctx.db.run("UPDATE kamo_sg_entry SET state = 'done' WHERE date = ? AND sg_id = ? AND state = 'seated'", date, sgId);
}

/** その日の昼の組（新しい順に limit 組まで。予想の画面。D217）。 */
export async function dayCupsOn(ctx: GameCtx, date: string, limit: number): Promise<DayCup[]> {
  const rows = await ctx.db.all<{ id: number; date: string; start_at: string; seats: string; state: string }>(
    'SELECT id, date, start_at, seats, state FROM kamo_sg WHERE date = ? ORDER BY id DESC LIMIT ?',
    date,
    limit,
  );
  return rows.map(toDayCup);
}
