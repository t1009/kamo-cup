/**
 * プレイヤーの実績（D165 の称号を D166 で Steam の実績解除のように）: 記録から数を数えて（titleStats）、解除した実績を決める（src/core/ducktitles.ts）。
 * 解除したかどうかは毎回記録から数える（条件を直したらすぐ反映）。はじめて数えた日を解除した日として kamo_achievement に残し、全体の解除率もそこから数える。
 * 名前の横に出す実績と、知らせた実績は kamo_title に残す。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import type { Career } from '../core/duckrace.ts';
import { TITLES, TITLE_GROUP_LABEL, earnedTitles, longestStreak, titleById, type TitleGroup, type TitleStats } from '../core/ducktitles.ts';
import { hasSeat } from './kamobeta.ts';
import { CUP_PICK_PT, pickBaseOf } from '../core/duckcup.ts';
import { PERMILLE, PERMILLE_PER_PERCENT } from './numbers.ts';

/** 読み当ての問いの数（3問ぜんぶ当てると「読み当て 3/3」） */
const READ_QUIZZES = 3;
/** 大穴とみなすオッズ（倍。これ以上） */
const LONG_ODDS = 10;
/** 超大穴とみなすオッズ（倍。これ以上） */
const HUGE_ODDS = 30;
/** 人気のカモとみなすオッズ（倍。これ未満） */
const FAV_ODDS = 3;

