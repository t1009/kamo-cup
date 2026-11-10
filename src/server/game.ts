/**
 * まさか中継のゲームの流れ（出題・賭け・締切・報告・確定・順位・ルーム・お題箱・ニュースの種・感想・数字）。
 * HTTP には依存しない。Node と Workers の両方から呼ぶ。
 *
 * お題の一生: scheduled（予約）→ open（受付中。前夜21時に公開）→ closed（締切。出来事を待ち、報告を受け付ける）
 *            → settling → settled（運営が確定）／ void（無効。全員に返す）
 */
import type { Db, Param } from './db.ts';
import { DEFAULT_POOL_CONFIG, displayOdds, humanShares, settle, validateStake, type PoolConfig, type Wager } from '../core/parimutuel.ts';
import { classifyResult, isLeastPopular, summarize, type ResultSummary } from '../core/rarity.ts';
import { applySybilFilter, type WagerSignal } from '../core/sybil.ts';
import { addDays, DAY_MS, FOG_BEFORE_MS, jstDate, seasonOf } from '../core/time.ts';
import { titleFor } from '../core/titles.ts';
import { duoPicks, fillTemplate, type DuoPick, type FilledOdai, type Template } from '../core/templates.ts';
import { classifyHeadline, parseFeed } from '../core/news.ts';
import { screenBox, type BoxInput, type WordLists } from './filters.ts';

export interface Words extends WordLists {
  namePrefix: string[];
  nameCore: string[];
  reasons: string[];
  feedbackChoices: string[];
}

