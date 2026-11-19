/**
 * 今夜の予想レースの、pt で買う予想（D162）: 2連単とワイド。メインレース（21時）とファイナルレース（21時15分）に、それぞれ1枚ずつ。
 * 買うと TICKET_PRICE pt が減る（締切の前なら、組み合わせを変えても追加では減らない）。当たれば TICKET_PRICE × 倍率。
 * 倍率は src/core/ducktickets.ts（呼び水と払い戻しの割合）。同じ回線のまとまりからは、先に買った PER_NETWORK 人までを数える（1単勝の予想と同じ）。
 * 払い戻しは、財布を開いたときに足す（今夜の予想レースの的中と同じ）。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError } from './ctx.ts';
import { TICKET_KINDS, TICKET_PRICE, comboKey, ticketHits, ticketOdds, type TicketKind } from '../core/ducktickets.ts';
import { PER_NETWORK, jstDate } from './kamo.ts';
import { getMain } from './kamocup.ts';
import { getLastRace } from './kamolast.ts';
import { balance, credit } from './kamowallet.ts';
import { DAY_MS, ISO_DATE_LEN } from './time.ts';

export type TicketRace = 'main' | 'last';
const RACES: readonly TicketRace[] = ['main', 'last'];
/** 払い戻しを見に行く日数。 */
const SETTLE_DAYS = 14;

export interface TicketView {
  date: string;
  race: TicketRace;
  /** 頭数（枠は 1〜size）。 */
  size: number;
  /** 買える（出走表が決まっていて、締切の前）。 */
  open: boolean;
  closed: boolean;
  price: number;
  /** 種類ごとの、組み合わせの人数（comboKey → 人数）。 */
  counts: Record<TicketKind, Record<string, number>>;
  /** 自分が買った組み合わせ。 */
  mine: Partial<Record<TicketKind, { a: number; b: number }>>;
  /** 締切のあと: 1〜3着の枠と、自分の当たり・払い戻し。 */
  top3: number[] | null;
  results: Partial<Record<TicketKind, { hit: boolean; odds: number; payout: number }>>;
}

/** その夜のレースのようす（出走表の頭数・受付・締切・1〜3着）。 */
async function raceState(
  ctx: GameCtx,
  salt: string,
  playerId: string | null,
  race: TicketRace,
  date: string,
): Promise<{ size: number; open: boolean; closed: boolean; top3: number[] | null }> {
  if (race === 'main') {
    const v = await getMain(ctx, salt, playerId, date);
    return { size: v.counts.length, open: v.open, closed: v.closed, top3: v.top3 ?? null };
  }
  const v = await getLastRace(ctx, salt, playerId, date);
  return { size: v.counts.length, open: v.open, closed: v.closed, top3: v.top3 };
}

/** 組み合わせごとの人数（同じ回線のまとまりからは PER_NETWORK 人まで）。 */
async function countsOf(ctx: GameCtx, date: string, race: TicketRace): Promise<Record<TicketKind, Record<string, number>>> {
  const rows = await ctx.db.all<{ kind: string; a: number; b: number; n: number }>(
    `WITH c AS (SELECT kind, a, b, ROW_NUMBER() OVER (PARTITION BY kind, network_key ORDER BY created_at, player_id) AS rn FROM kamo_ticket WHERE date = ? AND race = ?)
     SELECT kind, a, b, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY kind, a, b`,
    date,
    race,
    PER_NETWORK,
  );
  const out: Record<TicketKind, Record<string, number>> = { exacta: {}, wide: {} };
  for (const r of rows) {
    const k = r.kind as TicketKind;
    if (!TICKET_KINDS.includes(k)) continue;
    const key = comboKey(k, Number(r.a), Number(r.b));
    out[k][key] = (out[k][key] ?? 0) + Number(r.n);
  }
  return out;
}

