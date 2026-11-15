/**
 * KAMO CUP の1週間7戦のシーズン（D106）。
 * - 月曜に全員おなじ「今週の卵」。1日1戦（日本時間の日付ごとに1つの枠）。
 * - 休んだ日の枠は、広告を見ると1戦ずつ取り戻せる（持ち主の判断）。広告を見ると、明日の枠を今日使える（前倒し。合計は7戦のまま）。
 * - 週の途中から始めた人の「参加する前の日」の枠は、広告なしで走れる（D110。持ち主が疑似ユーザーの声 第2回の候補①を選んだ）。
 * - 1戦ごとに、サーバーが手順を再現して残す（別の端末でも続きから。週の順位もここから出す）。
 * - 7戦走るか、決勝で優勝したらシーズン終わり。読み当てのあと、引退の記録（kamo_run、date は週の月曜）にする。
 * - G1 に上がったら、その日の1戦は毎晩21時の KAMO CUP（src/server/kamocup.ts。D125）。画面からは G1 を走れない（枠も取れない）。
 * - 未勝利のカモが今夜のファイナルレースに申し込んだら、その日の1戦はファイナルレース（src/server/kamolast.ts。D130）。申し込んでいるあいだは枠を取れない。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError } from './ctx.ts';
import { weekStart } from '../core/duckevent.ts';
import { careerScore, ownerNickname, CLASS_LABEL, CLASS_ORDER, SEASON_RACES, type Career, type Rival, type Stage } from '../core/duckrace.ts';
import type { FixedRace, TurnChoice } from '../core/duckturn.ts';
import { cupsOf, jstDate, lineageOf, pedigreeOf, recordRaces, replayTurns, type Pedigree } from './kamo.ts';
import type { Lineage } from '../core/duckrace.ts';
import { lastEntered } from './kamolast.ts';

/** シーズンのようす（画面に返す）。 */
export interface SeasonView {
  week: string;
  today: string;
  /** 今日は週の何日目か（月曜が0）。 */
  day: number;
  name: string | null;
  turns: TurnChoice[];
  /** 自動マッチングの番号 → 相手（別の端末で続きを再現するため）。 */
  matches: Record<string, Rival[]>;
  /** 毎晩21時の G1 の組の番号 → そのプレイヤーから見た組（D125。再現に使う）。 */
  cups: Record<string, FixedRace>;
  /** 今週の卵の親（選んでいなければ null。D128）。 */
  lineage: Lineage | null;
  /** 3代の血統表（親を選んでいなければ null。D142）。 */
  pedigree: Pedigree | null;
  races: number;
  /** 使った枠（曜日と、どう使ったか）。 */
  slots: Array<{ slot: number; how: string }>;
  /** 枠はあるのに、まだ走っていない数（すぐ走れる）。 */
  owed: number;
  /** 今日の枠が空いている（無料で1戦走れる）。 */
  todayFree: boolean;
  /** 参加する前の日の空いている枠の数（広告なしで走れる。D110）。 */
  preFree: number;
  /** 参加してから休んだ日の空いている枠の数（広告で取り戻せる）。 */
  missed: number;
  /** 明日の枠を前倒しできる（広告）。 */
  advance: boolean;
  /** 今夜のファイナルレースに申し込んでいる（そのあいだ、今日の1戦はファイナルレース。D130）。 */
  lastEntry: boolean;
  /** 今週はじめて遊んだ日（月曜が0。まだなら今日）。それより前の日は「参加する前」として見せる。 */
  joined: number;
  /** シーズンが終わった（7戦走ったか優勝した）。 */
  finished: boolean;
  /** 引退の記録の番号（読み当てまで済んでいれば）。 */
  runId: number | null;
  /** 先週のシーズン（引退の記録にしていなければ。週が終わったので、走った分で終える）。 */
  last: { week: string; name: string; turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace>; lineage: Lineage | null } | null;
}

