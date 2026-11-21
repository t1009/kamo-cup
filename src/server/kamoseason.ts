/**
 * KAMO CUP の今日の卵（D147。持ち主の「1日で7〜10戦できるように」。それまでは1週間7戦のシーズン D106）。
 * - 毎日0時に、一人ひとりちがう今日の卵。その日のうちに、続けて何戦でも走れる（引退の決まりは src/core/duckrace.ts の advance。最大10戦）。
 *   表の列の名前は week のまま、日付（今日）が入る（作りを小さく変えるため）。
 * - 1戦ごとに、サーバーが手順を再現して残す（別の端末でも続きから。今日の順位もここから出す）。
 * - G1 に上がったら、その夜21時の KAMO CUP がそのカモの最後の1戦（src/server/kamocup.ts）。出走表は20時30分に決まるので、
 *   それより前に上がったカモは夜を待つ（画面からは走れない）。出走表のあとに上がったカモは、その場で CPU の G1 を走る。
 * - 未勝利のカモが今夜のファイナルレースに申し込んだら、その結果が出るまで、ほかの1戦は走れない（src/server/kamolast.ts。D130）。
 * - その日のうちに終わらなかったカモは、次の日に、走った分で引退（読み当てと引退カード）。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import {
  careerScore,
  ownerNickname,
  CLASS_LABEL,
  CLASS_ORDER,
  careerV2,
  dayRaceCap,
  FOOD_LABEL,
  PREMIUM_FOODS,
  SPECIAL_FOODS,
  type Career,
  type Rival,
} from '../core/duckrace.ts';
import { balance, credit } from './kamowallet.ts';
import { handicapStep } from '../core/duckversus.ts';
import { titleNames } from './kamotitles.ts';
import type { FixedRace, TurnChoice } from '../core/duckturn.ts';
import { cupsOf, jstDate, lineageOf, pedigreeOf, recordRaces, replayTurns, type Pedigree } from './kamo.ts';
import type { Lineage } from '../core/duckrace.ts';
import { lastEntered } from './kamolast.ts';
import { DAY_MS, ISO_DATE_LEN, MINUTE_MS } from './time.ts';

/** シーズン（今日の卵）のようす（画面に返す）。 */
export interface SeasonView {
  /** 今日の卵の日付（表の列 week に入っているもの。今日と同じ）。 */
  week: string;
  today: string;
  /** 前からの形を保つため（いつも 0）。 */
  day: number;
  name: string | null;
  turns: TurnChoice[];
  /** 自動マッチングの番号 → 相手（別の端末で続きを再現するため）。 */
  matches: Record<string, Rival[]>;
  /** 夜の G1・ファイナルレースの組の番号 → そのプレイヤーから見た組（再現に使う）。 */
  cups: Record<string, FixedRace>;
  /** 今日の卵の親（選んでいなければ null。D128）。 */
  lineage: Lineage | null;
  /** 3代の血統表（親を選んでいなければ null。D142）。 */
  pedigree: Pedigree | null;
  races: number;
  /** 前からの形を保つため（いつも空。1日の枠はなくなった）。 */
  slots: { slot: number; how: string }[];
  /** 前からの形を保つため（いつも 0）。 */
  owed: number;
  /** いま次の1戦を走れる（G1 で夜を待っている・ファイナルレースに申し込んでいる・終わった、のときは false）。 */
  todayFree: boolean;
  /** 前からの形を保つため（いつも 0・false）。 */
  preFree: number;
  missed: number;
  advance: boolean;
  /** 今夜のファイナルレースに申し込んでいる（D130）。 */
  lastEntry: boolean;
  /** G1 に上がって、今夜21時の KAMO CUP を待っている。 */
  g1Wait: boolean;
  joined: number;
  /** 今日のカモが引退した。 */
  finished: boolean;
  /** 引退の記録の番号（読み当てまで済んでいれば）。 */
  runId: number | null;
  /** 前の日のカモ（引退の記録にしていなければ。日が変わったので、走った分で終える）。 */
  last: { week: string; name: string; turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace>; lineage: Lineage | null } | null;
}

/** 日が変わってから、前の日の1戦を受け付ける時間（分。D117 と同じ考え）。 */
const WEEK_GRACE_MINUTES = 10;
/** 日が変わってから、前の日の1戦を受け付ける時間（ミリ秒）。 */
export const WEEK_GRACE_MS = WEEK_GRACE_MINUTES * MINUTE_MS;
/** いちばん上のクラス（決勝）の番号（CLASS_ORDER の最後） */
const TOP_CLASS_INDEX = CLASS_ORDER.length - 1;
/** careerScore で優勝に足される点（クラス × 100 ＋ 優勝 60 ＋ …） */
const CHAMPION_SCORE = 60;
/** 順位表に出す上位の人数 */
const STANDINGS_TOP = 20;

