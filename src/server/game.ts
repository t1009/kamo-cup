/**
 * まさか村のゲームの流れ（出題・賭け・締切・精算・順位・ルーム・お題箱・管理）。
 * HTTP には依存しない。Node と Workers の両方から呼ぶ。
 */
import type { Db, Param } from './db.ts';
import {
  DEFAULT_POOL_CONFIG,
  displayOdds,
  humanShares,
  settle,
  validateStake,
  type PoolConfig,
  type Wager,
} from '../core/parimutuel.ts';
import { classifyResult, isLeastPopular, summarize, type ResultSummary } from '../core/rarity.ts';
import { applySybilFilter, type WagerSignal } from '../core/sybil.ts';
import { planDay, type DiaryLine, type NpcPick, type VillageData } from '../core/village.ts';
import { makeCommit, newSeed } from '../core/commit.ts';
import { addDays, closeAtFor, currentCloseDate, DAY_MS, FOG_BEFORE_MS, jstWeekday, seasonOf } from '../core/time.ts';
import { titleFor } from '../core/titles.ts';
import { screenBox, type BoxInput, type WordLists } from './filters.ts';

/** 日曜特番の作り置き（content/odai-stock.json）。 */
export interface StockItem {
  id: string;
  genre: string;
  title: string;
  resultTitle: string;
  options: string[];
  judge: string;
  author: string;
  /** 締切（日曜21時）から結果が出るまでの時間。1〜24（締切より前に結果が分かるお題は出さない）。 */
  resultAfterCloseHours: number;
}

export interface Words extends WordLists {
  namePrefix: string[];
  nameCore: string[];
  reasons: string[];
}

export interface GameCtx {
  db: Db;
  village: VillageData;
  stock: StockItem[];
  words: Words;
  now: () => number;
  /** 何日先までお題を作り置きするか。 */
  aheadDays?: number;
  /** 順位表に載るのに必要な参加日数。 */
  minRankDays?: number;
}

/** 遊ぶ人の手がかり（API 層で作る）。 */
export interface Who {
  playerId: string;
  deviceId: string;
  networkKey: string;
}

/** ゲームの規則に反したときのエラー（画面にそのまま出せる文）。 */
export class GameError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const iso = (ms: number) => new Date(ms).toISOString();
/** 精算中のまま、これ以上たったら止まったとみなす（レビュー指摘10）。 */
const SETTLE_STUCK_MS = 10 * 60 * 1000;
const ms = (s: string) => Date.parse(s);

/** DB のお題の行。 */
export interface OdaiRow {
  id: number;
  kind: 'village' | 'special';
  date: string;
  title: string;
  result_title: string;
  options: string;
  resident: string | null;
  template: string | null;
  scene: string | null;
  hint: string;
  npc_picks: string;
  author_name: string | null;
  judge_method: string | null;
  box_id: number | null;
  publish_at: string;
  fog_at: string;
  close_at: string;
  status: 'scheduled' | 'open' | 'judging' | 'settling' | 'settled';
  commit_hash: string | null;
  seed: string | null;
  outcome: number | null;
  secret: string | null;
  judge_note: string | null;
  settled_at: string | null;
}

interface SecretPlan {
  weather: string;
  moods: Record<string, string>;
  probs: number[];
  outcomes: Record<string, number>;
  diary: DiaryLine[];
}

export interface OptionView {
  label: string;
  icon: string;
  burnt?: boolean;
  fx?: string | null;
  reveal?: string;
}

function poolCfg(optionCount: number): PoolConfig {
  return { ...DEFAULT_POOL_CONFIG, optionCount };
}

// ---------------------------------------------------------------- 遊ぶ人

/** 遊ぶ人の行がなければ作る。 */
export async function ensurePlayer(ctx: GameCtx, playerId: string): Promise<void> {
  await ctx.db.run('INSERT OR IGNORE INTO player (id, created_at) VALUES (?, ?)', playerId, iso(ctx.now()));
}

// ---------------------------------------------------------------- 出題の作り置き

/**
 * 今の締切日から aheadDays 日先まで、お題がなければ作る。
 * 日付の古い順に作る（村の前日の出来事と、直近の主役を引き継ぐため）。
 */
export async function ensureSchedule(ctx: GameCtx): Promise<void> {
  const ahead = ctx.aheadDays ?? 14;
  const start = currentCloseDate(ctx.now());
  for (let i = 0; i < ahead; i++) {
    const date = addDays(start, i);
    const exists = await ctx.db.get('SELECT id FROM odai WHERE date = ?', date);
    if (exists) continue;
    await createOdai(ctx, date);
  }
}

