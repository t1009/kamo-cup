/**
 * KAMO CUP の今日の卵（D147。持ち主の「1日で7〜10戦できるように」。それまでは1週間7戦のシーズン D106）。
 * - 毎日0時に、一人ひとりちがう今日の卵。その日のうちに、続けて何戦でも走れる（引退の決まりは src/core/duckrace.ts の advance。最大10戦）。
 *   表の列の名前は week のまま、日付（今日）が入る（作りを小さく変えるため）。
 * - 1戦ごとに、サーバーが手順を再現して残す（別の端末でも続きから。今日の順位もここから出す）。
 * - 版1の日: G1 に上がったら、その夜21時の KAMO CUP がそのカモの最後の1戦（src/server/kamocup.ts）。出走表は20時30分に決まるので、
 *   それより前に上がったカモは夜を待つ（画面からは走れない）。出走表のあとに上がったカモは、その場で CPU の G1 を走る。
 * - 版2の日（KAMO CUP（SG）。D215）: G1 クラスは G1（CPU）・G2・G3 をいつでも走れる。G1 を勝ったカモが KAMO CUP（SG）に申し込むと、
 *   発走まではほかのレースを走れない（組待ちのあいだは取り消せる。src/server/kamosg.ts）。
 * - その日のうちに終わらなかったカモは、次の日に、走った分で引退（読み当てと引退カード）。
 * - 1日に何羽でも（D213）: 今日のカモが引退したら（引退の記録を送ったら）、同じ行を次の卵（egg_no を1つ進める）に置きかえる（nextEgg）。
 *   1羽目（egg_no 0）は、みんなと同じ出走表。2羽目からは、その人だけの卵と出走表。親を受け継ぐのは1羽目だけ、巣の卵（版18から）はどの卵でも使える（D408）。
 */
import { FIRST_EGG_RANK_FROM, newCareer, prizePt } from '../core/duckrace.ts';
import type { GameCtx, Who } from './ctx.ts';
import { refuseUsedEgg } from './kamonest.ts';
import { recordRoomResult } from './kamoroom.ts';
import { GameError, textOf } from './ctx.ts';
import { careerScore, ownerNickname, CLASS_LABEL, CLASS_ORDER, careerV2, dayRaceCap, PREMIUM_FOODS, ALL_EGGS_FROM, type Rival } from '../core/duckrace.ts';
import { titleNames } from './kamotitles.ts';
import type { FixedRace, TurnChoice } from '../core/duckturn.ts';
import { fillGhosts } from './kamoghost.ts';
import { MAX_EGGS_PER_DAY, cupsOf, jstDate, lineageOf, recordRaces, replayTurns } from './kamo.ts';
import { pedigreeOf, type Pedigree } from './kamopedigree.ts';
import type { Career, Lineage } from '../core/duckrace.ts';
import { DAY_MS, ISO_DATE_LEN, MINUTE_MS } from './time.ts';
import { creditPrize } from './kamowallet.ts';
import { readOpen } from './kamoread.ts';
import { liveEntry } from './kamosg.ts';