export interface GameCtx {
  db: Db;
  templates: Template[];
  words: Words;
  now: () => number;
  /** 何日先まで、お題のない日を自動のひな形で埋めるか。 */
  aheadDays?: number;
  /** 順位表に載るのに必要な参加日数。 */
  minRankDays?: number;
  /** お試し運用の招待コード（空ならだれでも遊べる）。 */
  inviteCodes?: string[];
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
const ms = (s: string) => Date.parse(s);
/** 精算中のまま、これ以上たったら止まったとみなす。 */
const SETTLE_STUCK_MS = 10 * 60 * 1000;
/** 出題ポイント（D048。点数は仮）。 */
export const AUTHOR_POINTS = { post: 10, votes: 30, adopt: 300 } as const;
/** 出題ポイントの「票」の条件（別々の回線の数）。 */
export const VOTE_BONUS_NETWORKS = 5;

export type OdaiStatus = 'scheduled' | 'open' | 'closed' | 'settling' | 'settled' | 'void';

/** DB のお題の行。 */
export interface OdaiRow {
  id: number;
  kind: string;
  date: string;
  title: string;
  result_title: string;
  options: string;
  template: string | null;
  scene: string | null;
  category: string | null;
  event_label: string | null;
  judge_rule: string | null;
  source: string | null;
  params: string | null;
  hint: string;
  npc_picks: string;
  author_name: string | null;
  judge_method: string | null;
  box_id: number | null;
  publish_at: string;
  fog_at: string;
  close_at: string;
  status: OdaiStatus;
  outcome: number | null;
  judge_note: string | null;
  settled_at: string | null;
}

function poolCfg(optionCount: number): PoolConfig {
  return { ...DEFAULT_POOL_CONFIG, optionCount };
}

/** 日本時間の「11月12日」。 */
export function dateLabel(dateJst: string): string {
  return `${Number(dateJst.slice(5, 7))}月${Number(dateJst.slice(8, 10))}日`;
}

/** お題の日 D の公開時刻（前夜21時）。 */
export function publishAtFor(dateJst: string): number {
  return Date.parse(`${addDays(dateJst, -1)}T21:00:00+09:00`);
}

/** いま「次に公開される／公開中」のお題の日（日本時間の21時を過ぎたら翌日）。 */
export function currentOdaiDate(nowMs: number): string {
  return jstDate(nowMs + 3 * 60 * 60 * 1000);
}

function template(ctx: GameCtx, id: string): Template {
  const t = ctx.templates.find((x) => x.id === id);
  if (!t) throw new GameError(`ひな形が見つかりません: ${id}`, 404);
  return t;
}

// ---------------------------------------------------------------- 遊ぶ人・招待

export async function ensurePlayer(ctx: GameCtx, playerId: string): Promise<void> {
  await ctx.db.run('INSERT OR IGNORE INTO player (id, created_at) VALUES (?, ?)', playerId, iso(ctx.now()));
}

/** お試し運用中なら、招待された人かを確かめる。 */
async function requireInvited(ctx: GameCtx, playerId: string): Promise<void> {
  if (!ctx.inviteCodes?.length) return;
  const p = await ctx.db.get<{ invited: number }>('SELECT invited FROM player WHERE id = ?', playerId);
  if (!p?.invited) throw new GameError('いまは招待された人だけが遊べるお試し運用中です。招待コードを入れてください', 403);
}

/** 招待コードを入れる。 */
export async function redeemInvite(ctx: GameCtx, playerId: string, code: string): Promise<void> {
  if (!ctx.inviteCodes?.length) return;
  if (!ctx.inviteCodes.includes(code.trim())) throw new GameError('招待コードが違います');
  await ensurePlayer(ctx, playerId);
  await ctx.db.run('UPDATE player SET invited = 1 WHERE id = ?', playerId);
}

// ---------------------------------------------------------------- 傾向（どうでもいい記録の年鑑）

/** ひな形ごとの、これまでの答えの回数。 */
export async function trendCounts(ctx: GameCtx, templateId: string): Promise<number[]> {
  const t = template(ctx, templateId);
  const counts = new Array<number>(t.options.length).fill(0);
  const rows = await ctx.db.all<{ outcome: number }>("SELECT outcome FROM odai WHERE template = ? AND status = 'settled'", templateId);
  for (const r of rows) if (r.outcome !== null && r.outcome < counts.length) counts[r.outcome] = (counts[r.outcome] ?? 0) + 1;
  return counts;
}

/** 傾向の画面（ひな形ごとの内訳と最近の結果）。 */
export async function getTrends(ctx: GameCtx) {
  const out = [];
  for (const t of ctx.templates) {
    if (t.id === 'free') continue;
    const counts = await trendCounts(ctx, t.id);
    const recent = await ctx.db.all<{ id: number; date: string; title: string; outcome: number; event_label: string | null }>(
      "SELECT id, date, title, outcome, event_label FROM odai WHERE template = ? AND status = 'settled' ORDER BY date DESC LIMIT 8", t.id);
    out.push({
      id: t.id, category: t.category, title: t.title.replace(/\{[a-zA-Z0-9_]+\}/g, '〇〇'), options: t.options, counts,
      total: counts.reduce((a, b) => a + b, 0),
      recent: recent.map((r) => ({ id: r.id, date: r.date, label: r.event_label ?? r.title, answer: t.options[r.outcome] ?? '' })),
    });
  }
  return { templates: out };
}

// ---------------------------------------------------------------- 出題

export interface CreateOdaiInput {
  /** お題の日（日本時間 YYYY-MM-DD）。前夜21時に公開。 */
  date: string;
  templateId: string;
  values: Record<string, string>;
  /** 締切（ISO）。ひな形の closeRule が prevNight なら省略可。 */
  closeAt?: string;
  /** 出来事の説明（「11/12 18:00 試合開始」など）。 */
  eventLabel?: string;
  authorName?: string;
  boxId?: number | null;
}

/** お題を作る（運営・自動・お題箱の採用）。同じ日に予約があれば差し替える。 */
export async function createOdai(ctx: GameCtx, input: CreateOdaiInput): Promise<number> {
  const t = template(ctx, input.templateId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new GameError('日付が正しくありません');
  const exists = await ctx.db.get<{ id: number; status: string }>('SELECT id, status FROM odai WHERE date = ?', input.date);
  if (exists && exists.status !== 'scheduled') throw new GameError('その日のお題はもう公開されています');
  let filled: FilledOdai;
  try {
    filled = fillTemplate(t, { ...input.values, dateLabel: dateLabel(input.date) });
  } catch (e) {
    throw new GameError((e as Error).message);
  }
  const publish = publishAtFor(input.date);
  const close = t.closeRule === 'prevNight' && !input.closeAt ? Date.parse(`${addDays(input.date, -1)}T23:59:00+09:00`) : Date.parse(input.closeAt ?? '');
  if (!Number.isFinite(close)) throw new GameError('締切を入れてください（出来事が始まる直前）');
  if (close <= publish + 60 * 60 * 1000) throw new GameError('締切は公開（前夜21時）より1時間以上あとにしてください');
  if (close > publish + 2 * DAY_MS) throw new GameError('締切は公開から48時間以内にしてください');
  if (close <= ctx.now()) throw new GameError('締切がもう過ぎています', 410);
  const picks = duoPicks(filled.options, t.prior, await trendCounts(ctx, t.id));
  const row = {
    kind: 'real', date: input.date, title: filled.title, result_title: filled.resultTitle,
    options: JSON.stringify(filled.options.map((label) => ({ label }))), template: t.id, scene: t.scene,
    category: t.category, event_label: input.eventLabel?.trim() || null, judge_rule: filled.rule, source: filled.judge,
    params: JSON.stringify(filled.params), hint: JSON.stringify({ category: t.category }), npc_picks: JSON.stringify(picks),
    author_name: input.authorName ?? '運営', judge_method: filled.judge, box_id: input.boxId ?? null,
    publish_at: iso(publish), fog_at: iso(close - FOG_BEFORE_MS), close_at: iso(close),
  };
  if (exists) {
    await ctx.db.run(
      `UPDATE odai SET kind=?, title=?, result_title=?, options=?, template=?, scene=?, category=?, event_label=?, judge_rule=?, source=?, params=?,
       hint=?, npc_picks=?, author_name=?, judge_method=?, box_id=?, publish_at=?, fog_at=?, close_at=? WHERE id = ? AND status = 'scheduled'`,
      row.kind, row.title, row.result_title, row.options, row.template, row.scene, row.category, row.event_label, row.judge_rule, row.source, row.params,
      row.hint, row.npc_picks, row.author_name, row.judge_method, row.box_id, row.publish_at, row.fog_at, row.close_at, exists.id,
    );
    return exists.id;
  }
  const last = await ctx.db.get<{ id: number }>('SELECT MAX(id) AS id FROM odai');
  const id = (last?.id ?? 0) + 1;
  const r = await ctx.db.run(
    `INSERT OR IGNORE INTO odai (id, kind, date, title, result_title, options, template, scene, category, event_label, judge_rule, source, params,
      hint, npc_picks, author_name, judge_method, box_id, publish_at, fog_at, close_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
    id, row.kind, row.date, row.title, row.result_title, row.options, row.template, row.scene, row.category, row.event_label, row.judge_rule, row.source,
    row.params, row.hint, row.npc_picks, row.author_name, row.judge_method, row.box_id, row.publish_at, row.fog_at, row.close_at,
  );
  if (r.changes === 0) throw new GameError('お題を作れませんでした（同じ日に同時に作られた可能性があります）', 409);
  return id;
}

/** お題が入っていない日を、自動で出せるひな形（天気など）で埋める。 */
export async function ensureSchedule(ctx: GameCtx): Promise<void> {
  const start = currentOdaiDate(ctx.now());
  const autos = ctx.templates.filter((t) => t.auto);
  if (!autos.length) return;
  for (let i = 0; i < (ctx.aheadDays ?? 2); i++) {
    const date = addDays(start, i);
    if (await ctx.db.get('SELECT id FROM odai WHERE date = ?', date)) continue;
    const t = autos[Number(date.replace(/-/g, '')) % autos.length]!;
    try {
      await createOdai(ctx, { date, templateId: t.id, values: {}, authorName: '運営' });
    } catch (e) {
      // 409: 同時に作られた／410: 締切がもう過ぎた日（昼に起動したときの、きょうの分）
      if (!(e instanceof GameError && (e.status === 409 || e.status === 410))) throw e;
    }
  }
}

// ---------------------------------------------------------------- 時間の流れ

/**
 * 時間を進める（Cron / 見回り。何度呼んでも安全）。
 * 1. お題のない日を埋める 2. 公開時刻を過ぎた予約を受付中に 3. 締切を過ぎた受付中を締める 4. 止まった精算を戻す
 * 確定は運営が行うので、ここでは精算しない。
 */
export async function tick(ctx: GameCtx): Promise<{ opened: number[]; closed: number[] }> {
  await ensureSchedule(ctx);
  const now = iso(ctx.now());
  const toOpen = await ctx.db.all<{ id: number }>("SELECT id FROM odai WHERE status = 'scheduled' AND publish_at <= ?", now);
  await ctx.db.run("UPDATE odai SET status = 'open' WHERE status = 'scheduled' AND publish_at <= ?", now);
  const toClose = await ctx.db.all<{ id: number }>("SELECT id FROM odai WHERE status = 'open' AND close_at <= ?", now);
  await ctx.db.run("UPDATE odai SET status = 'closed' WHERE status = 'open' AND close_at <= ?", now);
  await ctx.db.run("UPDATE odai SET status = 'closed', settled_at = NULL WHERE status = 'settling' AND settled_at < ?", iso(ctx.now() - SETTLE_STUCK_MS));
  return { opened: toOpen.map((r) => r.id), closed: toClose.map((r) => r.id) };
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
  const options = JSON.parse(o.options) as Array<{ label: string }>;
  if (!Number.isInteger(input.option) || input.option < 0 || input.option >= options.length) throw new GameError('選択肢が正しくありません');
  const stakeErr = validateStake(input.stake);
  if (stakeErr) throw new GameError(stakeErr);
  const reason = input.reason ?? null;
  if (reason !== null && !ctx.words.reasons.includes(reason)) throw new GameError('理屈ふだが正しくありません');
  await ensurePlayer(ctx, who.playerId);
  await requireInvited(ctx, who.playerId);
  // 判定から書き込みまでの間に締切が来ても札が入らないよう、受付中であることを書き込みの条件にする
  const r = await ctx.db.run(
    `INSERT OR IGNORE INTO bet (odai_id, player_id, option, stake, reason, device_id, network_key, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM odai WHERE id = ? AND status = 'open' AND close_at > ?)`,
    o.id, who.playerId, input.option, input.stake, reason, who.deviceId, who.networkKey, iso(now), o.id, iso(now),
  );
  if (r.changes === 0) {
    if (await ctx.db.get('SELECT 1 AS x FROM bet WHERE odai_id = ? AND player_id = ?', o.id, who.playerId)) {
      throw new GameError('このお題にはもう賭けています（1題に1回まで）', 409);
    }
    throw new GameError('このお題の受付は終わりました');
  }
}

// ---------------------------------------------------------------- 報告と確定

/** 結果を報告する（名札のある人だけ。締切のあと、確定の前）。 */
export async function submitReport(ctx: GameCtx, who: Who, odaiId: number, option: number, evidence: string): Promise<void> {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o) throw new GameError('お題が見つかりません', 404);
  if (o.status !== 'closed') throw new GameError('いまは報告を受け付けていません（締切のあと、確定の前だけ）');
  const options = JSON.parse(o.options) as Array<{ label: string }>;
  if (!Number.isInteger(option) || option < 0 || option >= options.length) throw new GameError('答えが正しくありません');
  const ev = evidence.trim();
  if (ev.length < 4) throw new GameError('根拠を書いてください（公式記録のページ、見逃し配信の時刻など）');
  if (ev.length > 300) throw new GameError('根拠は300文字までにしてください');
  await ensurePlayer(ctx, who.playerId);
  await requireInvited(ctx, who.playerId);
  const p = await ctx.db.get<{ nameplate_at: string | null }>('SELECT nameplate_at FROM player WHERE id = ?', who.playerId);
  if (!p?.nameplate_at) throw new GameError('報告するには名札が必要です（順位の画面で、名前を選ぶだけで作れます）', 403);
  const r = await ctx.db.run(
    'INSERT OR IGNORE INTO report (odai_id, player_id, option, evidence, network_key, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    odaiId, who.playerId, option, ev, who.networkKey, iso(ctx.now()),
  );
  if (r.changes === 0) throw new GameError('このお題には、もう報告しています', 409);
}

interface BetRow {
  odai_id: number;
  player_id: string;
  option: number;
  stake: number;
  device_id: string;
  network_key: string;
  countable: number | null;
  payout: number | null;
  net: number | null;
  kind: string | null;
  streak: number | null;
}

/** 運営が結果を確定する（精算）。 */
export async function confirmResult(ctx: GameCtx, odaiId: number, outcome: number, note: string): Promise<void> {
  if (note.trim().length < 4) throw new GameError('確定の根拠（見た記録とその値）を書いてください');
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o) throw new GameError('お題が見つかりません', 404);
  if (o.status !== 'closed') throw new GameError('締切のあと、確定の前のお題だけ確定できます');
  const options = JSON.parse(o.options) as Array<{ label: string }>;
  if (!Number.isInteger(outcome) || outcome < 0 || outcome >= options.length) throw new GameError('結果が正しくありません');
  // 同時に2か所から精算しないよう、先に「精算中」にできた側だけが進む（D030）
  const claim = await ctx.db.run("UPDATE odai SET status = 'settling', settled_at = ? WHERE id = ? AND status = 'closed'", iso(ctx.now()), odaiId);
  if (claim.changes !== 1) return;
  try {
    await settleClaimed(ctx, o, outcome, note.trim());
  } catch (e) {
    await ctx.db.run("UPDATE odai SET status = 'closed', settled_at = NULL WHERE id = ?", odaiId);
    throw e;
  }
}

async function settleClaimed(ctx: GameCtx, o: OdaiRow, outcome: number, note: string): Promise<void> {
  const odaiId = o.id;
  const options = JSON.parse(o.options) as Array<{ label: string }>;
  const bets = await ctx.db.all<BetRow>('SELECT * FROM bet WHERE odai_id = ?', odaiId);
  const wagers: Wager[] = bets.map((b) => ({ playerId: b.player_id, option: b.option, stake: b.stake, kind: 'human' }));
  const signals: WagerSignal[] = bets.map((b) => ({ playerId: b.player_id, deviceId: b.device_id, networkKey: b.network_key }));
  const s = settle(poolCfg(options.length), applySybilFilter(wagers, signals), outcome);
  const leastPopular = isLeastPopular(s.optionCounts, outcome);

  // 連続的中（D1 の変数上限のため、人数ぶんの IN にしない）
  const rows = await ctx.db.all<{ id: string; streak: number }>('SELECT p.id, p.streak FROM player p JOIN bet b ON b.player_id = p.id WHERE b.odai_id = ?', odaiId);
  const cur = new Map(rows.map((r) => [r.id, r.streak]));
  const newStreak = new Map<string, number>();
  for (const r of s.results) newStreak.set(r.playerId, r.hit ? (cur.get(r.playerId) ?? 0) + 1 : 0);
  const counted = s.results.filter((r) => r.countable).map((r) => newStreak.get(r.playerId) ?? 0);
  const holders: Record<number, number> = {};
  for (let d = 1; d <= Math.max(0, ...counted); d++) holders[d] = counted.filter((x) => x >= d).length;

  const season = seasonOf(o.date);
  const now = iso(ctx.now());
  const stmts: Array<{ sql: string; params: Param[] }> = [];
  for (const r of s.results) {
    const kind = r.countable ? classifyResult(r.hit, s.hitCount, s.humanCount, leastPopular) : r.hit ? 'atari' : s.hitCount === 0 ? 'zenmetsu' : 'hazure';
    const st = newStreak.get(r.playerId) ?? 0;
    stmts.push({ sql: 'UPDATE bet SET countable = ?, payout = ?, net = ?, kind = ?, streak = ? WHERE odai_id = ? AND player_id = ?', params: [r.countable ? 1 : 0, r.payout, r.net, kind, st, odaiId, r.playerId] });
    stmts.push({ sql: 'UPDATE player SET days_played = days_played + 1, streak = ?, best_streak = MAX(best_streak, ?) WHERE id = ?', params: [st, st, r.playerId] });
    if (r.countable) {
      stmts.push({
        sql: `INSERT INTO season_score (season, player_id, total, days, hits, masaka) VALUES (?, ?, ?, 1, ?, ?)
              ON CONFLICT(season, player_id) DO UPDATE SET total = total + excluded.total, days = days + 1, hits = hits + excluded.hits, masaka = masaka + excluded.masaka`,
        params: [season, r.playerId, r.net, r.hit ? 1 : 0, kind === 'masaka' || kind === 'hitori' ? 1 : 0],
      });
    }
  }
  // 参加しなかった人の連続は途切れる
  stmts.push({ sql: 'UPDATE player SET streak = 0 WHERE streak > 0 AND id NOT IN (SELECT player_id FROM bet WHERE odai_id = ?)', params: [odaiId] });
  // 確定と同じ報告をした人は「見届け人」の回数が増える
  stmts.push({ sql: 'UPDATE player SET witness = witness + 1 WHERE id IN (SELECT player_id FROM report WHERE odai_id = ? AND option = ?)', params: [odaiId, outcome] });
  stmts.push({
    sql: 'INSERT INTO odai_result (odai_id, option_counts, final_odds, human_count, hit_count, multiplier, streak_holders) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [odaiId, JSON.stringify(s.optionCounts), JSON.stringify(s.finalOdds.map((x) => Math.round(x * 10) / 10)), s.humanCount, s.hitCount, s.multiplier, JSON.stringify(holders)],
  });
  stmts.push({ sql: "UPDATE odai SET status = 'settled', outcome = ?, judge_note = ?, settled_at = ? WHERE id = ?", params: [outcome, note, now, odaiId] });
  await ctx.db.batch(stmts);
}

/** お題を無効にして、全員に返す（出来事が起きなかった・判定できない）。連続的中は途切れさせない。 */
export async function voidOdai(ctx: GameCtx, odaiId: number, note: string): Promise<void> {
  if (note.trim().length < 4) throw new GameError('無効にする理由を書いてください');
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o) throw new GameError('お題が見つかりません', 404);
  if (!['open', 'closed'].includes(o.status)) throw new GameError('受付中か、締切のあとのお題だけ無効にできます');
  await ctx.db.batch([
    { sql: "UPDATE bet SET payout = stake, net = 0, kind = 'void', countable = 0 WHERE odai_id = ?", params: [odaiId] },
    { sql: "UPDATE odai SET status = 'void', judge_note = ?, settled_at = ? WHERE id = ?", params: [note.trim(), iso(ctx.now()), odaiId] },
  ]);
}

// ---------------------------------------------------------------- 画面に返す形

function odaiView(o: OdaiRow) {
  return {
    id: o.id, date: o.date, title: o.title, resultTitle: o.result_title,
    options: (JSON.parse(o.options) as Array<{ label: string }>).map((x) => x.label),
    category: o.category, scene: o.scene, template: o.template, eventLabel: o.event_label,
    judgeRule: o.judge_rule, source: o.source, authorName: o.author_name,
    npcPicks: JSON.parse(o.npc_picks) as DuoPick[],
    publishAt: o.publish_at, fogAt: o.fog_at, closeAt: o.close_at, status: o.status,
  };
}

/** きょうの画面（受付中のお題、報告待ち、直近の結果）。結果は出さない。 */
export async function getToday(ctx: GameCtx, playerId: string | null) {
  const now = ctx.now();
  const open = await ctx.db.all<OdaiRow>("SELECT * FROM odai WHERE status = 'open' ORDER BY close_at");
  const closed = await ctx.db.all<OdaiRow>("SELECT * FROM odai WHERE status IN ('closed', 'settling') ORDER BY close_at");
  const recent = await ctx.db.all<{ id: number; title: string; status: string }>("SELECT id, title, status FROM odai WHERE status IN ('settled', 'void') ORDER BY settled_at DESC LIMIT 3");
  const next = await ctx.db.get<OdaiRow>("SELECT * FROM odai WHERE status = 'scheduled' ORDER BY publish_at LIMIT 1");
  const me = playerId ? await ctx.db.get<{ name: string | null; nameplate_at: string | null; invited: number }>('SELECT name, nameplate_at, invited FROM player WHERE id = ?', playerId) : undefined;

  const views = [];
  for (const o of open) {
    const bets = await ctx.db.all<{ option: number; stake: number; player_id: string; reason: string | null }>('SELECT option, stake, player_id, reason FROM bet WHERE odai_id = ?', o.id);
    const n = (JSON.parse(o.options) as unknown[]).length;
    const wagers: Wager[] = bets.map((b) => ({ playerId: b.player_id, option: b.option, stake: b.stake, kind: 'human' }));
    const fog = now >= ms(o.fog_at);
    const mine = playerId ? bets.find((b) => b.player_id === playerId) : undefined;
    views.push({
      ...odaiView(o), participants: bets.length, fog,
      odds: fog ? null : displayOdds(poolCfg(n), wagers).map((x) => Math.round(x * 10) / 10),
      shares: fog ? null : humanShares(poolCfg(n), wagers),
      trend: o.template ? await trendCounts(ctx, o.template) : [],
      mine: mine ? { option: mine.option, stake: mine.stake, reason: mine.reason } : null,
    });
  }
  const judging = [];
  for (const o of closed) {
    const mine = playerId ? await ctx.db.get<{ option: number; stake: number }>('SELECT option, stake FROM bet WHERE odai_id = ? AND player_id = ?', o.id, playerId) : undefined;
    const myReport = playerId ? await ctx.db.get('SELECT 1 AS x FROM report WHERE odai_id = ? AND player_id = ?', o.id, playerId) : undefined;
    const reports = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM report WHERE odai_id = ?', o.id);
    judging.push({ ...odaiView(o), mine: mine ?? null, reported: !!myReport, reports: reports?.n ?? 0 });
  }
  return {
    open: views,
    judging,
    recent,
    next: next ? { date: next.date, publishAt: next.publish_at, title: next.title } : null,
    me: { hasNameplate: !!me?.nameplate_at, name: me?.name ?? null, needInvite: !!ctx.inviteCodes?.length && !me?.invited },
    reasons: ctx.words.reasons,
    serverNow: iso(now),
  };
}

/** 確定したお題の結果。 */
export async function getResult(ctx: GameCtx, odaiId: number, playerId: string | null) {
  const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', odaiId);
  if (!o || o.status === 'scheduled') throw new GameError('結果が見つかりません', 404);
  const base = odaiView(o);
  const next = await ctx.db.get<{ id: number; title: string; close_at: string }>("SELECT id, title, close_at FROM odai WHERE status = 'open' ORDER BY close_at LIMIT 1");
  if (o.status === 'void') return { ...base, judgeNote: o.judge_note, next: next ?? null };
  if (o.status !== 'settled') return { ...base, next: next ?? null };
  const res = await ctx.db.get<{ option_counts: string; final_odds: string; human_count: number; hit_count: number; multiplier: number; streak_holders: string }>('SELECT * FROM odai_result WHERE odai_id = ?', odaiId);
  if (!res) throw new GameError('結果が見つかりません', 404);
  const optionCounts = JSON.parse(res.option_counts) as number[];
  const holders = JSON.parse(res.streak_holders) as Record<string, number>;
  const outcome = o.outcome!;
  let mine: (ResultSummary & { option: number; stake: number; payout: number; net: number }) | null = null;
  if (playerId) {
    const bets = await ctx.db.all<BetRow>('SELECT * FROM bet WHERE odai_id = ?', odaiId);
    const b = bets.find((x) => x.player_id === playerId);
    if (b) {
      const results = bets.map((x) => ({ playerId: x.player_id, option: x.option, stake: x.stake, kind: 'human' as const, countable: x.countable === 1, hit: x.option === outcome, payout: x.payout ?? 0, net: x.net ?? 0 }));
      const s = { winningOption: outcome, multiplier: res.multiplier, humanCount: res.human_count, hitCount: res.hit_count, npcCount: 0, npcHitCount: 0, finalOdds: JSON.parse(res.final_odds) as number[], optionCounts, results };
      const st = b.streak ?? 0;
      const sum = summarize(s, playerId, st > 0 ? { days: st, holders: holders[String(st)] ?? 1 } : null);
      if (sum) mine = { ...sum, option: b.option, stake: b.stake, payout: b.payout ?? 0, net: b.net ?? 0 };
    }
  }
  const reports = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM report WHERE odai_id = ?', odaiId);
  return {
    ...base, outcome, answer: base.options[outcome] ?? '', optionCounts,
    finalOdds: JSON.parse(res.final_odds) as number[], humanCount: res.human_count, hitCount: res.hit_count,
    multiplier: Math.round(res.multiplier * 10) / 10, leastPopular: isLeastPopular(optionCounts, outcome),
    judgeNote: o.judge_note, reportCount: reports?.n ?? 0,
    npcPicks: base.npcPicks.map((n) => ({ ...n, hit: n.option === outcome })),
    mine, next: next ?? null,
  };
}

/** 季節の順位（予想）と出題者ランキング、自分の成績。 */
export async function getRank(ctx: GameCtx, playerId: string | null) {
  const season = seasonOf(currentOdaiDate(ctx.now()));
  const minDays = ctx.minRankDays ?? 14;
  const rows = await ctx.db.all<{ player_id: string; name: string; total: number; days: number; hits: number; masaka: number; best_streak: number }>(
    `SELECT s.player_id, p.name, s.total, s.days, s.hits, s.masaka, p.best_streak FROM season_score s JOIN player p ON p.id = s.player_id
     WHERE s.season = ? AND p.nameplate_at IS NOT NULL AND s.days >= ? ORDER BY s.total DESC, s.days DESC LIMIT 50`, season, minDays);
  const board = rows.map((r, i) => ({
    rank: i + 1, name: r.name, total: r.total, days: r.days, hits: r.hits, masaka: r.masaka,
    title: titleFor({ days: r.days, hits: r.hits, masaka: r.masaka, total: r.total, bestStreak: r.best_streak }), me: r.player_id === playerId,
  }));
  const authors = await ctx.db.all<{ id: string; name: string; author_points: number }>(
    'SELECT id, name, author_points FROM player WHERE nameplate_at IS NOT NULL AND author_points > 0 ORDER BY author_points DESC LIMIT 20');
  let me = null;
  if (playerId) {
    const p = await ctx.db.get<{ name: string | null; nameplate_at: string | null; streak: number; best_streak: number; author_points: number; witness: number }>(
      'SELECT name, nameplate_at, streak, best_streak, author_points, witness FROM player WHERE id = ?', playerId);
    const s = await ctx.db.get<{ total: number; days: number; hits: number; masaka: number }>('SELECT total, days, hits, masaka FROM season_score WHERE season = ? AND player_id = ?', season, playerId);
    const stats = { days: s?.days ?? 0, hits: s?.hits ?? 0, masaka: s?.masaka ?? 0, total: s?.total ?? 0, bestStreak: p?.best_streak ?? 0 };
    me = { name: p?.name ?? null, hasNameplate: !!p?.nameplate_at, streak: p?.streak ?? 0, authorPoints: p?.author_points ?? 0, witness: p?.witness ?? 0, ...stats, title: titleFor(stats), needDays: Math.max(0, minDays - stats.days) };
  }
  return {
    season, minDays, board,
    authors: authors.map((a, i) => ({ rank: i + 1, name: a.name, points: a.author_points, me: a.id === playerId })),
    me, namePrefix: ctx.words.namePrefix, nameCore: ctx.words.nameCore,
  };
}

/** 名札を作る（表示名はことばの組み合わせから選ぶだけ）。 */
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

export async function listMyRooms(ctx: GameCtx, playerId: string | null) {
  if (!playerId) return { rooms: [] };
  const rooms = await ctx.db.all<{ code: string; name: string; members: number }>(
    `SELECT r.code, r.name, (SELECT COUNT(*) FROM room_member x WHERE x.code = r.code) AS members
     FROM room r JOIN room_member m ON m.code = r.code WHERE m.player_id = ? ORDER BY m.joined_at DESC`, playerId);
  return { rooms };
}

export async function joinRoom(ctx: GameCtx, playerId: string, code: string): Promise<void> {
  const room = await ctx.db.get<{ max_members: number }>('SELECT max_members FROM room WHERE code = ?', code);
  if (!room) throw new GameError('部屋が見つかりません', 404);
  if (await ctx.db.get('SELECT 1 AS x FROM room_member WHERE code = ? AND player_id = ?', code, playerId)) return;
  const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM room_member WHERE code = ?', code);
  if ((n?.n ?? 0) >= room.max_members) throw new GameError(`この部屋は${room.max_members}人でいっぱいです`);
  await ensurePlayer(ctx, playerId);
  await ctx.db.run('INSERT INTO room_member (code, player_id, joined_at) VALUES (?, ?, ?)', code, playerId, iso(ctx.now()));
}

export async function getRoom(ctx: GameCtx, playerId: string | null, code: string) {
  const room = await ctx.db.get<{ code: string; name: string; max_members: number }>('SELECT * FROM room WHERE code = ?', code);
  if (!room) throw new GameError('部屋が見つかりません', 404);
  const members = await ctx.db.all<{ player_id: string; name: string | null }>('SELECT m.player_id, p.name FROM room_member m JOIN player p ON p.id = m.player_id WHERE m.code = ? ORDER BY m.joined_at', code);
  const open = await ctx.db.get<{ id: number }>("SELECT id FROM odai WHERE status = 'open' ORDER BY close_at LIMIT 1");
  const last = await ctx.db.get<{ id: number; title: string; outcome: number; options: string }>("SELECT id, title, outcome, options FROM odai WHERE status = 'settled' ORDER BY settled_at DESC LIMIT 1");
  const ids = members.map((m) => m.player_id);
  const qs = ids.map(() => '?').join(',');
  const openBets = open && ids.length ? await ctx.db.all<{ player_id: string }>(`SELECT player_id FROM bet WHERE odai_id = ? AND player_id IN (${qs})`, open.id, ...ids) : [];
  const lastBets = last && ids.length ? await ctx.db.all<{ player_id: string; option: number; net: number }>(`SELECT player_id, option, net FROM bet WHERE odai_id = ? AND player_id IN (${qs})`, last.id, ...ids) : [];
  return {
    code: room.code, name: room.name, maxMembers: room.max_members, isMember: ids.includes(playerId ?? ''),
    members: members.map((m, i) => {
      const lb = lastBets.find((b) => b.player_id === m.player_id);
      return { name: m.name ?? `視聴者${i + 1}`, me: m.player_id === playerId, betToday: openBets.some((b) => b.player_id === m.player_id), last: lb ? { option: lb.option, net: lb.net, hit: lb.option === last?.outcome } : null };
    }),
    last: last ? { id: last.id, title: last.title, options: (JSON.parse(last.options) as Array<{ label: string }>).map((o) => o.label), outcome: last.outcome, players: lastBets.length, hits: lastBets.filter((b) => b.option === last.outcome).length } : null,
  };
}

// ---------------------------------------------------------------- お題箱と出題ポイント（D048）

async function awardAuthor(ctx: GameCtx, playerId: string, boxId: number, kind: keyof typeof AUTHOR_POINTS): Promise<void> {
  const points = AUTHOR_POINTS[kind];
  await ctx.db.batch([
    { sql: 'INSERT INTO author_point (player_id, box_id, kind, points, created_at) VALUES (?, ?, ?, ?, ?)', params: [playerId, boxId, kind, points, iso(ctx.now())] },
    { sql: 'UPDATE player SET author_points = author_points + ? WHERE id = ?', params: [points, playerId] },
  ]);
}

/** そのお題で出したポイントを取り消す（隠れた・却下）。 */
async function revokeAuthor(ctx: GameCtx, boxId: number): Promise<void> {
  const rows = await ctx.db.all<{ id: number; player_id: string; points: number }>('SELECT id, player_id, points FROM author_point WHERE box_id = ? AND revoked = 0', boxId);
  if (!rows.length) return;
  await ctx.db.batch(rows.flatMap((r) => [
    { sql: 'UPDATE author_point SET revoked = 1 WHERE id = ?', params: [r.id] },
    { sql: 'UPDATE player SET author_points = MAX(0, author_points - ?) WHERE id = ?', params: [r.points, r.player_id] },
  ]));
}

export async function listBox(ctx: GameCtx, playerId: string | null) {
  const rows = await ctx.db.all<{ id: number; author_name: string; title: string; options: string; judge_method: string; result_at: string; genre: string; status: string; votes: number; adopted_odai: number | null }>(
    `SELECT b.*, (SELECT COUNT(DISTINCT network_key) FROM box_vote v WHERE v.box_id = b.id) AS votes
     FROM box b WHERE b.status IN ('visible', 'adopted') ORDER BY b.status = 'adopted', votes DESC, b.id DESC LIMIT 100`);
  const myVotes = playerId ? await ctx.db.all<{ box_id: number }>('SELECT box_id FROM box_vote WHERE player_id = ?', playerId) : [];
  const voted = new Set(myVotes.map((v) => v.box_id));
  const seeds = await ctx.db.all<{ id: number; title: string; url: string; source: string; flag: string | null }>('SELECT id, title, url, source, flag FROM news_seed ORDER BY fetched_at DESC, id DESC LIMIT 12');
  return {
    items: rows.map((r) => ({ id: r.id, authorName: r.author_name, title: r.title, options: JSON.parse(r.options) as string[], judgeMethod: r.judge_method, resultAt: r.result_at, genre: r.genre, status: r.status, votes: r.votes, voted: voted.has(r.id), adoptedOdai: r.adopted_odai })),
    genres: ctx.words.genres,
    seeds,
    points: AUTHOR_POINTS,
  };
}

/** お題箱に投稿する（自動のふるいを通す）。通れば出題ポイント（1日1回まで）。 */
export async function submitBox(ctx: GameCtx, playerId: string, input: BoxInput & { newsId?: number | null }) {
  await ensurePlayer(ctx, playerId);
  await requireInvited(ctx, playerId);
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
    'INSERT INTO box (author, author_name, title, options, judge_method, result_at, genre, status, reject_reason, created_at, news_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    playerId, p.name, input.title.trim(), JSON.stringify(input.options.map((o) => o.trim()).filter(Boolean)), input.judgeMethod.trim(),
    input.resultAt, input.genre, verdict.ok ? 'visible' : 'rejected', verdict.ok ? null : verdict.reason, iso(ctx.now()), input.newsId ?? null,
  );
  let awarded = 0;
  if (verdict.ok) {
    const posted = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM author_point WHERE player_id = ? AND kind = 'post' AND created_at >= ?", playerId, iso(ctx.now() - DAY_MS));
    if ((posted?.n ?? 0) === 0) {
      await awardAuthor(ctx, playerId, r.lastId, 'post');
      awarded = AUTHOR_POINTS.post;
    }
  }
  return { id: r.lastId, ...verdict, awarded };
}

/** 「これで遊びたい」の票。別々の回線から5票で、出題者に出題ポイント。 */
export async function voteBox(ctx: GameCtx, who: Who, boxId: number): Promise<void> {
  const b = await ctx.db.get<{ status: string; author: string; vote_bonus: number }>('SELECT status, author, vote_bonus FROM box WHERE id = ?', boxId);
  if (!b || b.status !== 'visible') throw new GameError('このお題には投票できません', 404);
  if (b.author === who.playerId) throw new GameError('自分のお題には投票できません');
  const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM box_vote WHERE player_id = ? AND created_at >= ?', who.playerId, iso(ctx.now() - DAY_MS));
  if ((n?.n ?? 0) >= 10) throw new GameError('投票は1日10票までです');
  await ensurePlayer(ctx, who.playerId);
  await ctx.db.run('INSERT OR IGNORE INTO box_vote (box_id, player_id, network_key, created_at) VALUES (?, ?, ?, ?)', boxId, who.playerId, who.networkKey, iso(ctx.now()));
  if (!b.vote_bonus) {
    const nets = await ctx.db.get<{ n: number }>('SELECT COUNT(DISTINCT network_key) AS n FROM box_vote WHERE box_id = ?', boxId);
    if ((nets?.n ?? 0) >= VOTE_BONUS_NETWORKS) {
      const claim = await ctx.db.run('UPDATE box SET vote_bonus = 1 WHERE id = ? AND vote_bonus = 0', boxId);
      if (claim.changes === 1) await awardAuthor(ctx, b.author, boxId, 'votes');
    }
  }
}

/** 通報。別々の回線のまとまりから3件で隠し、出題ポイントを取り消す。 */
export async function reportBox(ctx: GameCtx, who: Who, boxId: number): Promise<void> {
  await ensurePlayer(ctx, who.playerId);
  const r = await ctx.db.run('INSERT OR IGNORE INTO box_report (box_id, player_id, network_key) VALUES (?, ?, ?)', boxId, who.playerId, who.networkKey);
  if (r.changes === 0) return;
  await ctx.db.run('UPDATE box SET reports = (SELECT COUNT(DISTINCT network_key) FROM box_report WHERE box_id = ?) WHERE id = ?', boxId, boxId);
  const hid = await ctx.db.run("UPDATE box SET status = 'hidden' WHERE id = ? AND reports >= 3 AND status = 'visible'", boxId);
  if (hid.changes === 1) await revokeAuthor(ctx, boxId);
}

// ---------------------------------------------------------------- ニュースの種（D047）

/**
 * ニュースの見出しを取り込む。
 * @param feeds 取り込む元（名前と、取ってきた RSS/Atom の文字列）
 */
export async function importNews(ctx: GameCtx, feeds: Array<{ source: string; xml: string }>): Promise<{ added: number; dropped: number }> {
  let added = 0;
  let dropped = 0;
  for (const f of feeds) {
    for (const item of parseFeed(f.xml)) {
      const c = classifyHeadline(item.title, ctx.words.banned);
      if (c === 'drop') {
        dropped++;
        continue;
      }
      const r = await ctx.db.run('INSERT OR IGNORE INTO news_seed (title, url, source, published_at, fetched_at, flag) VALUES (?, ?, ?, ?, ?, ?)',
        item.title, item.url, f.source, item.publishedAt, iso(ctx.now()), c === 'politics' ? 'politics' : null);
      added += r.changes;
    }
  }
  // 古い種は2週間で消す
  await ctx.db.run('DELETE FROM news_seed WHERE fetched_at < ?', iso(ctx.now() - 14 * DAY_MS));
  return { added, dropped };
}

// ---------------------------------------------------------------- 感想と数字（D042）

export async function submitFeedback(ctx: GameCtx, playerId: string, choices: string[], text: string, odaiId: number | null): Promise<void> {
  const ok = choices.filter((c) => ctx.words.feedbackChoices.includes(c));
  const t = text.trim().slice(0, 400);
  if (!ok.length && !t) throw new GameError('感想を選ぶか、ひとこと書いてください');
  await ensurePlayer(ctx, playerId);
  const recent = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM feedback WHERE player_id = ? AND created_at >= ?', playerId, iso(ctx.now() - DAY_MS));
  if ((recent?.n ?? 0) >= 5) throw new GameError('感想は1日5回までです。ありがとうございます');
  await ctx.db.run('INSERT INTO feedback (player_id, choices, text, odai_id, created_at) VALUES (?, ?, ?, ?, ?)', playerId, JSON.stringify(ok), t, odaiId, iso(ctx.now()));
}

export const EVENT_KINDS = ['share_x', 'share_line', 'share_native', 'copy', 'save_image', 'card_view', 'prediction_card', 'landing'] as const;

export async function logEvent(ctx: GameCtx, playerId: string, kind: string, odaiId: number | null): Promise<void> {
  if (!(EVENT_KINDS as readonly string[]).includes(kind)) throw new GameError('記録の種類が正しくありません');
  await ensurePlayer(ctx, playerId);
  await ctx.db.run('INSERT INTO event_log (player_id, kind, odai_id, created_at) VALUES (?, ?, ?, ?)', playerId, kind, odaiId, iso(ctx.now()));
}

/** お試し運用の数字（お題ごと）。 */
export async function getMetrics(ctx: GameCtx) {
  const odai = await ctx.db.all<{ id: number; date: string; title: string; status: string }>("SELECT id, date, title, status FROM odai WHERE status != 'scheduled' ORDER BY date DESC LIMIT 21");
  const rows = [];
  let prevPlayers: Set<string> | null = null;
  for (const o of [...odai].reverse()) {
    const bets = await ctx.db.all<{ player_id: string }>('SELECT player_id FROM bet WHERE odai_id = ?', o.id);
    const players = new Set(bets.map((b) => b.player_id));
    const firsts = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM bet b WHERE b.odai_id = ? AND NOT EXISTS (SELECT 1 FROM bet x WHERE x.player_id = b.player_id AND x.odai_id < b.odai_id)', o.id);
    const shares = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM event_log WHERE odai_id = ? AND kind IN ('share_x', 'share_line', 'share_native', 'copy', 'save_image', 'prediction_card')", o.id);
    const landings = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM event_log WHERE odai_id = ? AND kind = 'landing'", o.id);
    const reports = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM report WHERE odai_id = ?', o.id);
    const prev: Set<string> | null = prevPlayers;
    const returned: number | null = prev && prev.size ? [...prev].filter((p) => players.has(p)).length / prev.size : null;
    rows.push({ id: o.id, date: o.date, title: o.title, status: o.status, participants: players.size, newPlayers: firsts?.n ?? 0, returnRate: returned, shares: shares?.n ?? 0, landings: landings?.n ?? 0, reports: reports?.n ?? 0 });
    prevPlayers = players;
  }
  const feedback = await ctx.db.all<{ choices: string; text: string; created_at: string }>('SELECT choices, text, created_at FROM feedback ORDER BY id DESC LIMIT 50');
  const tally: Record<string, number> = {};
  for (const f of feedback) for (const c of JSON.parse(f.choices) as string[]) tally[c] = (tally[c] ?? 0) + 1;
  return { rows: rows.reverse(), feedback: feedback.map((f) => ({ choices: JSON.parse(f.choices) as string[], text: f.text, at: f.created_at })), tally };
}

// ---------------------------------------------------------------- 管理

/** お題箱のお題を、先の日のお題として採用する（ひな形「そのほか」で作る）。 */
export async function adoptBox(ctx: GameCtx, boxId: number, date: string, closeAt: string, eventLabel: string): Promise<number> {
  const b = await ctx.db.get<{ id: number; author: string; title: string; options: string; judge_method: string; author_name: string; status: string; result_at: string }>('SELECT * FROM box WHERE id = ?', boxId);
  if (!b || b.status !== 'visible') throw new GameError('採用できるお題が見つかりません', 404);
  const close = Date.parse(closeAt);
  if (!Number.isFinite(close)) throw new GameError('締切を入れてください');
  if (!(ms(b.result_at) > close)) throw new GameError('このお題は、結果が出る日時が締切より前です。結果が締切のあとに出るお題を選んでください');
  if (ms(b.result_at) - close > DAY_MS) throw new GameError('このお題は、結果が出るまで締切から24時間を超えます');
  const opts = JSON.parse(b.options) as string[];
  if (opts.length !== 3) throw new GameError('採用できるのは答えが3つのお題です');
  const id = await createOdai(ctx, {
    date, templateId: 'free', closeAt, eventLabel, authorName: b.author_name, boxId: b.id,
    values: { title: b.title, o1: opts[0]!, o2: opts[1]!, o3: opts[2]!, judge: b.judge_method, rule: b.judge_method },
  });
  await ctx.db.run("UPDATE box SET status = 'adopted', adopted_odai = ? WHERE id = ?", id, b.id);
  await awardAuthor(ctx, b.author, b.id, 'adopt');
  return id;
}

/** 隠したお題箱の投稿を戻す／却下する。 */
export async function moderateBox(ctx: GameCtx, boxId: number, action: 'restore' | 'reject'): Promise<void> {
  if (action === 'reject') {
    await ctx.db.run("UPDATE box SET status = 'rejected' WHERE id = ?", boxId);
    await revokeAuthor(ctx, boxId);
    return;
  }
  await ctx.db.batch([
    { sql: 'DELETE FROM box_report WHERE box_id = ?', params: [boxId] },
    { sql: "UPDATE box SET status = 'visible', reports = 0 WHERE id = ?", params: [boxId] },
  ]);
}

/** 管理画面: 先の予定（カレンダー）、確定待ち（報告の内訳つき）、お題箱、ニュースの種、ひな形。 */
export async function getAdmin(ctx: GameCtx) {
  const today = currentOdaiDate(ctx.now());
  const days = [];
  for (let i = 0; i < 21; i++) {
    const d = addDays(today, i);
    const o = await ctx.db.get<{ id: number; title: string; template: string; status: string; close_at: string }>('SELECT id, title, template, status, close_at FROM odai WHERE date = ?', d);
    const auto = o ? ctx.templates.find((t) => t.id === o.template)?.auto ?? false : false;
    days.push({ date: d, odai: o ? { ...o, auto } : null });
  }
  const closed = await ctx.db.all<OdaiRow>("SELECT * FROM odai WHERE status = 'closed' ORDER BY close_at");
  const judging = [];
  for (const o of closed) {
    const reports = await ctx.db.all<{ option: number; evidence: string; created_at: string }>('SELECT option, evidence, created_at FROM report WHERE odai_id = ? ORDER BY created_at', o.id);
    const options = (JSON.parse(o.options) as Array<{ label: string }>).map((x) => x.label);
    judging.push({ ...odaiView(o), tally: options.map((_, i) => reports.filter((r) => r.option === i).length), reports });
  }
  const hidden = await ctx.db.all<{ id: number; title: string; reports: number }>("SELECT id, title, reports FROM box WHERE status = 'hidden' ORDER BY id");
  const box = await listBox(ctx, null);
  return {
    days, judging, hidden, box: box.items.filter((i) => i.status === 'visible'), seeds: box.seeds,
    templates: ctx.templates.map((t) => ({ id: t.id, category: t.category, title: t.title, params: t.params, closeRule: t.closeRule, personal: t.personal, auto: t.auto })),
    today,
  };
}