async function createOdai(ctx: GameCtx, date: string): Promise<void> {
  const last = await ctx.db.get<{ id: number }>('SELECT MAX(id) AS id FROM odai');
  const id = (last?.id ?? 0) + 1;
  const close = closeAtFor(date);
  const base = {
    id,
    date,
    publish_at: iso(close - DAY_MS),
    fog_at: iso(close - FOG_BEFORE_MS),
    close_at: iso(close),
  };
  const weekday = jstWeekday(date);

  if (weekday === 0 && ctx.stock.length > 0) {
    const used = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM odai WHERE kind = 'special'");
    const item = ctx.stock[(used?.n ?? 0) % ctx.stock.length]!;
    await insertOdai(ctx, {
      ...base,
      kind: 'special',
      title: item.title,
      result_title: item.resultTitle,
      options: JSON.stringify(item.options.map((label) => ({ label, icon: 'fuseda' }))),
      resident: null,
      template: null,
      scene: 'special',
      hint: JSON.stringify({ genre: item.genre }),
      npc_picks: '[]',
      author_name: item.author,
      judge_method: item.judge,
      box_id: null,
      commit_hash: null,
      seed: null,
      outcome: null,
      secret: null,
    });
    return;
  }

  // 村のお題: 直前の村のお題から「前回の結果」と「直近の主役」を引き継ぐ
  const prevRows = await ctx.db.all<{ resident: string; secret: string }>(
    "SELECT resident, secret FROM odai WHERE kind = 'village' AND date < ? ORDER BY date DESC LIMIT 3",
    date,
  );
  const prevOutcomes = prevRows[0] ? ((JSON.parse(prevRows[0].secret) as SecretPlan).outcomes ?? {}) : {};
  const seed = newSeed();
  const plan = planDay(ctx.village, {
    odaiId: id,
    date,
    weekday,
    seed,
    prev: prevOutcomes,
    recentResidents: prevRows.map((r) => r.resident),
  });
  const t = plan.template;
  const secret: SecretPlan = {
    weather: plan.weather,
    moods: plan.moods,
    probs: plan.probs,
    outcomes: plan.outcomes,
    diary: plan.diary,
  };
  await insertOdai(ctx, {
    ...base,
    kind: 'village',
    title: t.title,
    result_title: t.resultTitle,
    options: JSON.stringify(t.options.map((o) => ({ label: o.label, icon: o.icon, burnt: o.burnt ?? false, fx: o.fx ?? null, reveal: o.reveal }))),
    resident: t.resident,
    template: t.id,
    scene: t.scene,
    hint: JSON.stringify({ pop: plan.pop }),
    npc_picks: JSON.stringify(plan.npcPicks),
    author_name: 'マサカエル',
    judge_method: '村のしくみが、出題のときに決めた結果（ハッシュで公開済み）',
    box_id: null,
    commit_hash: await makeCommit(seed, id, plan.outcome),
    seed,
    outcome: plan.outcome,
    secret: JSON.stringify(secret),
  });
}

async function insertOdai(ctx: GameCtx, r: Omit<OdaiRow, 'status' | 'judge_note' | 'settled_at'>): Promise<void> {
  await ctx.db.run(
    `INSERT OR IGNORE INTO odai (id, kind, date, title, result_title, options, resident, template, scene, hint, npc_picks,
      author_name, judge_method, box_id, publish_at, fog_at, close_at, status, commit_hash, seed, outcome, secret)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)`,
    r.id, r.kind, r.date, r.title, r.result_title, r.options, r.resident, r.template, r.scene, r.hint, r.npc_picks,
    r.author_name, r.judge_method, r.box_id, r.publish_at, r.fog_at, r.close_at, r.commit_hash, r.seed, r.outcome, r.secret,
  );
}

// ---------------------------------------------------------------- 時間の流れ

/**
 * 時間を進める（Cron / 見回りから呼ぶ。何度呼んでも安全）。
 * 1. 作り置き  2. 公開時刻を過ぎたお題を受付中に  3. 締切を過ぎたお題を締めて精算（特番は判定待ち）
 * @returns 精算・判定待ちにしたお題の番号
 */
export async function tick(ctx: GameCtx): Promise<{ settled: number[]; judging: number[] }> {
  await ensureSchedule(ctx);
  const now = iso(ctx.now());
  // 精算の途中で止まった（10分以上「精算中」のまま）お題を元に戻す。精算は1回のバッチなので、途中までの書き込みは残らない
  await ctx.db.run(
    "UPDATE odai SET status = CASE kind WHEN 'village' THEN 'open' ELSE 'judging' END, settled_at = NULL WHERE status = 'settling' AND settled_at < ?",
    iso(ctx.now() - SETTLE_STUCK_MS),
  );
  await ctx.db.run("UPDATE odai SET status = 'open' WHERE status = 'scheduled' AND publish_at <= ?", now);
  const due = await ctx.db.all<OdaiRow>("SELECT * FROM odai WHERE status = 'open' AND close_at <= ? ORDER BY close_at", now);
  const settled: number[] = [];
  const judging: number[] = [];
  for (const o of due) {
    if (o.kind === 'village' && o.outcome !== null) {
      await settleOdai(ctx, o.id, o.outcome);
      settled.push(o.id);
    } else {
      await ctx.db.run("UPDATE odai SET status = 'judging' WHERE id = ?", o.id);
      judging.push(o.id);
    }
  }
  return { settled, judging };
}

// ---------------------------------------------------------------- 賭ける

export interface BetInput {
  odaiId: number;
  option: number;
  stake: number;
  reason?: string | null;
}