/** 今夜のそのレースの、pt で買う予想のようす。 */
export async function ticketView(ctx: GameCtx, salt: string, playerId: string | null, raw: unknown, date = jstDate(ctx.now())): Promise<TicketView> {
  const race = RACES.includes(raw as TicketRace) ? (raw as TicketRace) : 'main';
  const st = await raceState(ctx, salt, playerId, race, date);
  const counts = await countsOf(ctx, date, race);
  const mineRows = playerId
    ? await ctx.db.all<{ kind: string; a: number; b: number }>(
        'SELECT kind, a, b FROM kamo_ticket WHERE player_id = ? AND date = ? AND race = ?',
        playerId,
        date,
        race,
      )
    : [];
  const mine: TicketView['mine'] = {};
  for (const r of mineRows) if (TICKET_KINDS.includes(r.kind as TicketKind)) mine[r.kind as TicketKind] = { a: Number(r.a), b: Number(r.b) };
  const results: TicketView['results'] = {};
  if (st.closed && st.top3) {
    for (const k of TICKET_KINDS) {
      const m = mine[k];
      if (!m) continue;
      const odds = ticketOdds(k, counts[k], st.size, comboKey(k, m.a, m.b));
      const hit = ticketHits(k, st.top3, m.a, m.b);
      results[k] = { hit, odds, payout: hit ? Math.floor(TICKET_PRICE * odds) : 0 };
    }
  }
  return {
    date,
    race,
    size: st.size,
    open: st.open && !st.closed,
    closed: st.closed,
    price: TICKET_PRICE,
    counts,
    mine,
    top3: st.closed ? st.top3 : null,
    results,
  };
}

/** 買う（締切の前。1つのレースに種類ごと1枚。はじめて買うときだけ pt が減る。組み合わせは締切まで変えられる）。 */
export async function buyTicket(ctx: GameCtx, salt: string, who: Who, raw: unknown): Promise<TicketView> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const o = raw as { race?: unknown; kind?: unknown; a?: unknown; b?: unknown };
  const race = o.race as TicketRace;
  const kind = o.kind as TicketKind;
  if (!RACES.includes(race) || !TICKET_KINDS.includes(kind)) throw new GameError('予想の種類が読めません');
  const date = jstDate(ctx.now());
  const st = await raceState(ctx, salt, who.playerId, race, date);
  if (!st.open) throw new GameError('今夜の予想は、出走表が決まる20時30分からです');
  if (st.closed) throw new GameError('この予想は締め切りました');
  const a = Number(o.a);
  const b = Number(o.b);
  if (![a, b].every((x) => Number.isInteger(x) && x >= 1 && x <= st.size) || a === b) throw new GameError('枠の番号が読めません（ちがう2羽を選んでください）');
  const ref = `${date}:${race}:${kind}`;
  const had = await ctx.db.get('SELECT 1 AS x FROM kamo_ticket WHERE player_id = ? AND date = ? AND race = ? AND kind = ?', who.playerId, date, race, kind);
  if (!had) {
    if ((await balance(ctx, who.playerId)) < TICKET_PRICE) throw new GameError(`pt が足りません（1枚 ${TICKET_PRICE}pt）`);
    await credit(ctx, who.playerId, 'ticket', ref, -TICKET_PRICE, kind);
  }
  await ctx.db.run(
    `INSERT INTO kamo_ticket (player_id, date, race, kind, a, b, network_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id, date, race, kind) DO UPDATE SET a = excluded.a, b = excluded.b`,
    who.playerId,
    date,
    race,
    kind,
    a,
    b,
    who.networkKey,
    new Date(ctx.now()).toISOString(),
  );
  return ticketView(ctx, salt, who.playerId, race, date);
}

/** 払い戻し（財布を開いたとき。外れも0で記帳して、次から見に行かない）。 */
export async function settleTickets(ctx: GameCtx, salt: string, playerId: string, today: string): Promise<void> {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - SETTLE_DAYS * DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
  const rows = await ctx.db.all<{ date: string; race: string; kind: string }>(
    `SELECT t.date, t.race, t.kind FROM kamo_ticket t WHERE t.player_id = ? AND t.date >= ?
     AND NOT EXISTS (SELECT 1 FROM kamo_pt_log l WHERE l.player_id = t.player_id AND l.kind = 'ticketwin' AND l.ref = t.date || ':' || t.race || ':' || t.kind)`,
    playerId,
    from,
  );
  const seen = new Map<string, TicketView>();
  for (const r of rows) {
    const vk = `${r.date}:${r.race}`;
    let v = seen.get(vk);
    if (!v) {
      v = await ticketView(ctx, salt, playerId, r.race, r.date);
      seen.set(vk, v);
    }
    const res = v.results[r.kind as TicketKind];
    if (!v.closed || !v.top3 || !res) continue;
    await credit(ctx, playerId, 'ticketwin', `${r.date}:${r.race}:${r.kind}`, res.payout, res.hit ? `${r.kind}:${res.odds}` : null);
  }
}