/** 記録から、称号を決めるための数を数える。 */
export async function titleStats(ctx: GameCtx, playerId: string): Promise<TitleStats> {
  const s: TitleStats = {
    hits: 0,
    longHits: 0,
    hugeHits: 0,
    favHits: 0,
    soloHits: 0,
    exactaHits: 0,
    wideHits: 0,
    betStreak: 0,
    hitStreak: 0,
    bets: 0,
    recovery: 0,
    raised: 0,
    wins: 0,
    reachedL: 0,
    gradedWins: 0,
    g1Runs: 0,
    g1Wins: 0,
    cupWins: 0,
    top1: 0,
    read3: 0,
    mishori: 0,
    maxGen: 1,
    rainWins: 0,
    heavyWins: 0,
    cider: 0,
    cake: 0,
    dayStreak: 0,
    duelWins: 0,
    duelDefends: 0,
    versusWins: 0,
    invites: 0,
    seen: 0,
    beta: 0,
  };
  // 育成: 引退の記録（戦績の並びと、引退したときのカモ）
  const runs = await ctx.db.all<{
    strip: string;
    end_reason: string;
    top_percent: number | null;
    read_hits: number;
    gen: number;
    duck: string | null;
  }>('SELECT strip, end_reason, top_percent, read_hits, gen, duck FROM kamo_run WHERE player_id = ?', playerId);
  s.raised = runs.length;
  for (const r of runs) {
    const strip = JSON.parse(r.strip) as { stage: string; place: number }[];
    s.wins += strip.filter((x) => x.place === 1).length;
    if (strip.some((x) => x.stage !== 'maiden') || r.end_reason === 'kanso') s.reachedL++;
    s.gradedWins += strip.filter((x) => (x.stage === 'junkessho' || x.stage === 'g2') && x.place === 1).length;
    if (strip.some((x) => x.stage === 'kessho')) s.g1Runs++;
    s.g1Wins += strip.filter((x) => x.stage === 'kessho' && x.place === 1).length;
    if (r.top_percent !== null && Number(r.top_percent) <= 1) s.top1++;
    if (Number(r.read_hits) === READ_QUIZZES) s.read3++;
    if (r.end_reason === 'mishori') s.mishori++;
    s.maxGen = Math.max(s.maxGen, Number(r.gen) || 1);
    if (!r.duck) continue;
    for (const x of (JSON.parse(r.duck) as Career).races) {
      if (x.cup === 0 && x.stage === 'kessho' && x.place === 1) s.cupWins++;
      if (x.weather === 'ame' && x.place === 1) s.rainWins++;
      if (x.going === 'omo' && x.place === 1) s.heavyWins++;
      if (x.food === 'cider') s.cider++;
      if (x.food === 'cake') s.cake++;
    }
  }
  s.dayStreak = longestStreak((await ctx.db.all<{ date: string }>('SELECT date FROM kamo_day WHERE player_id = ?', playerId)).map((d) => d.date));
  // 予想: 払い戻しの帳面（単勝は 100pt × 倍率。外れは 0 で記帳）と、予想の記録
  const paid = await ctx.db.all<{ kind: string; ref: string; amount: number; note: string | null }>(
    "SELECT kind, ref, amount, note FROM kamo_pt_log WHERE player_id = ? AND kind IN ('final', 'ticketwin')",
    playerId,
  );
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
    if (odds >= LONG_ODDS) s.longHits++;
    if (odds >= HUGE_ODDS) s.hugeHits++;
    if (odds < FAV_ODDS) s.favHits++;
    // 当てたのが自分だけ（同じ夜、同じ枠に予想した人が自分ひとり）
    const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_bet WHERE date = ? AND lane = ?', p.ref, Number(p.note));
    if (Number(n?.n ?? 0) === 1) s.soloHits++;
  }
  // 毎時の予想レースと、版2の昼の KAMO CUP の予想（D227。21時の予想レースをやめたので、予想の実績はここでも数える）。
  // 払い戻しは「もと × 倍率」なので、倍率は払い戻し ÷ もと（毎時は HOURLY_PICK_PT、SG の回は SG_PICK_PT（D268）、KAMO CUP は CUP_PICK_PT）
  const picks = await ctx.db.all<{ race: string; lane: number }>('SELECT race, lane FROM kamo_pick WHERE player_id = ?', playerId);
  const pickPaid = await ctx.db.all<{ ref: string; amount: number }>("SELECT ref, amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'pick'", playerId);
  const baseOf = (race: string) => (race.startsWith('h:') ? pickBaseOf(race) : CUP_PICK_PT);
  const dayOf = async (race: string): Promise<string> => {
    if (race.startsWith('h:')) return race.split(':')[1] ?? '';
    const r = await ctx.db.get<{ date: string }>('SELECT date FROM kamo_sg WHERE id = ?', Number(race.split(':')[1]));
    return r?.date ?? '';
  };
  let pickStakes = 0;
  const pickDates: string[] = [];
  for (const p of picks) {
    pickStakes += baseOf(p.race);
    pickDates.push(await dayOf(p.race));
  }
  for (const p of pickPaid) {
    const amount = Number(p.amount);
    payout += amount;
    if (amount <= 0) continue;
    const odds = amount / baseOf(p.ref);
    s.hits++;
    hitDates.push(await dayOf(p.ref));
    if (odds >= LONG_ODDS) s.longHits++;
    if (odds >= HUGE_ODDS) s.hugeHits++;
    if (odds < FAV_ODDS) s.favHits++;
    const mine = picks.find((x) => x.race === p.ref);
    if (mine) {
      const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_pick WHERE race = ? AND lane = ?', p.ref, Number(mine.lane));
      if (Number(n?.n ?? 0) === 1) s.soloHits++;
    }
  }
  const betDates = (await ctx.db.all<{ date: string }>('SELECT date FROM kamo_bet WHERE player_id = ?', playerId)).map((d) => d.date);
  const tickets = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_ticket WHERE player_id = ?', playerId);
  const nightBets = betDates.length + Number(tickets?.n ?? 0);
  s.bets = nightBets + picks.length;
  // 回収率は、払い戻し ÷ 予想ごとのもとの合計（夜の予想は 100pt）
  const stakes = nightBets * CUP_PICK_PT + pickStakes;
  s.recovery = stakes ? Math.round((payout / stakes) * 100) : 0;
  betDates.push(...pickDates);
  s.betStreak = longestStreak(betDates);
  s.hitStreak = longestStreak(hitDates);
  // 対戦
  const duel = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_duel_try WHERE player_id = ? AND place < owner_place', playerId);
  s.duelWins = Number(duel?.n ?? 0);
  const defend = await ctx.db.get<{ n: number }>(
    'SELECT COUNT(*) AS n FROM kamo_duel_try t JOIN kamo_duel d ON d.code = t.code WHERE d.player_id = ? AND t.owner_place < t.place',
    playerId,
  );
  s.duelDefends = Number(defend?.n ?? 0);
  const vs = await ctx.db.get<{ n: number | null }>('SELECT SUM(wins) AS n FROM kamo_versus WHERE player_id = ?', playerId);
  s.versusWins = Number(vs?.n ?? 0);
  // みんな
  const inv = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_invite WHERE sharer_id = ? AND status IN ('paid', 'capped')", playerId);
  s.invites = Number(inv?.n ?? 0);
  const seen = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_seen WHERE player_id = ?', playerId);
  s.seen = Number(seen?.n ?? 0);
  s.beta = (await hasSeat(ctx, playerId)) ? 1 : 0;
  return s;
}