/** 賭け札を出す。 */
export async function placeBet(ctx: GameCtx, who: Who, input: BetInput): Promise<void> {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', input.odaiId);
  if (!o) throw new GameError('お題が見つかりません', 404);
  const now = ctx.now();
  if (o.status !== 'open' || now >= ms(o.close_at)) throw new GameError('このお題の受付は終わりました');
  if (now < ms(o.publish_at)) throw new GameError('このお題はまだ受付前です');
  const options = JSON.parse(o.options) as OptionView[];
  if (!Number.isInteger(input.option) || input.option < 0 || input.option >= options.length) {
    throw new GameError('選択肢が正しくありません');
  }
  const stakeErr = validateStake(input.stake);
  if (stakeErr) throw new GameError(stakeErr);
  const reason = input.reason ?? null;
  if (reason !== null && !ctx.words.reasons.includes(reason)) throw new GameError('理屈ふだが正しくありません');

  await ensurePlayer(ctx, who.playerId);
  // 判定から書き込みまでの間に締切・精算が始まっても札が入らないよう、受付中であることを書き込みの条件にする（レビュー指摘9）
  const r = await ctx.db.run(
    `INSERT OR IGNORE INTO bet (odai_id, player_id, option, stake, reason, device_id, network_key, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM odai WHERE id = ? AND status = 'open' AND close_at > ?)`,
    o.id, who.playerId, input.option, input.stake, reason, who.deviceId, who.networkKey, iso(now), o.id, iso(now),
  );
  if (r.changes === 0) {
    const mine = await ctx.db.get('SELECT 1 AS x FROM bet WHERE odai_id = ? AND player_id = ?', o.id, who.playerId);
    if (mine) throw new GameError('このお題にはもう賭けています（1日1回まで）', 409);
    throw new GameError('このお題の受付は終わりました');
  }
}

// ---------------------------------------------------------------- 精算

interface BetRow {
  odai_id: number;
  player_id: string;
  option: number;
  stake: number;
  reason: string | null;
  device_id: string;
  network_key: string;
  created_at: string;
  countable: number | null;
  payout: number | null;
  net: number | null;
  kind: string | null;
  streak: number | null;
}

/**
 * お題を精算する（村のお題は締切時に、日曜特番は運営の判定時に）。
 * 複数アカウントの除外 → パリミュチュエル → 連続的中 → 季節の得点 → 日誌。
 */
export async function settleOdai(ctx: GameCtx, odaiId: number, outcome: number, judgeNote: string | null = null): Promise<void> {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o) throw new GameError('お題が見つかりません', 404);
  if (o.status === 'settled' || o.status === 'settling') return;
  const options = JSON.parse(o.options) as OptionView[];
  if (!Number.isInteger(outcome) || outcome < 0 || outcome >= options.length) throw new GameError('結果が正しくありません');
  // 同時に2か所から精算しないよう、先に「精算中」にできた側だけが進む
  const claim = await ctx.db.run("UPDATE odai SET status = 'settling', settled_at = ? WHERE id = ? AND status = ?", iso(ctx.now()), odaiId, o.status);
  if (claim.changes !== 1) return;
  try {
    await settleClaimed(ctx, o, options, outcome, judgeNote);
  } catch (e) {
    await ctx.db.run('UPDATE odai SET status = ?, settled_at = NULL WHERE id = ?', o.status, odaiId);
    throw e;
  }
}