/** 前の日の日付。 */
export function dayBefore(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
}

/** その日の卵の自動マッチングの相手（番号 → 相手）。 */
export async function matchesOf(
  ctx: GameCtx,
  playerId: string,
  week: string,
): Promise<{ map: Map<number, { raceNo: number; rivals: Rival[] }>; obj: Record<string, Rival[]> }> {
  const rows = await ctx.db.all<{ id: number; race_no: number; rivals: string }>(
    'SELECT id, race_no, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = 0',
    playerId,
    week,
  );
  const map = new Map(rows.map((r) => [r.id, { raceNo: r.race_no, rivals: JSON.parse(r.rivals) as Rival[] }]));
  const obj: Record<string, Rival[]> = {};
  for (const [id, m] of map) obj[String(id)] = m.rivals;
  return { map, obj };
}

/**
 * 今日のカモ（走った手順から作りなおす）。まだ1戦も走っていなければ null。対戦（D107）に使う。
 * @param key その人の鍵（サーバーが決めたもの）
 */
export async function seasonDuck(ctx: GameCtx, playerId: string, key: string): Promise<Career | null> {
  const week = jstDate(ctx.now());
  const row = await ctx.db.get<{ name: string; turns: string }>('SELECT name, turns FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  if (!row) return null;
  const { map } = await matchesOf(ctx, playerId, week);
  return replayTurns(
    key,
    { date: week, eggNo: 0, name: row.name, turns: JSON.parse(row.turns) as TurnChoice[], lineage: await lineageOf(ctx, playerId, week) },
    ctx.words.ng,
    map,
    [],
    (await cupsOf(ctx, playerId, week)).map,
  ).career;
}

/**
 * G1 のカモが、いま画面から走れるか（今夜の出走表が決まっていて、その中にいないとき = 出走表のあとに G1 に上がった。その場で CPU の G1）。
 * 出走表がまだ（20時30分の前）か、出走表に入っているなら、夜の KAMO CUP を待つ。
 */
async function g1RunsNow(ctx: GameCtx, playerId: string, date: string): Promise<boolean> {
  const night = await ctx.db.get<{ heats: string }>('SELECT heats FROM kamo_cup_night WHERE date = ?', date);
  if (!night) return false;
  return !(JSON.parse(night.heats) as string[][]).some((h) => h.includes(playerId));
}

/** シーズン（今日の卵）のようす。 */
export async function getSeason(ctx: GameCtx, playerId: string): Promise<SeasonView> {
  const today = jstDate(ctx.now());
  const week = today;
  const row = await ctx.db.get<{ name: string; turns: string; stage: string }>(
    'SELECT name, turns, stage FROM kamo_season WHERE player_id = ? AND week = ?',
    playerId,
    week,
  );
  const turns = row ? (JSON.parse(row.turns) as TurnChoice[]) : [];
  const finished = row?.stage === 'retired' || turns.length >= dayRaceCap(week);
  // G1 に上がったら、今夜21時の KAMO CUP を待つ（出走表のあとに上がったなら、その場で CPU の G1）。
  // 版2（D204）: 待つあいだも G2・G3 は走れる（G1 の札だけ待つ）。KAMO CUP を走ったあとは待たない
  const v2 = careerV2({ date: week, eggNo: 0 });
  const cupDone = turns.some((t) => t.cup !== undefined);
  const g1Wait = !finished && row?.stage === 'kessho' && !(v2 && cupDone) && !(await g1RunsNow(ctx, playerId, today));
  // ファイナルレースに申し込んでいるあいだは、ほかの1戦は走れない（D130）
  const entered = await lastEntered(ctx, playerId, today);
  const run = await ctx.db.get<{ id: number }>('SELECT id FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = 0', playerId, week);
  // 前の日のカモ（引退の記録にしていないもの）
  const lw = dayBefore(week);
  const lastRow = await ctx.db.get<{ name: string; turns: string }>('SELECT name, turns FROM kamo_season WHERE player_id = ? AND week = ?', playerId, lw);
  const lastRun = lastRow ? await ctx.db.get<{ id: number }>('SELECT id FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = 0', playerId, lw) : null;
  const lineage = await lineageOf(ctx, playerId, week);
  return {
    week,
    today,
    day: 0,
    name: row?.name ?? null,
    turns,
    matches: (await matchesOf(ctx, playerId, week)).obj,
    cups: (await cupsOf(ctx, playerId, week)).obj,
    lineage: lineage ?? null,
    pedigree: await pedigreeOf(ctx, lineage),
    races: turns.length,
    slots: [],
    owed: 0,
    todayFree: !finished && (!g1Wait || v2) && !entered,
    preFree: 0,
    missed: 0,
    advance: false,
    lastEntry: entered,
    g1Wait,
    joined: 0,
    finished,
    runId: run?.id ?? null,
    last:
      lastRow && !lastRun
        ? {
            week: lw,
            name: lastRow.name,
            turns: JSON.parse(lastRow.turns) as TurnChoice[],
            matches: (await matchesOf(ctx, playerId, lw)).obj,
            cups: (await cupsOf(ctx, playerId, lw)).obj,
            lineage: (await lineageOf(ctx, playerId, lw)) ?? null,
          }
        : null,
  };
}

/** 次の1戦を走る前の確かめ（今日の卵になって1日の枠はなくなったので、走れるかを見るだけ。前からの API の形を保つ）。 */
export async function takeSlot(ctx: GameCtx, playerId: string): Promise<SeasonView> {
  const v = await getSeason(ctx, playerId);
  if (v.finished) throw new GameError('今日のカモは引退しました。また明日、新しい卵で');
  if (v.g1Wait) throw new GameError('G1 は今夜21時の KAMO CUP で走ります');
  if (v.lastEntry) throw new GameError('今夜のファイナルレースに申し込んでいます（やめると、いつもの1戦を走れます）');
  return v;
}

/**
 * 今日の卵の1戦を残す。サーバーが今日の手順を再現して確かめ、ゴースト・図鑑・遊んだ日も残す。
 * @param key プレイヤーの鍵（サーバーが決めたもの）
 */
export async function postTurn(base: GameCtx, who: Who, key: string, raw: unknown): Promise<SeasonView> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { week, name, turn } = raw as { week?: unknown; name?: unknown; turn?: unknown };
  // 夜おそくに出走ボタンを押して、送るのが0時を過ぎたときも、WEEK_GRACE_MS のあいだは前の日の1戦として受け付ける（D117）
  const late = week !== jstDate(base.now()) && week === jstDate(base.now() - WEEK_GRACE_MS);
  const ctx: GameCtx = late ? { ...base, now: () => base.now() - WEEK_GRACE_MS } : base;
  const today = jstDate(ctx.now());
  if (week !== today) throw new GameError('今日の卵ではありません。開き直してください');
  const v = await getSeason(ctx, who.playerId);
  if (v.finished) throw new GameError('今日のカモは引退しました。また明日、新しい卵で');
  if (v.lastEntry) throw new GameError('今夜のファイナルレースに申し込んでいます（やめると、いつもの1戦を走れます）');
  const duckName = v.name ?? textOf(name ?? '');
  const prev = v.turns;
  // 夜の G1 は、サーバーが21時に走らせる（画面からは送れない。D125）
  if ((turn as TurnChoice | null)?.cup !== undefined) throw new GameError('G1 は今夜21時の KAMO CUP で走ります');
  // いっしょに走る調教（D160）: 相手は自分のカモ小屋の引退したカモで、段が合っていること（段は記録から決める）
  const partner = (turn as TurnChoice | null)?.partner;
  if (partner !== undefined) {
    const id = Number((partner as { id?: unknown } | null)?.id);
    const row =
      Number.isInteger(id) && id > 0
        ? await ctx.db.get<{ duck: string | null }>('SELECT duck FROM kamo_run WHERE id = ? AND player_id = ?', id, who.playerId)
        : undefined;
    if (!row?.duck || handicapStep(JSON.parse(row.duck) as Career) !== Number((partner as { step?: unknown }).step))
      throw new GameError('いっしょに走る相手が見つかりません');
  }
  const turns = [...prev, turn as TurnChoice];
  const { map } = await matchesOf(ctx, who.playerId, v.week);
  const cups = (await cupsOf(ctx, who.playerId, v.week)).map;
  const lineage = v.lineage ?? undefined;
  const before = prev.length ? replayTurns(key, { date: v.week, eggNo: 0, name: duckName, turns: prev, lineage }, ctx.words.ng, map, [], cups) : null;
  const after = replayTurns(key, { date: v.week, eggNo: 0, name: duckName, turns, lineage }, ctx.words.ng, map, [], cups);
  const c = after.career;
  // 夜の KAMO CUP を待っているあいだ、G1 の札は走れない（版1は何も走れない。版2は G2・G3 だけ。D204）
  if (v.g1Wait && (!careerV2(c) || after.career.races[after.career.races.length - 1]?.stage === 'kessho'))
    throw new GameError('G1 は今夜21時の KAMO CUP で走ります');
  // pt で買うエサ（D158）: 1日1つ（手順の確かめで見ている）。足りなければ走らない。帳面は日付ごとに1回だけ
  const food = (turn as TurnChoice).food;
  if (PREMIUM_FOODS.includes(food)) {
    const price = SPECIAL_FOODS[food as 'gochiso' | 'protein'].price;
    if ((await balance(ctx, who.playerId)) < price) throw new GameError(`pt が足りません（${FOOD_LABEL[food]}は ${price}pt）`);
    if (!(await credit(ctx, who.playerId, 'food', v.week, -price, food))) throw new GameError('pt のエサは1日1つまでです');
  }
  const createdAt = new Date(ctx.now()).toISOString();
  // このレースの分だけを残す（ゴーストは最後の1羽、ほかの人との勝ち負けは増えた分）
  await recordRaces(ctx, who, v.week, after.ghosts.slice(-1), after.faced.slice(before?.faced.length ?? 0), after.looks, createdAt);
  await ctx.db.run(
    `INSERT INTO kamo_season (player_id, week, name, turns, stage, races, prize, score, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id, week) DO UPDATE SET turns = excluded.turns, stage = excluded.stage, races = excluded.races, prize = excluded.prize, score = excluded.score, updated_at = excluded.updated_at`,
    who.playerId,
    v.week,
    c.name,
    JSON.stringify(turns),
    c.stage,
    c.races.length,
    c.prize,
    careerScore(c),
    createdAt,
  );
  await ctx.db.run('INSERT OR IGNORE INTO kamo_day (player_id, date) VALUES (?, ?)', who.playerId, today);
  return getSeason(ctx, who.playerId);
}

