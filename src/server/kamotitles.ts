/**
 * プレイヤーの称号（D165）: 記録から数を数えて（titleStats）、取った称号を決める（src/core/ducktitles.ts）。
 * 選んだ称号と、知らせた称号は kamo_title に残す。取った称号そのものは残さず、毎回記録から数える（記録が正しければ称号も正しい）。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { LAST_RACE_TITLE, type Career } from '../core/duckrace.ts';
import { TITLES, TITLE_GROUP_LABEL, earnedTitles, longestStreak, titleById, type TitleGroup, type TitleStats } from '../core/ducktitles.ts';

/** 記録から、称号を決めるための数を数える。 */
export async function titleStats(ctx: GameCtx, playerId: string): Promise<TitleStats> {
  const s: TitleStats = {
    hits: 0, longHits: 0, hugeHits: 0, favHits: 0, soloHits: 0, exactaHits: 0, wideHits: 0, betStreak: 0, hitStreak: 0, bets: 0, recovery: 0,
    raised: 0, wins: 0, reachedL: 0, gradedWins: 0, g1Runs: 0, g1Wins: 0, cupWins: 0, finalWins: 0, top1: 0, read3: 0, nohint: 0, mishori: 0, maxGen: 1,
    rainWins: 0, heavyWins: 0, partnerRuns: 0, cider: 0, premium: 0, cake: 0, dayStreak: 0,
    duelWins: 0, duelDefends: 0, liveWins: 0, versusWins: 0, invites: 0, seen: 0,
  };
  // 育成: 引退の記録（戦績の並びと、引退したときのカモ）
  const runs = await ctx.db.all<{ strip: string; end_reason: string; top_percent: number | null; read_hits: number; nohint: number; gen: number; duck: string | null }>(
    'SELECT strip, end_reason, top_percent, read_hits, nohint, gen, duck FROM kamo_run WHERE player_id = ?', playerId);
  s.raised = runs.length;
  for (const r of runs) {
    const strip = JSON.parse(r.strip) as Array<{ stage: string; place: number; title?: number }>;
    s.wins += strip.filter((x) => x.place === 1).length;
    if (strip.some((x) => x.stage !== 'maiden') || r.end_reason === 'kanso') s.reachedL++;
    s.gradedWins += strip.filter((x) => (x.stage === 'junkessho' || x.stage === 'g2') && x.place === 1).length;
    if (strip.some((x) => x.stage === 'kessho')) s.g1Runs++;
    s.g1Wins += strip.filter((x) => x.stage === 'kessho' && x.place === 1).length;
    s.finalWins += strip.filter((x) => x.title === LAST_RACE_TITLE && x.place === 1).length;
    if (r.top_percent !== null && Number(r.top_percent) <= 1) s.top1++;
    if (Number(r.read_hits) === 3) s.read3++;
    if (Number(r.nohint) === 1) s.nohint++;
    if (r.end_reason === 'mishori') s.mishori++;
    s.maxGen = Math.max(s.maxGen, Number(r.gen) || 1);
    if (!r.duck) continue;
    for (const x of (JSON.parse(r.duck) as Career).races) {
      if (x.cup === 0 && x.stage === 'kessho' && x.place === 1) s.cupWins++;
      if (x.weather === 'ame' && x.place === 1) s.rainWins++;
      if (x.going === 'omo' && x.place === 1) s.heavyWins++;
      if (x.partner) s.partnerRuns++;
      if (x.food === 'cider') s.cider++;
      if (x.food === 'cake') s.cake++;
      if (x.food === 'gochiso' || x.food === 'protein') s.premium++;
    }
  }
  s.dayStreak = longestStreak((await ctx.db.all<{ date: string }>('SELECT date FROM kamo_day WHERE player_id = ?', playerId)).map((d) => d.date));
  // 予想: 払い戻しの帳面（単勝は 100pt × 倍率。外れは 0 で記帳）と、予想の記録
  const paid = await ctx.db.all<{ kind: string; ref: string; amount: number; note: string | null }>(
    "SELECT kind, ref, amount, note FROM kamo_pt_log WHERE player_id = ? AND kind IN ('final', 'last', 'ticketwin')", playerId);
  const hitDates: string[] = [];
  let payout = 0;
  for (const p of paid) {
    const amount = Number(p.amount);
    payout += amount;
    if (amount <= 0) continue;
    if (p.kind === 'ticketwin') {
      if (p.ref.endsWith(':exacta')) s.exactaHits++;
      if (p.ref.endsWith(':wide')) s.wideHits++;
      continue;
    }
    const odds = amount / 100;
    s.hits++;
    hitDates.push(p.ref);
    if (odds >= 10) s.longHits++;
    if (odds >= 30) s.hugeHits++;
    if (odds < 3) s.favHits++;
    // 当てたのが自分だけ（同じ夜、同じ枠に予想した人が自分ひとり）
    const table = p.kind === 'final' ? 'kamo_bet' : 'kamo_last_bet';
    const n = await ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE date = ? AND lane = ?`, p.ref, Number(p.note));
    if (Number(n?.n ?? 0) === 1) s.soloHits++;
  }
  const betDates = (await ctx.db.all<{ date: string }>('SELECT date FROM kamo_bet WHERE player_id = ? UNION ALL SELECT date FROM kamo_last_bet WHERE player_id = ?', playerId, playerId)).map((d) => d.date);
  const tickets = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_ticket WHERE player_id = ?', playerId);
  s.bets = betDates.length + Number(tickets?.n ?? 0);
  s.recovery = s.bets ? Math.round((payout / (s.bets * 100)) * 100) : 0;
  s.betStreak = longestStreak(betDates);
  s.hitStreak = longestStreak(hitDates);
  // 対戦
  const duel = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_duel_try WHERE player_id = ? AND place < owner_place', playerId);
  s.duelWins = Number(duel?.n ?? 0);
  const defend = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_duel_try t JOIN kamo_duel d ON d.code = t.code WHERE d.player_id = ? AND t.owner_place < t.place', playerId);
  s.duelDefends = Number(defend?.n ?? 0);
  const live = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_pt_log WHERE player_id = ? AND kind = 'live' AND note LIKE '%1着'", playerId);
  s.liveWins = Number(live?.n ?? 0);
  const vs = await ctx.db.get<{ n: number | null }>('SELECT SUM(wins) AS n FROM kamo_versus WHERE player_id = ?', playerId);
  s.versusWins = Number(vs?.n ?? 0);
  // みんな
  const inv = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_invite WHERE sharer_id = ? AND status IN ('paid', 'capped')", playerId);
  s.invites = Number(inv?.n ?? 0);
  const seen = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_seen WHERE player_id = ?', playerId);
  s.seen = Number(seen?.n ?? 0);
  return s;
}

/** 称号の一覧（取ったもの・まだのもの。伏せた称号は、取るまで名前と取り方を出さない）。 */
export interface TitlesView {
  titles: Array<{ id: string; name: string; group: TitleGroup; groupLabel: string; note: string; earned: boolean }>;
  earned: number;
  total: number;
  /** 選んでいる称号（なければ null）。 */
  pick: string | null;
  /** まだ知らせていない、新しく取った称号。 */
  fresh: string[];
}

async function stateOf(ctx: GameCtx, playerId: string): Promise<{ pick: string | null; seen: string[] }> {
  const row = await ctx.db.get<{ pick: string | null; seen: string }>('SELECT pick, seen FROM kamo_title WHERE player_id = ?', playerId);
  return { pick: row?.pick ?? null, seen: row ? (JSON.parse(row.seen) as string[]) : [] };
}

/** 自分の称号のようす。 */
export async function titlesView(ctx: GameCtx, playerId: string): Promise<TitlesView> {
  const earned = new Set(earnedTitles(await titleStats(ctx, playerId)));
  const st = await stateOf(ctx, playerId);
  return {
    titles: TITLES.map((t) => {
      const got = earned.has(t.id);
      return { id: t.id, name: !got && t.secret ? '？？？' : t.name, group: t.group, groupLabel: TITLE_GROUP_LABEL[t.group], note: !got && t.secret ? '取るまでひみつ' : t.note, earned: got };
    }),
    earned: earned.size,
    total: TITLES.length,
    pick: st.pick && earned.has(st.pick) ? st.pick : null,
    fresh: [...earned].filter((id) => !st.seen.includes(id)),
  };
}

/** 称号を選ぶ（取った称号だけ。null ではずす）。 */
export async function pickTitle(ctx: GameCtx, playerId: string, raw: unknown): Promise<TitlesView> {
  const id = raw && typeof raw === 'object' ? (raw as { id?: unknown }).id : undefined;
  if (id !== null && (typeof id !== 'string' || !titleById(id))) throw new GameError('称号が見つかりません');
  if (id !== null && !earnedTitles(await titleStats(ctx, playerId)).includes(id)) throw new GameError('まだ取っていない称号です');
  const st = await stateOf(ctx, playerId);
  await ctx.db.run('INSERT INTO kamo_title (player_id, pick, seen) VALUES (?, ?, ?) ON CONFLICT (player_id) DO UPDATE SET pick = excluded.pick', playerId, id, JSON.stringify(st.seen));
  return titlesView(ctx, playerId);
}

/** 新しく取った称号を、知らせたことにする。 */
export async function seeTitles(ctx: GameCtx, playerId: string): Promise<{ ok: true }> {
  const earned = earnedTitles(await titleStats(ctx, playerId));
  const st = await stateOf(ctx, playerId);
  await ctx.db.run('INSERT INTO kamo_title (player_id, pick, seen) VALUES (?, ?, ?) ON CONFLICT (player_id) DO UPDATE SET seen = excluded.seen', playerId, st.pick, JSON.stringify(earned));
  return { ok: true };
}

/** 何人かの、選んでいる称号の名前（順位表・リーグに出す）。 */
export async function titleNames(ctx: GameCtx, playerIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!playerIds.length) return out;
  const rows = await ctx.db.all<{ player_id: string; pick: string | null }>(`SELECT player_id, pick FROM kamo_title WHERE player_id IN (${playerIds.map(() => '?').join(',')})`, ...playerIds);
  for (const r of rows) {
    const t = r.pick ? titleById(r.pick) : undefined;
    if (t) out.set(r.player_id, t.name);
  }
  return out;
}