/** 週の月曜から数えて何日目か（0〜6）。 */
export function dayOfWeek(today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${weekStart(today)}T00:00:00Z`)) / 86400e3);
}

/** 週が変わってから、前の週の1戦を受け付ける時間（D117）。 */
export const WEEK_GRACE_MS = 10 * 60_000;

/** 7日前の日付。 */
function weekBefore(week: string): string {
  return new Date(Date.parse(`${week}T00:00:00Z`) - 7 * 86400e3).toISOString().slice(0, 10);
}

/** その週の自動マッチングの相手（番号 → 相手）。 */
export async function matchesOf(ctx: GameCtx, playerId: string, week: string): Promise<{ map: Map<number, { raceNo: number; rivals: Rival[] }>; obj: Record<string, Rival[]> }> {
  const rows = await ctx.db.all<{ id: number; race_no: number; rivals: string }>('SELECT id, race_no, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = 0', playerId, week);
  const map = new Map(rows.map((r) => [r.id, { raceNo: r.race_no, rivals: JSON.parse(r.rivals) as Rival[] }]));
  const obj: Record<string, Rival[]> = {};
  for (const [id, m] of map) obj[String(id)] = m.rivals;
  return { map, obj };
}

/**
 * 今週のカモ（シーズンを走った手順から作りなおす）。まだ1戦も走っていなければ null。対戦（D107）に使う。
 * @param key その人の鍵（サーバーが決めたもの）
 */
export async function seasonDuck(ctx: GameCtx, playerId: string, key: string): Promise<Career | null> {
  const week = weekStart(jstDate(ctx.now()));
  const row = await ctx.db.get<{ name: string; turns: string }>('SELECT name, turns FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  if (!row) return null;
  const { map } = await matchesOf(ctx, playerId, week);
  return replayTurns(key, { date: week, eggNo: 0, name: row.name, turns: JSON.parse(row.turns) as TurnChoice[], lineage: await lineageOf(ctx, playerId, week) }, ctx.words.ng, map, [], (await cupsOf(ctx, playerId, week)).map).career;
}

/** シーズンのようす。 */
export async function getSeason(ctx: GameCtx, playerId: string): Promise<SeasonView> {
  const today = jstDate(ctx.now());
  const week = weekStart(today);
  const day = dayOfWeek(today);
  const row = await ctx.db.get<{ name: string; turns: string; stage: string }>('SELECT name, turns, stage FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  const turns = row ? (JSON.parse(row.turns) as TurnChoice[]) : [];
  const slots = await ctx.db.all<{ slot: number; how: string }>('SELECT slot, how FROM kamo_slot WHERE player_id = ? AND week = ? ORDER BY slot', playerId, week);
  const used = new Set(slots.map((s) => s.slot));
  const finished = row?.stage === 'retired' || turns.length >= SEASON_RACES;
  // G1 に上がったら、その日の1戦は21時の KAMO CUP（D125）。画面から走る枠はない
  const g1 = row?.stage === 'kessho';
  // ファイナルレースに申し込んでいるあいだは、ほかの1戦は走れない（D130）
  const entered = await lastEntered(ctx, playerId, today);
  const hold = g1 || entered;
  const run = await ctx.db.get<{ id: number }>('SELECT id FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = 0', playerId, week);
  const played = await ctx.db.all<{ date: string }>('SELECT date FROM kamo_day WHERE player_id = ? AND date >= ? AND date <= ?', playerId, week, today);
  const joined = played.length ? Math.min(...played.map((d) => dayOfWeek(d.date))) : day;
  const preFree = [...Array(Math.min(joined, day)).keys()].filter((k) => !used.has(k)).length;
  const missed = [...Array(day).keys()].filter((k) => k >= joined && !used.has(k)).length;
  // 先週のシーズン（引退の記録にしていないもの）
  const lw = weekBefore(week);
  const lastRow = await ctx.db.get<{ name: string; turns: string }>('SELECT name, turns FROM kamo_season WHERE player_id = ? AND week = ?', playerId, lw);
  const lastRun = lastRow ? await ctx.db.get<{ id: number }>('SELECT id FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = 0', playerId, lw) : null;
  return {
    week, today, day,
    name: row?.name ?? null,
    turns,
    matches: (await matchesOf(ctx, playerId, week)).obj,
    cups: (await cupsOf(ctx, playerId, week)).obj,
    lineage: (await lineageOf(ctx, playerId, week)) ?? null,
    pedigree: await pedigreeOf(ctx, await lineageOf(ctx, playerId, week)),
    races: turns.length,
    slots: slots.map((s) => ({ slot: Number(s.slot), how: s.how })),
    owed: finished ? 0 : Math.max(0, slots.length - turns.length),
    todayFree: !finished && !hold && !used.has(day),
    preFree: finished || hold ? 0 : preFree,
    missed: finished || hold ? 0 : missed,
    advance: !finished && !hold && day < 6 && used.has(day) && !used.has(day + 1),
    lastEntry: entered,
    joined,
    finished,
    runId: run?.id ?? null,
    last: lastRow && !lastRun ? { week: lw, name: lastRow.name, turns: JSON.parse(lastRow.turns) as TurnChoice[], matches: (await matchesOf(ctx, playerId, lw)).obj, cups: (await cupsOf(ctx, playerId, lw)).obj, lineage: (await lineageOf(ctx, playerId, lw)) ?? null } : null,
  };
}

/**
 * 1戦の枠を取る。kind: free（今日の枠）／pre（参加する前の日の枠。広告なし。D110）／catchup（休んだ日の枠。広告のあと）／advance（明日の枠を前倒し。広告のあと）。
 * まだ走っていない枠があれば、先にそれを走る。
 */
export async function takeSlot(ctx: GameCtx, playerId: string, raw: unknown): Promise<SeasonView> {
  const kind = raw && typeof raw === 'object' ? (raw as { kind?: unknown }).kind : undefined;
  if (kind !== 'free' && kind !== 'pre' && kind !== 'catchup' && kind !== 'advance') throw new GameError('枠の種類が読めません');
  const v = await getSeason(ctx, playerId);
  if (v.finished) throw new GameError('今週のシーズンは終わりました');
  if (v.owed > 0) throw new GameError('まだ走っていない1戦があります');
  if (await isG1(ctx, playerId, v.week)) throw new GameError('G1 は毎晩21時の KAMO CUP で走ります');
  if (v.lastEntry) throw new GameError('今夜のファイナルレースに申し込んでいます（やめると、いつもの1戦を走れます）');
  const used = new Set(v.slots.map((s) => s.slot));
  let slot: number | undefined;
  if (kind === 'free' && v.todayFree) slot = v.day;
  if (kind === 'pre') slot = [...Array(Math.min(v.joined, v.day)).keys()].find((k) => !used.has(k));
  if (kind === 'catchup') slot = [...Array(v.day).keys()].find((k) => k >= v.joined && !used.has(k));
  if (kind === 'advance' && v.advance) slot = v.day + 1;
  if (slot === undefined) throw new GameError(kind === 'free' ? '今日の1戦は、もう走りました。また明日' : kind === 'catchup' || kind === 'pre' ? '取り戻せる1戦はありません' : '明日の1戦は前倒しできません');
  await ctx.db.run('INSERT OR IGNORE INTO kamo_slot (player_id, week, slot, how, created_at) VALUES (?, ?, ?, ?, ?)', playerId, v.week, slot, kind, new Date(ctx.now()).toISOString());
  // 同じ時にファイナルレースに申し込んでいたら、今日の枠は取り消す（1日2戦にしない。D135）
  if (slot === v.day && await lastEntered(ctx, playerId, v.today)) {
    await ctx.db.run('DELETE FROM kamo_slot WHERE player_id = ? AND week = ? AND slot = ? AND how = ?', playerId, v.week, slot, kind);
    throw new GameError('今夜のファイナルレースに申し込んでいます（やめると、いつもの1戦を走れます）');
  }
  return getSeason(ctx, playerId);
}

/**
 * シーズンの1戦を残す（枠があるときだけ）。サーバーが今週の手順を再現して確かめ、ゴースト・図鑑・遊んだ日も残す。
 * @param key プレイヤーの鍵（サーバーが決めたもの）
 */
export async function postTurn(base: GameCtx, who: Who, key: string, raw: unknown): Promise<SeasonView> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { week, name, turn } = raw as { week?: unknown; name?: unknown; turn?: unknown };
  // 日曜の夜おそくに出走ボタンを押して、送るのが月曜 0時を過ぎたときも、WEEK_GRACE_MS のあいだは前の週の1戦として受け付ける（D117）
  const late = week !== weekStart(jstDate(base.now())) && week === weekStart(jstDate(base.now() - WEEK_GRACE_MS));
  const ctx: GameCtx = late ? { ...base, now: () => base.now() - WEEK_GRACE_MS } : base;
  const today = jstDate(ctx.now());
  if (week !== weekStart(today)) throw new GameError('今週のシーズンではありません。開き直してください');
  const v = await getSeason(ctx, who.playerId);
  if (v.finished) throw new GameError('今週のシーズンは終わりました');
  if (v.owed < 1) throw new GameError('今日の1戦は、もう走りました。また明日');
  const duckName = v.name ?? String(name ?? '');
  const prev = v.turns;
  // G1 の1戦は、サーバーが21時に走らせる（画面からは送れない。D125）
  if ((turn as TurnChoice | null)?.cup !== undefined || await isG1(ctx, who.playerId, v.week)) throw new GameError('G1 は毎晩21時の KAMO CUP で走ります');
  const turns = [...prev, turn as TurnChoice];
  const { map } = await matchesOf(ctx, who.playerId, v.week);
  const cups = (await cupsOf(ctx, who.playerId, v.week)).map;
  const lineage = v.lineage ?? undefined;
  const before = prev.length ? replayTurns(key, { date: v.week, eggNo: 0, name: duckName, turns: prev, lineage }, ctx.words.ng, map, [], cups) : null;
  const after = replayTurns(key, { date: v.week, eggNo: 0, name: duckName, turns, lineage }, ctx.words.ng, map, [], cups);
  const c = after.career;
  const createdAt = new Date(ctx.now()).toISOString();
  // このレースの分だけを残す（ゴーストは最後の1羽、ほかの人との勝ち負けは増えた分）
  await recordRaces(ctx, who, v.week, after.ghosts.slice(-1), after.faced.slice(before?.faced.length ?? 0), after.looks, createdAt);
  await ctx.db.run(
    `INSERT INTO kamo_season (player_id, week, name, turns, stage, races, prize, score, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id, week) DO UPDATE SET turns = excluded.turns, stage = excluded.stage, races = excluded.races, prize = excluded.prize, score = excluded.score, updated_at = excluded.updated_at`,
    who.playerId, v.week, c.name, JSON.stringify(turns), c.stage, c.races.length, c.prize, careerScore(c), createdAt,
  );
  await ctx.db.run('INSERT OR IGNORE INTO kamo_day (player_id, date) VALUES (?, ?)', who.playerId, today);
  return getSeason(ctx, who.playerId);
}

/** 今週のカモが G1 クラスにいるか（そのあいだは21時の KAMO CUP だけ）。 */
async function isG1(ctx: GameCtx, playerId: string, week: string): Promise<boolean> {
  const r = await ctx.db.get<{ stage: string }>('SELECT stage FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  return r?.stage === 'kessho';
}

/**
 * 順位表に出すクラスの言葉。走っている途中は今のクラス、終わったら、いちばん上まで行ったクラス（優勝なら「優勝」）。
 * 点は「クラス × 100 ＋ 優勝 60 ＋ …」（careerScore）なので、点からも分かる。
 */
export function seasonLabel(stage: string, score: number): string {
  if (stage !== 'retired') return CLASS_LABEL[stage as Stage] ?? stage;
  const top = Math.floor(score / 100);
  if (top >= 3 && score - top * 100 >= 60) return '優勝';
  return CLASS_LABEL[CLASS_ORDER[Math.min(3, Math.max(0, top))]!];
}

/** 週の順位の1行。 */
export interface SeasonRow {
  nick: string;
  duck: string;
  /** いまのクラス（シーズンが終わっていれば、いちばん上まで行ったクラス）。 */
  stage: string;
  races: number;
  prize: number;
  me: boolean;
}

/** 今週のシーズンの順位（点の順、上位20人と自分）。 */
export async function seasonStandings(ctx: GameCtx, playerId: string | null, week: string, only?: readonly string[]): Promise<{ week: string; rows: SeasonRow[]; mine: (SeasonRow & { rank: number }) | null; total: number }> {
  const rows = await ctx.db.all<{ player_id: string; name: string; turns: string; stage: string; races: number; prize: number; score: number }>(
    'SELECT player_id, name, turns, stage, races, prize, score FROM kamo_season WHERE week = ? ORDER BY score DESC, prize DESC, updated_at', week);
  const list = only ? rows.filter((r) => only.includes(r.player_id)) : rows;
  const toRow = (r: (typeof rows)[number]): SeasonRow => ({ nick: ownerNickname(r.player_id), duck: r.name, stage: seasonLabel(r.stage, Number(r.score)), races: Number(r.races), prize: Number(r.prize), me: r.player_id === playerId });
  const at = playerId ? list.findIndex((r) => r.player_id === playerId) : -1;
  return { week, rows: list.slice(0, 20).map(toRow), mine: at >= 0 ? { ...toRow(list[at]!), rank: at + 1 } : null, total: list.length };
}