/**
 * 順位表に出すクラスの言葉。走っている途中は今のクラス、終わったら、いちばん上まで行ったクラス（優勝なら「優勝」）。
 * 点は「クラス × 100 ＋ 優勝 60 ＋ …」（careerScore）なので、点からも分かる。
 */
export function seasonLabel(stage: string, score: number): string {
  if (stage !== 'retired') return (CLASS_LABEL as Readonly<Record<string, string>>)[stage] ?? stage;
  const top = Math.floor(score / 100);
  if (top >= TOP_CLASS_INDEX && score - top * 100 >= CHAMPION_SCORE) return '優勝';
  return CLASS_LABEL[CLASS_ORDER[Math.min(TOP_CLASS_INDEX, Math.max(0, top))]!];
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
  /** 選んでいる称号（D165）。 */
  title?: string;
}

/** 今週のシーズンの順位（点の順、上位20人と自分）。 */
export async function seasonStandings(
  ctx: GameCtx,
  playerId: string | null,
  week: string,
  only?: readonly string[],
): Promise<{ week: string; rows: SeasonRow[]; mine: (SeasonRow & { rank: number }) | null; total: number }> {
  const rows = await ctx.db.all<{ player_id: string; name: string; turns: string; stage: string; races: number; prize: number; score: number }>(
    'SELECT player_id, name, turns, stage, races, prize, score FROM kamo_season WHERE week = ? ORDER BY score DESC, prize DESC, updated_at',
    week,
  );
  const list = only ? rows.filter((r) => only.includes(r.player_id)) : rows;
  const at = playerId ? list.findIndex((r) => r.player_id === playerId) : -1;
  // 選んでいる称号（D165）
  const titles = await titleNames(
    ctx,
    [...list.slice(0, STANDINGS_TOP), ...(at >= 0 ? [list[at]!] : [])].map((r) => r.player_id),
  );
  const toRow = (r: (typeof rows)[number]): SeasonRow => ({
    nick: ownerNickname(r.player_id),
    duck: r.name,
    stage: seasonLabel(r.stage, Number(r.score)),
    races: Number(r.races),
    prize: Number(r.prize),
    me: r.player_id === playerId,
    ...(titles.has(r.player_id) ? { title: titles.get(r.player_id)! } : {}),
  });
  return { week, rows: list.slice(0, STANDINGS_TOP).map(toRow), mine: at >= 0 ? { ...toRow(list[at]!), rank: at + 1 } : null, total: list.length };
}