async function settleClaimed(ctx: GameCtx, o: OdaiRow, options: OptionView[], outcome: number, judgeNote: string | null): Promise<void> {
  const odaiId = o.id;

  const bets = await ctx.db.all<BetRow>('SELECT * FROM bet WHERE odai_id = ?', odaiId);
  const wagers: Wager[] = bets.map((b) => ({ playerId: b.player_id, option: b.option, stake: b.stake, kind: 'human' }));
  const signals: WagerSignal[] = bets.map((b) => ({ playerId: b.player_id, deviceId: b.device_id, networkKey: b.network_key }));
  const s = settle(poolCfg(options.length), applySybilFilter(wagers, signals), outcome);
  const leastPopular = isLeastPopular(s.optionCounts, outcome);

  // 連続的中（村のお題だけで数える。日曜特番は判定の時刻がずれるので数えない）
  const village = o.kind === 'village';
  const players = new Map<string, { streak: number; best_streak: number }>();
  // D1 は1つのクエリに変数を100個までしか渡せないので、人数ぶんの IN (?, ?, …) にしない（レビュー指摘1）
  const rows = await ctx.db.all<{ id: string; streak: number; best_streak: number }>(
    'SELECT p.id, p.streak, p.best_streak FROM player p JOIN bet b ON b.player_id = p.id WHERE b.odai_id = ?',
    odaiId,
  );
  for (const r of rows) players.set(r.id, r);
  const newStreak = new Map<string, number>();
  for (const r of s.results) {
    const cur = players.get(r.playerId)?.streak ?? 0;
    newStreak.set(r.playerId, village ? (r.hit ? cur + 1 : 0) : cur);
  }
  const holders: Record<number, number> = {};
  if (village) {
    const counted = s.results.filter((r) => r.countable).map((r) => newStreak.get(r.playerId) ?? 0);
    const max = Math.max(0, ...counted);
    for (let d = 1; d <= max; d++) holders[d] = counted.filter((x) => x >= d).length;
  }

  const season = seasonOf(o.date);
  const now = iso(ctx.now());
  const stmts: Array<{ sql: string; params: Param[] }> = [];
  for (const r of s.results) {
    const kind = r.countable ? classifyResult(r.hit, s.hitCount, s.humanCount, leastPopular) : r.hit ? 'atari' : s.hitCount === 0 ? 'zenmetsu' : 'hazure';
    const st = newStreak.get(r.playerId) ?? 0;
    stmts.push({
      sql: 'UPDATE bet SET countable = ?, payout = ?, net = ?, kind = ?, streak = ? WHERE odai_id = ? AND player_id = ?',
      params: [r.countable ? 1 : 0, r.payout, r.net, kind, village ? st : null, odaiId, r.playerId],
    });
    stmts.push({
      sql: 'UPDATE player SET days_played = days_played + 1, streak = ?, best_streak = MAX(best_streak, ?) WHERE id = ?',
      params: [st, st, r.playerId],
    });
    if (r.countable) {
      stmts.push({
        sql: `INSERT INTO season_score (season, player_id, total, days, hits, masaka) VALUES (?, ?, ?, 1, ?, ?)
              ON CONFLICT(season, player_id) DO UPDATE SET total = total + excluded.total, days = days + 1,
              hits = hits + excluded.hits, masaka = masaka + excluded.masaka`,
        params: [season, r.playerId, r.net, r.hit ? 1 : 0, kind === 'masaka' || kind === 'hitori' ? 1 : 0],
      });
    }
  }
  if (village) {
    // 参加しなかった人の連続は途切れる
    stmts.push({
      sql: 'UPDATE player SET streak = 0 WHERE streak > 0 AND id NOT IN (SELECT player_id FROM bet WHERE odai_id = ?)',
      params: [odaiId],
    });
    const secret = o.secret ? (JSON.parse(o.secret) as SecretPlan) : null;
    for (const d of secret?.diary ?? []) {
      stmts.push({ sql: 'INSERT INTO diary (odai_id, day, resident, text) VALUES (?, ?, ?, ?)', params: [odaiId, o.date, d.resident, d.text] });
    }
  }
  stmts.push({
    sql: `INSERT INTO odai_result (odai_id, option_counts, final_odds, human_count, hit_count, multiplier, streak_holders)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    params: [odaiId, JSON.stringify(s.optionCounts), JSON.stringify(s.finalOdds.map((x) => Math.round(x * 10) / 10)),
      s.humanCount, s.hitCount, s.multiplier, JSON.stringify(holders)],
  });
  stmts.push({
    sql: "UPDATE odai SET status = 'settled', outcome = ?, judge_note = COALESCE(?, judge_note), settled_at = ? WHERE id = ?",
    params: [outcome, judgeNote, now, odaiId],
  });
  await ctx.db.batch(stmts);
}

// ---------------------------------------------------------------- 画面に返す形

/** 受付中のお題（公開してよい部分だけ）。 */
export async function getToday(ctx: GameCtx, playerId: string | null) {
  const now = ctx.now();
  const o = await ctx.db.get<OdaiRow>("SELECT * FROM odai WHERE status = 'open' ORDER BY close_at LIMIT 1");
  const last = await ctx.db.get<{ id: number }>("SELECT id FROM odai WHERE status = 'settled' ORDER BY close_at DESC LIMIT 1");
  const judging = await ctx.db.all<{ id: number; title: string }>("SELECT id, title FROM odai WHERE status = 'judging' ORDER BY close_at");
  let lastMine: { id: number; kind: string | null; net: number | null } | null = null;
  if (last && playerId) {
    const b = await ctx.db.get<{ kind: string | null; net: number | null }>('SELECT kind, net FROM bet WHERE odai_id = ? AND player_id = ?', last.id, playerId);
    if (b) lastMine = { id: last.id, ...b };
  }
  if (!o) return { odai: null, lastSettledId: last?.id ?? null, lastMine, judging };

  const bets = await ctx.db.all<{ option: number; stake: number; player_id: string }>('SELECT option, stake, player_id FROM bet WHERE odai_id = ?', o.id);
  const options = JSON.parse(o.options) as OptionView[];
  const wagers: Wager[] = bets.map((b) => ({ playerId: b.player_id, option: b.option, stake: b.stake, kind: 'human' }));
  const cfg = poolCfg(options.length);
  const fog = now >= ms(o.fog_at);
  const mine = playerId ? bets.find((b) => b.player_id === playerId) : undefined;
  const mineRow = mine ? await ctx.db.get<{ reason: string | null }>('SELECT reason FROM bet WHERE odai_id = ? AND player_id = ?', o.id, playerId) : undefined;
  return {
    odai: {
      id: o.id,
      kind: o.kind,
      date: o.date,
      title: o.title,
      options: options.map((x) => ({ label: x.label, icon: x.icon })),
      resident: o.resident,
      hint: JSON.parse(o.hint) as Record<string, unknown>,
      npcPicks: JSON.parse(o.npc_picks) as NpcPick[],
      authorName: o.author_name,
      judgeMethod: o.judge_method,
      publishAt: o.publish_at,
      fogAt: o.fog_at,
      closeAt: o.close_at,
      commitHash: o.commit_hash,
      participants: bets.length,
      fog,
      odds: fog ? null : displayOdds(cfg, wagers).map((x) => Math.round(x * 10) / 10),
      shares: fog ? null : humanShares(cfg, wagers),
      mine: mine ? { option: mine.option, stake: mine.stake, reason: mineRow?.reason ?? null } : null,
    },
    lastSettledId: last?.id ?? null,
    lastMine,
    judging,
    reasons: ctx.words.reasons,
    serverNow: iso(now),
  };
}

/** 精算済みのお題の結果。 */
export async function getResult(ctx: GameCtx, odaiId: number, playerId: string | null) {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o || o.status === 'scheduled') throw new GameError('結果が見つかりません', 404);
  if (o.status !== 'settled') {
    return { id: o.id, status: o.status, title: o.title, closeAt: o.close_at };
  }
  const res = await ctx.db.get<{ option_counts: string; final_odds: string; human_count: number; hit_count: number; multiplier: number; streak_holders: string }>(
    'SELECT * FROM odai_result WHERE odai_id = ?', odaiId);
  if (!res) throw new GameError('結果が見つかりません', 404);
  const options = JSON.parse(o.options) as OptionView[];
  const optionCounts = JSON.parse(res.option_counts) as number[];
  const holders = JSON.parse(res.streak_holders) as Record<string, number>;
  const outcome = o.outcome!;
  let mine: (ResultSummary & { option: number; stake: number; payout: number; net: number }) | null = null;
  if (playerId) {
    const bets = await ctx.db.all<BetRow>('SELECT * FROM bet WHERE odai_id = ?', odaiId);
    const b = bets.find((x) => x.player_id === playerId);
    if (b) {
      const results = bets.map((x) => ({
        playerId: x.player_id, option: x.option, stake: x.stake, kind: 'human' as const,
        countable: x.countable === 1, hit: x.option === outcome, payout: x.payout ?? 0, net: x.net ?? 0,
      }));
      const s = {
        winningOption: outcome, multiplier: res.multiplier, humanCount: res.human_count, hitCount: res.hit_count,
        npcCount: 0, npcHitCount: 0, finalOdds: JSON.parse(res.final_odds) as number[], optionCounts, results,
      };
      const st = b.streak ?? 0;
      const sum = summarize(s, playerId, st > 0 ? { days: st, holders: holders[String(st)] ?? 1 } : null);
      if (sum) mine = { ...sum, option: b.option, stake: b.stake, payout: b.payout ?? 0, net: b.net ?? 0 };
    }
  }
  const diary = await ctx.db.all<{ resident: string; text: string }>('SELECT resident, text FROM diary WHERE odai_id = ? ORDER BY id', odaiId);
  const npcPicks = (JSON.parse(o.npc_picks) as NpcPick[]).map((n) => ({ ...n, hit: n.option === outcome }));
  return {
    id: o.id,
    status: o.status,
    kind: o.kind,
    date: o.date,
    title: o.title,
    resultTitle: o.result_title,
    resident: o.resident,
    scene: o.scene,
    options,
    outcome,
    optionCounts,
    finalOdds: JSON.parse(res.final_odds) as number[],
    humanCount: res.human_count,
    hitCount: res.hit_count,
    multiplier: Math.round(res.multiplier * 10) / 10,
    leastPopular: isLeastPopular(optionCounts, outcome),
    npcPicks,
    authorName: o.author_name,
    judgeMethod: o.judge_method,
    judgeNote: o.judge_note,
    diary,
    commitHash: o.commit_hash,
    mine,
  };
}

/** 結果の検証用（発表後だけ種を出す）。 */
export async function getVerify(ctx: GameCtx, odaiId: number) {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o || o.status !== 'settled' || o.kind !== 'village') throw new GameError('検証できるのは、結果が出た村のお題だけです', 404);
  return { id: o.id, title: o.title, seed: o.seed, outcome: o.outcome, commitHash: o.commit_hash, payload: `${o.seed}:${o.id}:${o.outcome}` };
}

/** 村の日誌（新しい日から）。 */
export async function getDiary(ctx: GameCtx, limitDays = 14) {
  const days = await ctx.db.all<{ day: string; odai_id: number }>(
    'SELECT DISTINCT day, odai_id FROM diary ORDER BY day DESC LIMIT ?', limitDays);
  const out = [];
  for (const d of days) {
    const lines = await ctx.db.all<{ resident: string; text: string }>('SELECT resident, text FROM diary WHERE odai_id = ? ORDER BY id', d.odai_id);
    const o = await ctx.db.get<{ hint: string; secret: string | null }>('SELECT hint, secret FROM odai WHERE id = ?', d.odai_id);
    const weather = o?.secret ? (JSON.parse(o.secret) as SecretPlan).weather : null;
    out.push({ day: d.day, odaiId: d.odai_id, weather, pop: o ? (JSON.parse(o.hint) as { pop?: number }).pop ?? null : null, lines });
  }
  return { days: out, residents: ctx.village.residents };
}

/** 季節の順位と自分の成績。 */
export async function getRank(ctx: GameCtx, playerId: string | null) {
  const season = seasonOf(currentCloseDate(ctx.now()));
  const minDays = ctx.minRankDays ?? 14;
  const rows = await ctx.db.all<{ player_id: string; name: string; total: number; days: number; hits: number; masaka: number; best_streak: number }>(
    `SELECT s.player_id, p.name, s.total, s.days, s.hits, s.masaka, p.best_streak FROM season_score s JOIN player p ON p.id = s.player_id
     WHERE s.season = ? AND p.nameplate_at IS NOT NULL AND s.days >= ? ORDER BY s.total DESC, s.days DESC LIMIT 50`,
    season, minDays);
  const board = rows.map((r, i) => ({
    rank: i + 1, name: r.name, total: r.total, days: r.days, hits: r.hits, masaka: r.masaka,
    title: titleFor({ days: r.days, hits: r.hits, masaka: r.masaka, total: r.total, bestStreak: r.best_streak }),
    me: r.player_id === playerId,
  }));
  let me = null;
  if (playerId) {
    const p = await ctx.db.get<{ name: string | null; nameplate_at: string | null; streak: number; best_streak: number; days_played: number }>(
      'SELECT name, nameplate_at, streak, best_streak, days_played FROM player WHERE id = ?', playerId);
    const s = await ctx.db.get<{ total: number; days: number; hits: number; masaka: number }>(
      'SELECT total, days, hits, masaka FROM season_score WHERE season = ? AND player_id = ?', season, playerId);
    const stats = { days: s?.days ?? 0, hits: s?.hits ?? 0, masaka: s?.masaka ?? 0, total: s?.total ?? 0, bestStreak: p?.best_streak ?? 0 };
    me = { name: p?.name ?? null, hasNameplate: !!p?.nameplate_at, streak: p?.streak ?? 0, daysPlayed: p?.days_played ?? 0, ...stats, title: titleFor(stats), needDays: Math.max(0, minDays - stats.days) };
  }
  return { season, minDays, board, me, namePrefix: ctx.words.namePrefix, nameCore: ctx.words.nameCore };
}

/** 名札を作る（表示名はことばの組み合わせから選ぶだけ。自由入力はさせない）。 */
export async function makeNameplate(ctx: GameCtx, playerId: string, prefix: number, core: number): Promise<string> {
  const a = ctx.words.namePrefix[prefix];
  const b = ctx.words.nameCore[core];
  if (a === undefined || b === undefined) throw new GameError('名前の組み合わせが正しくありません');
  await ensurePlayer(ctx, playerId);
  const name = a + b;
  await ctx.db.run('UPDATE player SET name = ?, nameplate_at = COALESCE(nameplate_at, ?) WHERE id = ?', name, iso(ctx.now()), playerId);
  return name;
}

// ---------------------------------------------------------------- 仲間内ルーム

const ROOM_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

/** 部屋を作る。 */
export async function createRoom(ctx: GameCtx, playerId: string): Promise<string> {
  await ensurePlayer(ctx, playerId);
  const owned = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM room WHERE owner = ?', playerId);
  if ((owned?.n ?? 0) >= 5) throw new GameError('作れる部屋は5つまでです');
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const code = [...bytes].map((b) => ROOM_CHARS[b % ROOM_CHARS.length]).join('');
  const prefix = ctx.words.namePrefix[bytes[0]! % ctx.words.namePrefix.length]!;
  await ctx.db.batch([
    { sql: 'INSERT INTO room (code, name, owner, created_at) VALUES (?, ?, ?, ?)', params: [code, `${prefix}寄り合い`, playerId, iso(ctx.now())] },
    { sql: 'INSERT INTO room_member (code, player_id, joined_at) VALUES (?, ?, ?)', params: [code, playerId, iso(ctx.now())] },
  ]);
  return code;
}

/** 自分が入っている部屋。 */
export async function listMyRooms(ctx: GameCtx, playerId: string | null) {
  if (!playerId) return { rooms: [] };
  const rooms = await ctx.db.all<{ code: string; name: string; members: number }>(
    `SELECT r.code, r.name, (SELECT COUNT(*) FROM room_member x WHERE x.code = r.code) AS members
     FROM room r JOIN room_member m ON m.code = r.code WHERE m.player_id = ? ORDER BY m.joined_at DESC`, playerId);
  return { rooms };
}

/** 部屋に入る。 */
export async function joinRoom(ctx: GameCtx, playerId: string, code: string): Promise<void> {
  const room = await ctx.db.get<{ max_members: number }>('SELECT max_members FROM room WHERE code = ?', code);
  if (!room) throw new GameError('部屋が見つかりません', 404);
  const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM room_member WHERE code = ?', code);
  const already = await ctx.db.get('SELECT 1 AS x FROM room_member WHERE code = ? AND player_id = ?', code, playerId);
  if (already) return;
  if ((n?.n ?? 0) >= room.max_members) throw new GameError(`この部屋は${room.max_members}人でいっぱいです`);
  await ensurePlayer(ctx, playerId);
  await ctx.db.run('INSERT INTO room_member (code, player_id, joined_at) VALUES (?, ?, ?)', code, playerId, iso(ctx.now()));
}

/** 部屋のようす（受付中のお題は「賭けた/まだ」だけ、前回の結果は中身まで）。 */
export async function getRoom(ctx: GameCtx, playerId: string | null, code: string) {
  const room = await ctx.db.get<{ code: string; name: string; owner: string; max_members: number }>('SELECT * FROM room WHERE code = ?', code);
  if (!room) throw new GameError('部屋が見つかりません', 404);
  const members = await ctx.db.all<{ player_id: string; name: string | null }>(
    'SELECT m.player_id, p.name FROM room_member m JOIN player p ON p.id = m.player_id WHERE m.code = ? ORDER BY m.joined_at', code);
  const open = await ctx.db.get<{ id: number }>("SELECT id FROM odai WHERE status = 'open' ORDER BY close_at LIMIT 1");
  const last = await ctx.db.get<{ id: number; title: string; outcome: number; options: string }>(
    "SELECT id, title, outcome, options FROM odai WHERE status = 'settled' ORDER BY close_at DESC LIMIT 1");
  const ids = members.map((m) => m.player_id);
  const qs = ids.map(() => '?').join(',');
  const openBets = open && ids.length ? await ctx.db.all<{ player_id: string }>(`SELECT player_id FROM bet WHERE odai_id = ? AND player_id IN (${qs})`, open.id, ...ids) : [];
  const lastBets = last && ids.length ? await ctx.db.all<{ player_id: string; option: number; net: number; kind: string }>(
    `SELECT player_id, option, net, kind FROM bet WHERE odai_id = ? AND player_id IN (${qs})`, last.id, ...ids) : [];
  const hits = lastBets.filter((b) => b.option === last?.outcome).length;
  const mem = members.map((m, i) => {
    const lb = lastBets.find((b) => b.player_id === m.player_id);
    return {
      name: m.name ?? `村人${i + 1}`,
      me: m.player_id === playerId,
      betToday: openBets.some((b) => b.player_id === m.player_id),
      last: lb ? { option: lb.option, net: lb.net, hit: lb.option === last?.outcome, kind: lb.kind } : null,
    };
  });
  return {
    code: room.code,
    name: room.name,
    maxMembers: room.max_members,
    isMember: ids.includes(playerId ?? ''),
    members: mem,
    last: last ? { id: last.id, title: last.title, options: (JSON.parse(last.options) as OptionView[]).map((o) => o.label), outcome: last.outcome, players: lastBets.length, hits } : null,
  };
}

// ---------------------------------------------------------------- お題箱

export async function listBox(ctx: GameCtx, playerId: string | null) {
  const rows = await ctx.db.all<{ id: number; author_name: string; title: string; options: string; judge_method: string; result_at: string; genre: string; status: string; votes: number; created_at: string; adopted_odai: number | null }>(
    `SELECT b.*, (SELECT COUNT(DISTINCT network_key) FROM box_vote v WHERE v.box_id = b.id) AS votes
     FROM box b WHERE b.status IN ('visible', 'adopted') ORDER BY b.status = 'adopted', votes DESC, b.id DESC LIMIT 100`);
  const myVotes = playerId ? await ctx.db.all<{ box_id: number }>('SELECT box_id FROM box_vote WHERE player_id = ?', playerId) : [];
  const voted = new Set(myVotes.map((v) => v.box_id));
  return {
    items: rows.map((r) => ({
      id: r.id, authorName: r.author_name, title: r.title, options: JSON.parse(r.options) as string[], judgeMethod: r.judge_method,
      resultAt: r.result_at, genre: r.genre, status: r.status, votes: r.votes, voted: voted.has(r.id), adoptedOdai: r.adopted_odai,
    })),
    genres: ctx.words.genres,
  };
}

/** お題箱に投稿する（自動のふるいを通す）。 */
export async function submitBox(ctx: GameCtx, playerId: string, input: BoxInput) {
  await ensurePlayer(ctx, playerId);
  const p = await ctx.db.get<{ name: string | null }>('SELECT name FROM player WHERE id = ?', playerId);
  if (!p?.name) throw new GameError('お題を出すには名札が必要です（採用されたときに名前を出すため）');
  const today = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM box WHERE author = ? AND created_at >= ?', playerId, iso(ctx.now() - DAY_MS));
  if ((today?.n ?? 0) >= 3) throw new GameError('お題の投稿は1日3つまでです');
  const titles = [
    ...(await ctx.db.all<{ title: string }>("SELECT title FROM box WHERE status != 'rejected'")).map((r) => r.title),
    ...(await ctx.db.all<{ title: string }>('SELECT title FROM odai')).map((r) => r.title),
  ];
  const verdict = screenBox(input, titles, ctx.words, ctx.now());
  const r = await ctx.db.run(
    `INSERT INTO box (author, author_name, title, options, judge_method, result_at, genre, status, reject_reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    playerId, p.name, input.title.trim(), JSON.stringify(input.options.map((o) => o.trim()).filter(Boolean)), input.judgeMethod.trim(),
    input.resultAt, input.genre, verdict.ok ? 'visible' : 'rejected', verdict.ok ? null : verdict.reason, iso(ctx.now()),
  );
  return { id: r.lastId, ...verdict };
}

/** 「これで遊びたい」の票。1人1票、同じ回線のまとまりは1票に数える（集計側）。 */
export async function voteBox(ctx: GameCtx, who: Who, boxId: number): Promise<void> {
  const b = await ctx.db.get<{ status: string; author: string }>('SELECT status, author FROM box WHERE id = ?', boxId);
  if (!b || b.status !== 'visible') throw new GameError('このお題には投票できません', 404);
  if (b.author === who.playerId) throw new GameError('自分のお題には投票できません');
  const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM box_vote WHERE player_id = ? AND created_at >= ?', who.playerId, iso(ctx.now() - DAY_MS));
  if ((n?.n ?? 0) >= 10) throw new GameError('投票は1日10票までです');
  await ensurePlayer(ctx, who.playerId);
  await ctx.db.run('INSERT OR IGNORE INTO box_vote (box_id, player_id, network_key, created_at) VALUES (?, ?, ?, ?)', boxId, who.playerId, who.networkKey, iso(ctx.now()));
}

/** 通報。別々の回線のまとまりから3件たまったら自動で隠し、運営の確認待ちにする。 */
export async function reportBox(ctx: GameCtx, who: Who, boxId: number): Promise<void> {
  await ensurePlayer(ctx, who.playerId);
  const r = await ctx.db.run('INSERT OR IGNORE INTO box_report (box_id, player_id, network_key) VALUES (?, ?, ?)', boxId, who.playerId, who.networkKey);
  if (r.changes === 0) return;
  // 同じ回線のまとまりからの通報は1件に数える（クッキーを変えた連打で隠せないように。レビュー指摘6）
  await ctx.db.run('UPDATE box SET reports = (SELECT COUNT(DISTINCT network_key) FROM box_report WHERE box_id = ?) WHERE id = ?', boxId, boxId);
  await ctx.db.run("UPDATE box SET status = 'hidden' WHERE id = ? AND reports >= 3 AND status = 'visible'", boxId);
}

// ---------------------------------------------------------------- 管理

/** 日曜特番の判定（運営）。 */
export async function judgeSpecial(ctx: GameCtx, odaiId: number, outcome: number, note: string): Promise<void> {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o || o.kind !== 'special') throw new GameError('日曜特番のお題が見つかりません', 404);
  if (o.status !== 'judging') throw new GameError('このお題は判定待ちではありません');
  if (note.trim().length < 4) throw new GameError('判定の根拠（見たページや数値）を書いてください');
  await settleOdai(ctx, odaiId, outcome, note.trim());
}

/** お題箱のお題を、先の日曜特番に採用する（まだ公開前の日曜だけ）。 */
export async function adoptBox(ctx: GameCtx, boxId: number, date: string): Promise<number> {
  const b = await ctx.db.get<{ id: number; title: string; options: string; judge_method: string; genre: string; author_name: string; status: string; result_at: string }>('SELECT * FROM box WHERE id = ?', boxId);
  if (!b || b.status !== 'visible') throw new GameError('採用できるお題が見つかりません', 404);
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE date = ?', date);
  if (!o || o.kind !== 'special' || o.status !== 'scheduled') throw new GameError('公開前の日曜特番の日を選んでください');
  // 締切より前に結果が分かるお題を出すと、答えを知ったうえで賭けられてしまう（レビュー指摘5）
  if (!(ms(b.result_at) > ms(o.close_at))) throw new GameError('このお題は、結果が出る日時が特番の締切（21時）より前です。結果が締切のあとに出るお題を選んでください');
  if (ms(b.result_at) - ms(o.close_at) > 8 * DAY_MS) throw new GameError('このお題は、結果が出るまで締切から8日を超えます');
  const options = (JSON.parse(b.options) as string[]).map((label) => ({ label, icon: 'fuseda' }));
  await ctx.db.batch([
    {
      sql: `UPDATE odai SET title = ?, result_title = ?, options = ?, hint = ?, author_name = ?, judge_method = ?, box_id = ? WHERE id = ?`,
      params: [b.title, b.title, JSON.stringify(options), JSON.stringify({ genre: b.genre }), b.author_name, b.judge_method, b.id, o.id],
    },
    { sql: "UPDATE box SET status = 'adopted', adopted_odai = ? WHERE id = ?", params: [o.id, b.id] },
  ]);
  return o.id;
}

/** 管理画面の一覧（判定待ち・公開前の日曜・お題箱の審査待ち）。 */
export async function getAdmin(ctx: GameCtx) {
  const judging = await ctx.db.all<OdaiRow>("SELECT id, title, options, judge_method, close_at FROM odai WHERE status = 'judging' ORDER BY close_at");
  const sundays = await ctx.db.all<{ id: number; date: string; title: string; author_name: string }>(
    "SELECT id, date, title, author_name FROM odai WHERE kind = 'special' AND status = 'scheduled' ORDER BY date");
  const hidden = await ctx.db.all<{ id: number; title: string; reports: number }>("SELECT id, title, reports FROM box WHERE status = 'hidden' ORDER BY id");
  const box = await listBox(ctx, null);
  return {
    judging: judging.map((o) => ({ id: o.id, title: o.title, options: (JSON.parse(o.options) as OptionView[]).map((x) => x.label), judgeMethod: o.judge_method, closeAt: o.close_at })),
    sundays,
    hidden,
    box: box.items.filter((i) => i.status === 'visible'),
    recentGenres: (await ctx.db.all<{ hint: string }>("SELECT hint FROM odai WHERE kind = 'special' AND status != 'scheduled' ORDER BY date DESC LIMIT 4"))
      .map((r) => (JSON.parse(r.hint) as { genre?: string }).genre ?? ''),
  };
}

/** 隠したお題箱の投稿を戻す／却下する。 */
export async function moderateBox(ctx: GameCtx, boxId: number, action: 'restore' | 'reject'): Promise<void> {
  if (action === 'reject') {
    await ctx.db.run("UPDATE box SET status = 'rejected' WHERE id = ?", boxId);
    return;
  }
  // 戻すときは、それまでの通報を消して数を0にする（すぐまた隠れないように。レビュー指摘6）
  await ctx.db.batch([
    { sql: 'DELETE FROM box_report WHERE box_id = ?', params: [boxId] },
    { sql: "UPDATE box SET status = 'visible', reports = 0 WHERE id = ?", params: [boxId] },
  ]);
}