/** シーズン（今日の卵）のようす（画面に返す）。 */
export interface SeasonView {
  /** 今日の卵の日付（表の列 week に入っているもの。今日と同じ）。 */
  week: string;
  today: string;
  /** その日の何羽目の卵か（0 が1羽目。引退したあとに次の卵を割ると1つ進む。D213）。 */
  eggNo: number;
  /** 前からの形を保つため（いつも 0）。 */
  day: number;
  name: string | null;
  turns: TurnChoice[];
  /** 自動マッチングの番号 → 相手（別の端末で続きを再現するため）。 */
  matches: Record<string, Rival[]>;
  /** 夜の G1 の組の番号 → そのプレイヤーから見た組（再現に使う。D207 で外したファイナルレースの古い組も入る）。 */
  cups: Record<string, FixedRace>;
  /** 今日の卵の親か、割った巣の卵（選んでいなければ null。D128・D408）。 */
  lineage: Lineage | null;
  /** 3代の血統表（親を選んでいなければ null。D142）。 */
  pedigree: Pedigree | null;
  races: number;
  /** このカモの賞金（1戦ごとに手もちの pt に入る。D210）。 */
  prize: number;
  /** 前からの形を保つため（いつも空。1日の枠はなくなった）。 */
  slots: { slot: number; how: string }[];
  /** 前からの形を保つため（いつも 0）。 */
  owed: number;
  /** いま次の1戦を走れる（G1 で夜を待っている・終わった、のときは false）。 */
  todayFree: boolean;
  /** 前からの形を保つため（いつも 0・false）。 */
  preFree: number;
  missed: number;
  advance: boolean;
  /** KAMO CUP を待っている（版1: G1 に上がって今夜21時を待つ。版2: KAMO CUP（SG）に申し込んで発走を待つ。D215）。 */
  g1Wait: boolean;
  joined: number;
  /** 今日のカモが引退した（自分で引退させて、引退の記録を送ったときも。D213）。 */
  finished: boolean;
  /** 引退の記録の番号（読み当てまで済んでいれば）。 */
  runId: number | null;
  /** 前の日のカモ（引退の記録か、読み当てがまだなら。日が変わったので、走った分で終える）。 */
  last: {
    week: string;
    /** 前の日の何羽目の卵か（D213）。 */
    eggNo: number;
    name: string;
    turns: TurnChoice[];
    matches: Record<string, Rival[]>;
    cups: Record<string, FixedRace>;
    lineage: Lineage | null;
    /** 引退の記録の番号（記録はあって、読み当てだけがまだのとき。D387）。 */
    runId: number | null;
  } | null;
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

/** その日の卵の自動マッチングの相手（番号 → 相手）。eggNo はその日の何羽目の卵か（D213）。 */
export async function matchesOf(
  ctx: GameCtx,
  playerId: string,
  week: string,
  eggNo = 0,
): Promise<{ map: Map<number, { raceNo: number; rivals: Rival[] }>; obj: Record<string, Rival[]> }> {
  const rows = await ctx.db.all<{ id: number; race_no: number; rivals: string }>(
    'SELECT id, race_no, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = ?',
    playerId,
    week,
    eggNo,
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
  const row = await ctx.db.get<{ name: string; turns: string; egg_no: number }>(
    'SELECT name, turns, egg_no FROM kamo_season WHERE player_id = ? AND week = ?',
    playerId,
    week,
  );
  // 次の卵を割ったばかりで、まだ1戦も走っていない卵（D213）は、まだいない
  if (!row || row.turns === '[]') return null;
  const eggNo = Number(row.egg_no);
  const { map } = await matchesOf(ctx, playerId, week, eggNo);
  return replayTurns(
    key,
    { date: week, eggNo, name: row.name, turns: JSON.parse(row.turns) as TurnChoice[], lineage: await lineageOf(ctx, playerId, week, eggNo) },
    ctx.words.ng,
    map,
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

/** その日のその卵の、引退の記録の番号（まだなら null）。 */
async function runIdOf(ctx: GameCtx, playerId: string, date: string, eggNo: number): Promise<number | null> {
  const r = await ctx.db.get<{ id: number }>('SELECT id FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', playerId, date, eggNo);
  return r ? Number(r.id) : null;
}

/** シーズン（今日の卵）のようす。 */
export async function getSeason(ctx: GameCtx, playerId: string): Promise<SeasonView> {
  const today = jstDate(ctx.now());
  const week = today;
  const row = await ctx.db.get<{ name: string; turns: string; stage: string; prize: number; egg_no: number }>(
    'SELECT name, turns, stage, prize, egg_no FROM kamo_season WHERE player_id = ? AND week = ?',
    playerId,
    week,
  );
  const eggNo = Number(row?.egg_no ?? 0);
  const turns = row ? (JSON.parse(row.turns) as TurnChoice[]) : [];
  const runId = row ? await runIdOf(ctx, playerId, week, eggNo) : null;
  // 自分で引退させたカモ（D204）も、引退の記録があれば終わり（開き直しても、もう走らない。D213）
  const finished = row?.stage === 'retired' || turns.length >= dayRaceCap(week) || runId !== null;
  // 版1: G1 に上がったら、今夜21時の KAMO CUP を待つ（出走表のあとに上がったなら、その場で CPU の G1）。
  // 版2（D215）: G1 の札はいつでも走れる（D204 の「G1 は KAMO CUP のあと」はやめた）。KAMO CUP（SG）に申し込んだら、発走まで待つ
  const v2 = careerV2({ date: week, eggNo });
  const cups = await cupsOf(ctx, playerId, week);
  const g1Wait = v2
    ? !finished && !!row && (await liveEntry(ctx, playerId, week, eggNo)) !== undefined
    : !finished && row?.stage === 'kessho' && !(await g1RunsNow(ctx, playerId, today));
  // 前の日のカモ（引退の記録にしていないもの）
  const lw = dayBefore(week);
  const lastRow = await ctx.db.get<{ name: string; turns: string; egg_no: number }>(
    'SELECT name, turns, egg_no FROM kamo_season WHERE player_id = ? AND week = ?',
    playerId,
    lw,
  );
  const lastEgg = Number(lastRow?.egg_no ?? 0);
  // 次の卵を割ったまま1戦も走らなかった前の日の卵は、引退させるものがない（D213）
  const lastRun = await ctx.db.get<{ id: number; read_hits: number }>(
    'SELECT id, read_hits FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?',
    playerId,
    lw,
    lastEgg,
  );
  const lastOpen = !!lastRow && lastRow.turns !== '[]' && (!lastRun || readOpen(lastRun));
  const lineage = await lineageOf(ctx, playerId, week, eggNo);
  return {
    week,
    today,
    eggNo,
    day: 0,
    // 次の卵を割ったばかりで、まだ名前のない卵は空の名前で残している（表の列は NOT NULL）
    name: (row?.name ?? '') === '' ? null : row!.name,
    turns,
    matches: (await matchesOf(ctx, playerId, week, eggNo)).obj,
    cups: cups.obj,
    lineage: lineage ?? null,
    pedigree: await pedigreeOf(ctx, lineage),
    races: turns.length,
    prize: Number(row?.prize ?? 0),
    slots: [],
    owed: 0,
    todayFree: !finished && !g1Wait,
    preFree: 0,
    missed: 0,
    advance: false,
    g1Wait,
    joined: 0,
    finished,
    runId,
    last:
      lastRow && lastOpen
        ? {
            week: lw,
            eggNo: lastEgg,
            name: lastRow.name,
            turns: JSON.parse(lastRow.turns) as TurnChoice[],
            matches: (await matchesOf(ctx, playerId, lw, lastEgg)).obj,
            cups: (await cupsOf(ctx, playerId, lw)).obj,
            lineage: (await lineageOf(ctx, playerId, lw, lastEgg)) ?? null,
            runId: lastRun ? Number(lastRun.id) : null,
          }
        : null,
  };
}

/**
 * 次の卵を割る（D213。持ち主の「卵をもっとあけられるようにしてないの？」）。今日のカモが引退して、引退の記録があるときだけ。
 * 今日の行を、次の番号の卵（名前なし・0戦）に置きかえる。引退したカモは、引退の記録（kamo_run）に残っている。
 */
export async function nextEgg(ctx: GameCtx, playerId: string): Promise<SeasonView> {
  const week = jstDate(ctx.now());
  if (week < ALL_EGGS_FROM) throw new GameError('この日は、1日1羽の決まりです');
  const row = await ctx.db.get<{ egg_no: number }>('SELECT egg_no FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  if (!row) throw new GameError('まず今日の卵を育てましょう');
  const eggNo = Number(row.egg_no);
  if ((await runIdOf(ctx, playerId, week, eggNo)) === null) throw new GameError('今日のカモが引退してから、次の卵を割れます');
  if (eggNo >= MAX_EGGS_PER_DAY) throw new GameError('今日はこれ以上卵を割れません。また明日、新しい卵で');
  // 2回続けて押されても1つしか進まないよう、今の番号のときだけ置きかえる
  await ctx.db.run(
    "UPDATE kamo_season SET egg_no = ?, name = '', turns = '[]', stage = 'maiden', races = 0, prize = 0, score = 0, updated_at = ? WHERE player_id = ? AND week = ? AND egg_no = ?",
    eggNo + 1,
    new Date(ctx.now()).toISOString(),
    playerId,
    week,
    eggNo,
  );
  return getSeason(ctx, playerId);
}

/** KAMO CUP を待っていて走れないときの知らせ（版1は今夜21時の G1、版2は申し込んだ KAMO CUP（SG）。D215）。 */
function waitMessage(v: SeasonView): string {
  return careerV2({ date: v.week, eggNo: v.eggNo })
    ? 'KAMO CUP（SG）の発走を待っています（組が決まる前なら、申し込みを取り消すと走れます）'
    : 'G1 は今夜21時の KAMO CUP で走ります';
}

/** 次の1戦を走る前の確かめ（今日の卵になって1日の枠はなくなったので、走れるかを見るだけ。前からの API の形を保つ）。 */
export async function takeSlot(ctx: GameCtx, playerId: string): Promise<SeasonView> {
  const v = await getSeason(ctx, playerId);
  if (v.finished) throw new GameError('今日のカモは引退しました。次の卵を割れます');
  if (v.g1Wait) throw new GameError(waitMessage(v));
  return v;
}

/** 0時を過ぎて WEEK_GRACE_MS までのあいだに、前の日（week）の卵のことが届いたら、前の日の時計にする（D117）。それ以外は、いまの時計のまま。 */
export function lateContext(base: GameCtx, week: unknown): GameCtx {
  const late = week !== jstDate(base.now()) && week === jstDate(base.now() - WEEK_GRACE_MS);
  return late ? { ...base, now: () => base.now() - WEEK_GRACE_MS } : base;
}

/**
 * 今日の卵の1戦を残す。サーバーが今日の手順を再現して確かめ、ゴースト・図鑑・遊んだ日も残す。
 * @param key プレイヤーの鍵（サーバーが決めたもの）
 */
export async function postTurn(base: GameCtx, who: Who, key: string, raw: unknown): Promise<SeasonView> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { week, name, turn } = raw as { week?: unknown; name?: unknown; turn?: unknown };
  // 夜おそくに出走ボタンを押して、送るのが0時を過ぎたときも、少しのあいだは前の日の1戦として受け付ける（D117）
  const ctx = lateContext(base, week);
  const today = jstDate(ctx.now());
  if (week !== today) throw new GameError('今日の卵ではありません。開き直してください');
  const v = await getSeason(ctx, who.playerId);
  if (v.finished) throw new GameError('今日のカモは引退しました。次の卵を割れます');
  const duckName = v.name ?? textOf(name ?? '');
  const prev = v.turns;
  // 夜の G1 は、サーバーが21時に走らせる（画面からは送れない。D125）
  if ((turn as TurnChoice | null)?.cup !== undefined) throw new GameError('G1 は今夜21時の KAMO CUP で走ります');
  // pt で買うエサ（D158）は D207 で外した。前に残した手順の再現のために core には残るが、新しい1戦では受け付けない
  const food = (turn as { food?: unknown } | null)?.food;
  if (PREMIUM_FOODS.some((f) => f === food)) throw new GameError('そのエサは、もう選べません');
  const turns = [...prev, turn as TurnChoice];
  const eggNo = v.eggNo;
  if (prev.length === 0) await refuseUsedEgg(ctx, who.playerId, v.week, eggNo);
  const { map } = await matchesOf(ctx, who.playerId, v.week, eggNo);
  const cups = (await cupsOf(ctx, who.playerId, v.week)).map;
  const lineage = v.lineage ?? undefined;
  const before = prev.length ? replayTurns(key, { date: v.week, eggNo, name: duckName, turns: prev, lineage }, ctx.words.ng, map, cups) : null;
  const after = replayTurns(key, { date: v.week, eggNo, name: duckName, turns, lineage }, ctx.words.ng, map, cups);
  const c = after.career;
  // KAMO CUP を待っているあいだは走れない（版1は今夜21時の G1。版2は申し込んだ KAMO CUP（SG）の発走まで。D215）
  if (v.g1Wait) throw new GameError(waitMessage(v));
  const createdAt = new Date(ctx.now()).toISOString();
  // このレースの分だけを残す（ゴーストは最後の1羽、ほかの人との勝ち負けは増えた分）
  await recordRaces(ctx, who, v.week, after.ghosts.slice(-1), after.faced.slice(before?.faced.length ?? 0), after.looks, createdAt);
  await ctx.db.run(
    `INSERT INTO kamo_season (player_id, week, name, turns, stage, races, prize, score, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id, week) DO UPDATE SET name = excluded.name, turns = excluded.turns, stage = excluded.stage, races = excluded.races, prize = excluded.prize, score = excluded.score, updated_at = excluded.updated_at`,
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
  // 賞金は1戦ごとに手もちの pt へ（D210）。2羽目からは3分の1（D221。一生の賞金どうしの差で入れて、端数をためない）
  const gain = prizePt(v.week, eggNo, c.prize) - prizePt(v.week, eggNo, before?.career.prize ?? 0);
  await creditPrize(ctx, who.playerId, v.week, eggNo, turns.length, gain, c.name);
  await ctx.db.run('INSERT OR IGNORE INTO kamo_day (player_id, date) VALUES (?, ?)', who.playerId, today);
  // みんなで予想（D244）: 部屋のある配信者なら、このレースの着を残す（予想の締め切りと精算）
  const lastRace = c.races[c.races.length - 1];
  if (lastRace) await recordRoomResult(ctx, who.playerId, v.week, eggNo, turns.length - 1, lastRace.place);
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

/** 今日の順位に並べる1羽（シーズンの行か、引退の記録）。 */
interface DayDuck {
  player_id: string;
  name: string;
  stage: string;
  races: number;
  prize: number;
  score: number;
  /** 並べるときの、同じ点・同じ賞金のときの順（先のほうが上）。 */
  at: string;
}

/**
 * その日の、一人ひとりのいちばんよいカモ（D213: 1日に何羽でも育てられるので、今の卵と、引退の記録のうちいちばんよいもの）。
 * 点 → 賞金 → 先に走った順に並べる。
 */
async function bestDucksOf(ctx: GameCtx, week: string): Promise<DayDuck[]> {
  const seasons = await ctx.db.all<{ player_id: string; name: string; stage: string; races: number; prize: number; score: number; updated_at: string }>(
    // 次の卵を割ったばかりで、まだ走っていない卵は並べない
    // 2026-11-22 の卵からは、1羽目だけ（D221。次の卵を割ると、今日の行は2羽目からになる）
    'SELECT player_id, name, stage, races, prize, score, updated_at FROM kamo_season WHERE week = ? AND races > 0 AND (egg_no = 0 OR week < ?)',
    week,
    FIRST_EGG_RANK_FROM,
  );
  const runs =
    week >= ALL_EGGS_FROM
      ? await ctx.db.all<{ player_id: string; name: string; strip: string; prize: number; score: number; created_at: string }>(
          'SELECT player_id, name, strip, prize, score, created_at FROM kamo_run WHERE date = ? AND (egg_no = 0 OR date < ?) ORDER BY id',
          week,
          FIRST_EGG_RANK_FROM,
        )
      : [];
  const all: DayDuck[] = [
    ...seasons.map((r) => ({ ...r, races: Number(r.races), prize: Number(r.prize), score: Number(r.score), at: r.updated_at })),
    ...runs.map((r) => ({
      player_id: r.player_id,
      name: r.name,
      stage: 'retired',
      races: (JSON.parse(r.strip) as unknown[]).length,
      prize: Number(r.prize),
      score: Number(r.score),
      at: r.created_at,
    })),
  ].sort((a, b) => b.score - a.score || b.prize - a.prize || a.at.localeCompare(b.at));
  const seen = new Set<string>();
  return all.filter((d) => {
    if (seen.has(d.player_id)) return false;
    seen.add(d.player_id);
    return true;
  });
}

/** 今日の順位（一人ひとりのその日いちばんよいカモで、点の順。上位20人と自分）。 */
export async function seasonStandings(
  ctx: GameCtx,
  playerId: string | null,
  week: string,
  only?: readonly string[],
): Promise<{ week: string; rows: SeasonRow[]; mine: (SeasonRow & { rank: number }) | null; total: number }> {
  const rows = await bestDucksOf(ctx, week);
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

/** 今の卵（今日のシーズン）のゴーストを足す（1戦を走ったあと、返事のあとで呼ぶ）。引退していれば、なにもしない。 */
export async function fillGhostsFor(ctx: GameCtx, playerId: string, key: string): Promise<void> {
  const v = await getSeason(ctx, playerId);
  if (v.finished) return;
  await fillGhosts(ctx, playerId, v.week, v.eggNo, newCareer(v.week, key, v.eggNo, v.lineage ?? undefined));
}