/** 称号の一覧（取ったもの・まだのもの。伏せた称号は、取るまで名前と取り方を出さない）。 */
export interface TitlesView {
  /** unlockedAt は解除した日時（まだなら null）、rate は遊んだ人のうち解除した人の割合（%）。 */
  titles: { id: string; name: string; group: TitleGroup; groupLabel: string; note: string; earned: boolean; unlockedAt: string | null; rate: number }[];
  earned: number;
  total: number;
  /** 選んでいる称号（なければ null）。 */
  pick: string | null;
  /** まだ知らせていない、新しく取った称号。 */
  fresh: string[];
}

/** 選んでいる称号と、もう知らせた称号の一覧を読む（まだ行がなければ、どちらも空）。 */
async function stateOf(ctx: GameCtx, playerId: string): Promise<{ pick: string | null; seen: string[] }> {
  const row = await ctx.db.get<{ pick: string | null; seen: string }>('SELECT pick, seen FROM kamo_title WHERE player_id = ?', playerId);
  return { pick: row?.pick ?? null, seen: row ? (JSON.parse(row.seen) as string[]) : [] };
}

/** 自分の実績のようす（新しく解除した実績は、ここで解除した日を残す）。 */
export async function titlesView(ctx: GameCtx, playerId: string): Promise<TitlesView> {
  const earned = new Set(earnedTitles(await titleStats(ctx, playerId)));
  const st = await stateOf(ctx, playerId);
  const now = new Date(ctx.now()).toISOString();
  for (const id of earned) await ctx.db.run('INSERT OR IGNORE INTO kamo_achievement (player_id, id, unlocked_at) VALUES (?, ?, ?)', playerId, id, now);
  const dates = new Map(
    (await ctx.db.all<{ id: string; unlocked_at: string }>('SELECT id, unlocked_at FROM kamo_achievement WHERE player_id = ?', playerId)).map((r) => [
      r.id,
      r.unlocked_at,
    ]),
  );
  // 解除率: 遊んだことのある人（卵で遊んだ人か、なにか実績を解除した人）のうち、解除した人の割合
  const players = Number(
    (await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM (SELECT player_id FROM kamo_day UNION SELECT player_id FROM kamo_achievement)'))?.n ?? 0,
  );
  const counts = new Map(
    (await ctx.db.all<{ id: string; n: number }>('SELECT id, COUNT(*) AS n FROM kamo_achievement GROUP BY id')).map((r) => [r.id, Number(r.n)]),
  );
  const rateOf = (id: string) => (players ? Math.min(100, Math.round(((counts.get(id) ?? 0) / players) * PERMILLE) / PERMILLE_PER_PERCENT) : 0);
  // もう取れない実績（D227）は、取った人にだけ見せ、全部の数にも入れない
  const shown = TITLES.filter((t) => !t.retired || earned.has(t.id));
  return {
    titles: shown.map((t) => {
      const got = earned.has(t.id);
      return {
        id: t.id,
        name: !got && t.secret ? '？？？' : t.name,
        group: t.group,
        groupLabel: TITLE_GROUP_LABEL[t.group],
        note: !got && t.secret ? '解除するまでひみつ' : t.note,
        earned: got,
        unlockedAt: got ? (dates.get(t.id) ?? now) : null,
        rate: rateOf(t.id),
      };
    }),
    earned: earned.size,
    total: shown.length,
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
  await ctx.db.run(
    'INSERT INTO kamo_title (player_id, pick, seen) VALUES (?, ?, ?) ON CONFLICT (player_id) DO UPDATE SET pick = excluded.pick',
    playerId,
    id,
    JSON.stringify(st.seen),
  );
  return titlesView(ctx, playerId);
}

/** 新しく取った称号を、知らせたことにする。 */
export async function seeTitles(ctx: GameCtx, playerId: string): Promise<{ ok: true }> {
  const earned = earnedTitles(await titleStats(ctx, playerId));
  const st = await stateOf(ctx, playerId);
  await ctx.db.run(
    'INSERT INTO kamo_title (player_id, pick, seen) VALUES (?, ?, ?) ON CONFLICT (player_id) DO UPDATE SET seen = excluded.seen',
    playerId,
    st.pick,
    JSON.stringify(earned),
  );
  return { ok: true };
}

/** 何人かの、選んでいる称号の名前（順位表に出す）。 */
export async function titleNames(ctx: GameCtx, playerIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!playerIds.length) return out;
  const rows = await ctx.db.all<{ player_id: string; pick: string | null }>(
    `SELECT player_id, pick FROM kamo_title WHERE player_id IN (${playerIds.map(() => '?').join(',')})`,
    ...playerIds,
  );
  for (const r of rows) {
    const t = r.pick ? titleById(r.pick) : undefined;
    if (t) out.set(r.player_id, t.name);
  }
  return out;
}
