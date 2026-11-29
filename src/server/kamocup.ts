/**
 * 毎晩21時の KAMO CUP のサーバー側（D125）。
 * - 出走表: その日はじめて呼ばれたとき（0時すぎ）に、G1 クラスにいて今日の枠が空いているカモで決め、1日変えない（予想できるように）。
 * - 調教・エサ・作戦: 20時30分まで。出さなければ「おまかせ」。
 * - 21時を過ぎて最初に呼ばれたとき、すべての組を走らせ、各人のシーズンに1戦（TurnChoice の cup に組の番号）として残す。
 *   レースの種は秘密の塩から作るので、21時まではだれも結果を計算できない。
 * - どの夜もメインレースがある: KAMO CUP の本戦／人が足りない夜の G1（前の日までの G1 のカモと CPU で埋める）／だれもいない夜は、みんなのカモ（dailyFinal）。
 * - KAMO CUP（SG）（D215。決まりの版2の日）: 出られるのは G1 を勝って申し込んだカモだけ（表は src/server/kamosg.ts）。
 *   組待ちが10羽そろうたびに昼の組（10羽目の15分後に発走）。夜21時の組は、20時30分の組待ちの全員を1組にして、足りない枠を埋めて10羽立て。
 *   予想は、夜21時の組（今夜の予想レース）と、組が決まった昼の組（D217。kamopick.ts）。走らせた組は、どれも kamo_cup_heat に残し、出たカモのシーズンに1戦として足す。
 */
import { legacyTactic, prizePt, raceCapOn, raceGapOn, raceTacticOn, rulesFor, type Section } from '../core/duckrace.ts';
import { duckNamesFor } from '../core/ducknames.ts';
import type { GameCtx, Who } from './ctx.ts';
import { GameError } from './ctx.ts';
import {
  cupOption,
  cupPrepCloseAt,
  eloUpdate,
  fillNote,
  formNote,
  heatName,
  planNight,
  CUP_MAX,
  CUP_MIN,
  MAIN_SIZE,
  RATING_START,
  SG_SIZE,
  SG_START_DELAY_MIN,
  sgDay,
  nightless,
  sgQualified,
  type NightKind,
} from '../core/duckcup.ts';
import {
  BASE_FOODS,
  dayRaceCap,
  FOOD_SECTION,
  PLAIN_FOODS,
  OPPONENT_LEVEL,
  TACTICS,
  careerScore,
  hashSeed,
  makeAbility,
  ownerNickname,
  parimutuelOdds,
  rng,
  simulateRace,
  type Entrant,
  type Food,
  type Rival,
  type Tactic,
  type Training,
  type Weather,
} from '../core/duckrace.ts';
import { TRAININGS, prepareTurn, type TurnChoice } from '../core/duckturn.ts';
import { sha256Hex } from '../core/commit.ts';
import { cupsOf, finalCloseAt, FINAL_LANES, getFinal, jstDate, kamoKey, lineageOf, placeFinalBet, replayTurns, PER_NETWORK, type FinalView } from './kamo.ts';
import { matchesOf } from './kamoseason.ts';
import { log } from './log.ts';
import { STARS, starEntrant } from '../core/duckstars.ts';
import { HTTP } from './http.ts';
import { DAY_MS, ISO_DATE_LEN, MINUTE_MS } from './time.ts';
import { HEX_RADIX, SEED_HEX_LEN } from './encoding.ts';
import { FILL_COND_CENTER, FILL_COND_RANGE, PODIUM_PLACES, STALE_MINUTES } from './numbers.ts';
import { LOOK_TOTAL } from '../core/duckalbum.ts';
import { creditPrize, dressFor } from './kamowallet.ts';
import {
  NIGHT_SG_ID,
  SG_HEAT_BASE,
  addEntry,
  cancelEntry,
  dayCupOf,
  dueDayCups,
  finishEntries,
  formDayCups,
  liveEntry,
  seatEggs,
  seatNight,
  sgEntryCloseAt,
  waitingEntries,
  type DayCup,
} from './kamosg.ts';

/** その夜の出走表。 */
export interface Night {
  date: string;
  kind: NightKind;
  /** 組ごとの枠順（人が足りない夜に足したカモは "#0" のように fill の番号）。 */
  heats: string[][];
  fill: Entrant[];
  state: 'open' | 'settling' | 'settled';
}

/** 出走するカモの調教・エサ・作戦。 */
export interface CupPrep {
  training: Training;
  food: Food;
  tactic: Tactic;
}

/** 走らせているとみなす時間（これを過ぎた settling は、止まったものとしてやり直す）。 */
const STALE_MS = STALE_MINUTES * MINUTE_MS;
/** 名物のカモの並びを混ぜる乱数の種に混ぜる数（夜の種から別の並びを作る） */
const STAR_SHUFFLE_SALT = 0x5bd1e995;
/** 名無しの CPU のカモを作る乱数の種に混ぜる数 */
const CPU_FILL_SALT = 0x27d4eb2f;

/** 出走表に出す1羽（名前・見た目・持ち主・今週の着順）。能力と作戦は出さない。 */
export interface CupEntry {
  lane: number;
  name: string;
  look: number;
  owner: string;
  me: boolean;
  /** 今週の着順（走った順）。 */
  places: number[];
  /** 短評（前走の着順と、いちばん速かった区間。D141）。 */
  note: string;
  /** カモ柱（D267。毎時の予想レース）: 戦績・近走・作戦・コンピューターの見立て。 */
  form?: EntryForm;
}

/** カモ柱の1羽分（D267）。runs・wins は戦績のないカモ（名物のカモ・CPU）では null。自分のカモは、得意・苦手・天気を出さない（隠れた得意）。 */
export interface EntryForm {
  /** 人のカモ・名物のカモ・CPU（D275。戦績がないだけで名物と決めていた）。 */
  kind: 'ghost' | 'star' | 'cpu';
  runs: number | null;
  wins: number | null;
  /** 近走（新しい順）。 */
  recent: number[];
  tactic: Tactic;
  /** 得意な区間・苦手な区間（ほかの2つよりはっきり速い・遅いものだけ）。 */
  strong: Section[];
  weak: Section[];
  weather: Weather | null;
}

/**
 * その夜の出走表（まだなければ、今日のときだけ決める）。
 * @param create 今日の出走表を、なければ決める（前の日はまねできないので決めない）
 */
export async function nightOf(ctx: GameCtx, date: string, create = true): Promise<Night | null> {
  const row = await ctx.db.get<{ kind: string; heats: string; fill: string; state: string }>(
    'SELECT kind, heats, fill, state FROM kamo_cup_night WHERE date = ?',
    date,
  );
  if (row)
    return {
      date,
      kind: row.kind as NightKind,
      heats: JSON.parse(row.heats) as string[][],
      fill: JSON.parse(row.fill) as Entrant[],
      state: row.state as Night['state'],
    };
  // 今日の卵（D147）: 出走表は20時30分（締切）に決める。それまでに G1 に上がった今日のカモが出る
  // 1日に何羽でも（D213）: 出るのは、そのときシーズンの行にいる卵だけ。G1 のまま自分で引退させたカモは、行が retired になるので出ない
  if (!create || date !== jstDate(ctx.now()) || ctx.now() < cupPrepCloseAt(date)) return null;
  // 版3の日（D227）は21時の回がない
  if (nightless(date)) return null;
  const plan = sgDay(date) ? await planSgNight(ctx, date) : await planV1Night(ctx, date);
  // 足りない枠を埋めるカモ（前の日までの G1 の人のカモ → 名物のカモ → CPU）を、ここで決めておく（予想する人が出走表を見られるように）
  // 人が少ない夜の G1 メインレースは8羽、KAMO CUP はどの組も10羽立て（D150）
  const size = plan.kind === 'cup' ? CUP_MAX : MAIN_SIZE;
  const need = plan.heats.reduce((a, h) => a + Math.max(0, size - h.length), 0);
  const fill = plan.kind === 'final' ? [] : await fillMain(ctx, date, plan.heats.flat(), need, hashSeed(`fill:${date}`));
  let at = 0;
  // 枠順は、組ごとに日付の種で混ぜる（レーティングの順に内から並べない）。ここで決めて、予想は枠番で受け付ける
  const heats = plan.heats.map((h, k) => {
    const seats = [...h];
    while (seats.length < size && at < fill.length) seats.push(`#${at++}`);
    const r = rng(hashSeed(`lanes:${date}:${k}`));
    for (let i = seats.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    }
    return seats;
  });
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_cup_night (date, kind, heats, fill, state, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    date,
    plan.kind,
    JSON.stringify(heats),
    JSON.stringify(fill),
    'open',
    new Date(ctx.now()).toISOString(),
  );
  const saved = await nightOf(ctx, date, false);
  // KAMO CUP（SG）: 出走表に入った組待ちの申し込みを、夜の組に座らせる（同時に決めても、残った出走表のとおりに）
  if (saved && sgDay(date))
    await seatNight(
      ctx,
      date,
      saved.heats.flat().filter((s) => !s.startsWith('#')),
    );
  return saved;
}

/** 版1の日の夜の組: G1 クラスにいる今日のカモが、みな出る（レーティング順の組。D125）。 */
async function planV1Night(ctx: GameCtx, date: string): Promise<{ kind: NightKind; heats: string[][] }> {
  const seasons = await ctx.db.all<{ player_id: string; prize: number; races: number }>(
    "SELECT player_id, prize, races FROM kamo_season WHERE week = ? AND stage = 'kessho' AND races < ?",
    date,
    dayRaceCap(date),
  );
  const seats = [];
  for (const s of seasons) {
    const r = await ctx.db.get<{ rating: number }>('SELECT rating FROM kamo_rating WHERE player_id = ?', s.player_id);
    seats.push({ playerId: s.player_id, rating: Number(r?.rating ?? RATING_START), prize: Number(s.prize) });
  }
  return planNight(seats);
}

/**
 * KAMO CUP（SG）の日の夜21時の組（D215）: 組待ちの申し込みの全員で1組（10羽そろっていれば、先に昼の組になっている）。
 * だれも申し込んでいない夜は、これまでどおり、みんなのカモのレース。
 */
async function planSgNight(ctx: GameCtx, date: string): Promise<{ kind: NightKind; heats: string[][] }> {
  await formDayCups(ctx, date);
  const humans = (await waitingEntries(ctx, date)).slice(0, SG_SIZE).map((e) => e.playerId);
  return humans.length ? { kind: 'cup', heats: [humans] } : { kind: 'final', heats: [] };
}

/** おまかせの調教・エサ・作戦（コースのいちばん長い区間を調教し、その区間のエサ。作戦は自在）。隠れた能力は使わない。 */
export function autoPrep(date: string): CupPrep {
  const { course } = cupOption(date);
  const longest = course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
  const food: Food = BASE_FOODS.find((f) => FOOD_SECTION[f] === longest) ?? 'aona';
  return { training: longest, food, tactic: 'jizai' };
}

/** 送られた調教・エサ・作戦を確かめる。 */
function readPrep(raw: unknown): CupPrep {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const o = raw as Record<string, unknown>;
  if (!TRAININGS.includes(o.training as Training) || !PLAIN_FOODS.includes(o.food as Food) || !TACTICS.includes(o.tactic as Tactic))
    throw new GameError('調教・エサ・作戦が読めません');
  return { training: o.training as Training, food: o.food as Food, tactic: o.tactic as Tactic };
}

/** 今夜の調教・エサ・作戦を決める（出走するカモだけ。20時30分まで。出し直すと置きかわる）。 */
export async function setCupPrep(ctx: GameCtx, playerId: string, raw: unknown): Promise<void> {
  const date = jstDate(ctx.now());
  const p = readPrep(raw);
  // KAMO CUP（SG）の日は、調教・エサ・作戦は申し込みといっしょに決める（enterSg。D215）
  if (sgDay(date)) throw new GameError('KAMO CUP（SG）は、申し込みの欄から決めます');
  if (ctx.now() >= cupPrepCloseAt(date)) throw new GameError('今夜の KAMO CUP の締切を過ぎました');
  // 出走表は締切に決まるので、それまでは今日のカモが G1 にいれば決められる（D147）
  const s = await ctx.db.get<{ stage: string }>('SELECT stage FROM kamo_season WHERE player_id = ? AND week = ?', playerId, date);
  if (s?.stage !== 'kessho') throw new GameError('今夜は出走しません');
  await ctx.db.run(
    `INSERT INTO kamo_cup_prep (date, player_id, training, food, tactic, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (date, player_id) DO UPDATE SET training = excluded.training, food = excluded.food, tactic = excluded.tactic, created_at = excluded.created_at`,
    date,
    playerId,
    p.training,
    p.food,
    p.tactic,
    new Date(ctx.now()).toISOString(),
  );
}

/**
 * 今のシーズンのカモ（手順を再現したもの）。まだ走っていない・引退の記録がある（D213）なら null。
 * @param eggNo 申し込んだときの卵の番号（KAMO CUP（SG）。次の卵を割っていたら null）
 */
async function seasonNow(ctx: GameCtx, salt: string, date: string, playerId: string, eggNo?: number) {
  const week = date;
  const season = await ctx.db.get<{ name: string; turns: string; egg_no: number }>(
    'SELECT name, turns, egg_no FROM kamo_season WHERE player_id = ? AND week = ?',
    playerId,
    week,
  );
  if (!season || season.turns === '[]') return null;
  const egg = Number(season.egg_no);
  if (eggNo !== undefined && egg !== eggNo) return null;
  // 出走表のあとに G1 のまま引退させたカモ（引退の記録がある）は出ない（D213。その枠は空ける）
  if (await ctx.db.get('SELECT 1 FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', playerId, week, egg)) return null;
  const key = await kamoKey(salt, playerId);
  const turns = JSON.parse(season.turns) as TurnChoice[];
  const matches = (await matchesOf(ctx, playerId, week, egg)).map;
  const cups = (await cupsOf(ctx, playerId, week)).map;
  // 親を受け継ぐのは、その日の1羽目の卵だけ（D213）
  const lineage = egg === 0 ? await lineageOf(ctx, playerId, week) : undefined;
  const career = replayTurns(key, { date: week, eggNo: egg, name: season.name, turns, lineage }, ctx.words.ng, matches, cups).career;
  return { eggNo: egg, key, name: season.name, turns, matches, lineage, career };
}

/**
 * 出走するカモを、今のシーズンから作る（手順を再現して、今夜の調教・エサ・作戦を足した1羽）。
 * @param eggNo 申し込んだときの卵の番号（KAMO CUP（SG）。次の卵を割っていたら出ない）
 */
async function entrantOf(ctx: GameCtx, salt: string, date: string, playerId: string, eggNo?: number) {
  const now = await seasonNow(ctx, salt, date, playerId, eggNo);
  if (!now) return null;
  const { key, turns, matches, lineage } = now;
  const c = now.career;
  if (c.stage !== 'kessho') return null;
  const saved = await ctx.db.get<{ training: string; food: string; tactic: string }>(
    'SELECT training, food, tactic FROM kamo_cup_prep WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  const p = saved ? readPrep(saved) : autoPrep(date);
  const choice: TurnChoice = { option: 0, training: p.training, food: p.food, tactic: p.tactic };
  const me = prepareTurn(c, key, choice).field.find((e) => e.isPlayer)!;
  return {
    playerId,
    eggNo: now.eggNo,
    key,
    name: now.name,
    turns,
    matches,
    lineage,
    career: c,
    choice,
    prepped: !!saved,
    // 出走表の見た目は、持ち主が今かぶせているかぶりもの（D217。見た目はレースの結果に関係しない）
    entrant: { ...me, isPlayer: false, owner: ownerNickname(playerId), look: await dressFor(ctx, playerId, me.look) } as Entrant,
  };
}

/** 人が足りない夜の G1 の残りの枠（前の日までの G1 のカモ。足りなければ CPU）。 */
/** KAMO CUP の人が足りない枠に、G1 を勝ったほかの人のカモだけを入れる決まりの版（D292）。 */
const G1_ONLY_FILL_RULES = 5;

/** 人が足りない夜の枠を埋めるカモ（ほかの人のカモ → 名物のカモ → 名無しの CPU）。 */
export async function fillMain(ctx: GameCtx, date: string, humans: readonly string[], need: number, seed: number): Promise<Entrant[]> {
  const out: Entrant[] = [];
  if (need <= 0) return out;
  const rows = await ctx.db.all<{ owner_player_id: string; rival: string }>(
    "SELECT owner_player_id, rival FROM kamo_ghost WHERE stage IN ('kessho', 'g2') AND created_at < ? ORDER BY CASE stage WHEN 'kessho' THEN 0 ELSE 1 END, id DESC LIMIT 120",
    new Date(Date.parse(`${date}T00:00:00+09:00`)).toISOString(),
  );
  const owners = new Set(humans);
  for (const r of rows) {
    if (out.length >= need || owners.has(r.owner_player_id)) continue;
    owners.add(r.owner_player_id);
    const g = JSON.parse(r.rival) as Rival;
    // 版5の日（D292）: KAMO CUP は全羽 G1 を勝ったカモ。ほかの人のカモは、戦績に G1 の勝ちがあるものだけ
    if (rulesFor(date) >= G1_ONLY_FILL_RULES && g.record?.main?.stage !== 'kessho') continue;
    out.push({
      name: g.name,
      lane: 0,
      ability: g.ability,
      cond: g.cond,
      look: g.look,
      // 版1の計算で走るので、版3の作戦は前の作戦に読みかえる（D245）
      tactic: legacyTactic(g.tactic),
      owner: g.owner,
      ...(g.waza?.length ? { waza: g.waza } : {}),
      ...(g.kuse?.length ? { kuse: g.kuse } : {}),
    });
  }
  // 名物のカモ（G1 並み・特徴なし。D144）を、名無しの CPU より先に。夜ごとに並びを混ぜる
  const stars = [...STARS];
  const sr = rng(seed ^ STAR_SHUFFLE_SALT);
  for (let i = stars.length - 1; i > 0; i--) {
    const j = Math.floor(sr() * (i + 1));
    [stars[i], stars[j]] = [stars[j]!, stars[i]!];
  }
  for (const st of stars) if (out.length < need) out.push(starEntrant(st));
  const r = rng(seed ^ CPU_FILL_SALT);
  const used = new Set(out.map((e) => e.name));
  while (out.length < need) {
    const names = duckNamesFor(date);
    let nm = names[Math.floor(r() * names.length)]!;
    while (used.has(nm)) nm = names[Math.floor(r() * names.length)]!;
    used.add(nm);
    out.push({
      name: nm,
      lane: 0,
      ability: makeAbility(r, OPPONENT_LEVEL.kessho),
      cond: (r() - FILL_COND_CENTER) * FILL_COND_RANGE,
      look: Math.floor(r() * LOOK_TOTAL),
      tactic: TACTICS[Math.floor(r() * TACTICS.length)]!,
    });
  }
  return out;
}

/** 組のレースの種（秘密の塩から。21時までは公開しない）。 */
async function heatSeed(salt: string, date: string, heat: number): Promise<number> {
  return parseInt((await sha256Hex(`cup:${salt}:${date}:${heat}`)).slice(0, SEED_HEX_LEN), HEX_RADIX);
}

/** 走らせる1組（夜の組・KAMO CUP（SG）の昼の組）。 */
interface HeatPlan {
  date: string;
  /** kamo_cup_heat に残す種類（夜は NightKind、昼の KAMO CUP（SG）は sg）。 */
  kind: NightKind | 'sg';
  /** kamo_cup_heat に残す組の番号（夜は 0 から、昼は SG_HEAT_BASE + 組の id）。 */
  heat: number;
  /** 枠順（埋めたカモは "#0" のように fill の番号）。 */
  seats: readonly string[];
  fill: readonly Entrant[];
  /** KAMO CUP（SG）: 申し込んだときの卵の番号（次の卵を割ったカモは出さない）。版1の夜は undefined。 */
  eggs?: Map<string, number>;
}

/** 1つの組を走らせて残し、出たカモのシーズンに1戦として足す（2回呼ばれても二重にしない）。 */
async function runHeat(ctx: GameCtx, salt: string, plan: HeatPlan): Promise<void> {
  const { date, kind, heat, eggs } = plan;
  const seatsOf = plan.seats;
  const week = date;
  const day = 0;
  // 1人の記録が再現できなくても（名前の NG 語が増えたなど）、その人だけ外して組は走らせる（全員の画面を止めない。D135）
  const humans = (
    await Promise.all(
      seatsOf
        .filter((s) => !s.startsWith('#'))
        .filter((p) => !eggs || eggs.has(p))
        .map((p) =>
          entrantOf(ctx, salt, date, p, eggs?.get(p)).catch((e: unknown) => {
            log.warn('KAMO CUP: 出走するカモを作れませんでした', { date, error: (e as Error).message });
            return null;
          }),
        ),
    )
  ).filter((x): x is NonNullable<typeof x> => !!x);
  const nowIso = new Date(ctx.now()).toISOString();
  let row = await ctx.db.get<{ id: number; players: string; places: string }>(
    'SELECT id, players, places FROM kamo_cup_heat WHERE date = ? AND heat = ?',
    date,
    heat,
  );
  let fresh = false;
  if (!row) {
    if (!humans.length) return;
    const seed = await heatSeed(salt, date, heat);
    // 枠番は出走表を決めたときのまま（予想は枠番で受け付けている。出られなかったカモの枠は空ける）
    const seats: { pid: string | null; e: Entrant }[] = [];
    for (const [i, s] of seatsOf.entries()) {
      if (s.startsWith('#')) {
        const f = plan.fill[Number(s.slice(1))];
        if (f) seats.push({ pid: null, e: { ...f, lane: i + 1 } });
        continue;
      }
      const h = humans.find((x) => x.playerId === s);
      if (h) seats.push({ pid: h.playerId, e: { ...h.entrant, lane: i + 1 } });
    }
    const field = seats.map((s) => s.e);
    const { course, weather } = cupOption(date);
    const res = simulateRace(field, seed, course, weather, false, 'ryo', 1, raceGapOn(date), raceCapOn(date), raceTacticOn(date));
    const ins = await ctx.db.run(
      'INSERT OR IGNORE INTO kamo_cup_heat (date, heat, kind, seed, course, weather, field, players, places, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      date,
      heat,
      kind,
      seed,
      course.id,
      weather,
      JSON.stringify(field),
      JSON.stringify(seats.map((s) => s.pid)),
      JSON.stringify(res.order),
      nowIso,
    );
    fresh = ins.changes > 0;
    row = await ctx.db.get<{ id: number; players: string; places: string }>(
      'SELECT id, players, places FROM kamo_cup_heat WHERE date = ? AND heat = ?',
      date,
      heat,
    );
    if (!row) throw new GameError('組を残せませんでした', HTTP.serverError);
  }
  const heatId = Number(row.id);
  for (const h of humans) {
    if (h.turns.some((t) => t.cup === heatId)) continue;
    const turns = [...h.turns, { ...h.choice, cup: heatId }];
    let after: ReturnType<typeof replayTurns>;
    try {
      after = replayTurns(
        h.key,
        { date: week, eggNo: h.eggNo, name: h.name, turns, lineage: h.lineage },
        ctx.words.ng,
        h.matches,
        (await cupsOf(ctx, h.playerId, week)).map,
      );
    } catch (e) {
      log.warn('KAMO CUP: シーズンに足せませんでした', { date, error: (e as Error).message });
      continue;
    }
    const c = after.career;
    // 夜の1戦の賞金も、手もちの pt へ（D210。前の賞金はシーズンの表から）
    const prev = await ctx.db.get<{ prize: number }>('SELECT prize FROM kamo_season WHERE player_id = ? AND week = ?', h.playerId, week);
    // 2羽目からは3分の1（D221）
    await creditPrize(ctx, h.playerId, week, h.eggNo, turns.length, prizePt(week, h.eggNo, c.prize) - prizePt(week, h.eggNo, Number(prev?.prize ?? 0)), c.name);
    const ghost = after.ghosts[after.ghosts.length - 1];
    await ctx.db.batch([
      {
        sql: 'UPDATE kamo_season SET turns = ?, stage = ?, races = ?, prize = ?, score = ?, updated_at = ? WHERE player_id = ? AND week = ? AND egg_no = ?',
        params: [JSON.stringify(turns), c.stage, c.races.length, c.prize, careerScore(c), nowIso, h.playerId, week, h.eggNo],
      },
      {
        sql: 'INSERT OR IGNORE INTO kamo_slot (player_id, week, slot, how, created_at) VALUES (?, ?, ?, ?, ?)',
        params: [h.playerId, week, day, 'cup', nowIso],
      },
      ...(ghost
        ? [
            {
              sql: 'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
              params: [week, 'kessho', h.playerId, JSON.stringify({ ...ghost.rival, look: h.entrant.look, owner: ownerNickname(h.playerId) }), nowIso],
            },
          ]
        : []),
      // 自分で決めて出た夜は、遊んだ日に数える（おまかせだけの夜は数えない）
      ...(h.prepped ? [{ sql: 'INSERT OR IGNORE INTO kamo_day (player_id, date) VALUES (?, ?)', params: [h.playerId, date] }] : []),
      ...after.looks.map((l) => ({ sql: 'INSERT OR IGNORE INTO kamo_seen (player_id, look) VALUES (?, ?)', params: [h.playerId, l] })),
    ]);
  }
  // レーティング（KAMO CUP の組だけ。走らせたその1回だけ動かす）
  if (fresh && kind === 'cup') {
    const players = JSON.parse(row.players) as (string | null)[];
    const order = JSON.parse(row.places) as number[];
    const idx = players.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
    const before = await Promise.all(
      idx.map(async (i) =>
        Number((await ctx.db.get<{ rating: number }>('SELECT rating FROM kamo_rating WHERE player_id = ?', players[i]!))?.rating ?? RATING_START),
      ),
    );
    const sub = order.filter((i) => idx.includes(i)).map((i) => idx.indexOf(i));
    const next = eloUpdate(before, sub);
    await ctx.db.batch(
      idx.map((i, k) => ({
        sql: 'INSERT INTO kamo_rating (player_id, rating, races, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT (player_id) DO UPDATE SET rating = excluded.rating, races = races + 1, updated_at = excluded.updated_at',
        params: [players[i]!, next[k]!, nowIso],
      })),
    );
  }
}

/** その夜の組を、21時を過ぎていれば走らせる（すでに走らせていれば何もしない）。 */
export async function settleNight(ctx: GameCtx, salt: string, date: string): Promise<void> {
  if (ctx.now() < finalCloseAt(date)) return;
  const night = await nightOf(ctx, date);
  if (!night || night.state === 'settled') return;
  const nowIso = new Date(ctx.now()).toISOString();
  if (night.kind === 'final') {
    await ctx.db.run("UPDATE kamo_cup_night SET state = 'settled', settled_at = ? WHERE date = ?", nowIso, date);
    return;
  }
  const claim = await ctx.db.run(
    "UPDATE kamo_cup_night SET state = 'settling', settled_at = ? WHERE date = ? AND (state = 'open' OR (state = 'settling' AND settled_at < ?))",
    nowIso,
    date,
    new Date(ctx.now() - STALE_MS).toISOString(),
  );
  if (claim.changes === 0) return;
  try {
    // KAMO CUP（SG）の日は、夜の組に座った申し込みの卵の番号で出す（引退させた・次の卵を割ったカモの枠は空ける。D215）
    const eggs = sgDay(date) ? await seatEggs(ctx, date, NIGHT_SG_ID) : undefined;
    for (const [h, seats] of night.heats.entries())
      await runHeat(ctx, salt, { date, kind: night.kind, heat: h, seats, fill: night.fill, ...(eggs ? { eggs } : {}) });
    await ctx.db.run("UPDATE kamo_cup_night SET state = 'settled', settled_at = ? WHERE date = ?", new Date(ctx.now()).toISOString(), date);
    if (eggs) await finishEntries(ctx, date, NIGHT_SG_ID);
    log.info(`KAMO CUP を走らせました: ${date} ${night.kind} ${night.heats.length}組`);
  } catch (e) {
    log.error(`KAMO CUP を走らせられませんでした: ${date}`, e);
    throw e;
  }
}

/** 画面を開いたときの見回り: 今日の出走表を決め、前の日と今日の21時の組を、まだなら走らせる。 */
export async function cupTick(ctx: GameCtx, salt: string): Promise<void> {
  const today = jstDate(ctx.now());
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
  // 見回りが失敗しても、開いた画面（今週のようすなど）は返す。失敗はログに残し、次に開かれたときにやり直す（D135）
  const safe = async (what: string, f: () => Promise<unknown>): Promise<void> => {
    try {
      await f();
    } catch (e) {
      log.error(`夜のレースの見回りに失敗: ${what}`, e);
    }
  };
  await safe(`KAMO CUP ${yesterday}`, () => settleNight(ctx, salt, yesterday));
  await safe(`KAMO CUP（SG）の昼の組 ${yesterday}`, () => sgTick(ctx, salt, yesterday));
  await safe(`KAMO CUP（SG）の昼の組 ${today}`, () => sgTick(ctx, salt, today));
  await safe(`KAMO CUP の出走表 ${today}`, () => nightOf(ctx, today));
  await safe(`KAMO CUP ${today}`, () => settleNight(ctx, salt, today));
}

/** KAMO CUP（SG）の見回り（D215）: 組待ちが10羽そろっていれば昼の組を作り、発走の時刻を過ぎた昼の組を走らせる。 */
async function sgTick(ctx: GameCtx, salt: string, date: string): Promise<void> {
  if (!sgDay(date)) return;
  if (date === jstDate(ctx.now())) await formDayCups(ctx, date);
  for (const cup of await dueDayCups(ctx, date)) await settleDayCup(ctx, salt, cup);
}

/** 昼の組を走らせる（すでに走らせていれば何もしない。止まった走らせかけは、しばらくしてやり直す）。 */
async function settleDayCup(ctx: GameCtx, salt: string, cup: DayCup): Promise<void> {
  const nowIso = new Date(ctx.now()).toISOString();
  const claim = await ctx.db.run(
    "UPDATE kamo_sg SET state = 'settling', settled_at = ? WHERE id = ? AND (state = 'open' OR (state = 'settling' AND settled_at < ?))",
    nowIso,
    cup.id,
    new Date(ctx.now() - STALE_MS).toISOString(),
  );
  if (claim.changes === 0) return;
  const eggs = await seatEggs(ctx, cup.date, cup.id);
  await runHeat(ctx, salt, { date: cup.date, kind: 'sg', heat: SG_HEAT_BASE + cup.id, seats: cup.seats, fill: [], eggs });
  await ctx.db.run("UPDATE kamo_sg SET state = 'settled', settled_at = ? WHERE id = ?", new Date(ctx.now()).toISOString(), cup.id);
  await finishEntries(ctx, cup.date, cup.id);
  log.info(`KAMO CUP（SG）の昼の組を走らせました: ${cup.date} #${cup.id}`);
}

/** 出走表に出す形にする（名前・見た目・持ち主・今週の着順）。 */
async function entriesOf(ctx: GameCtx, salt: string, night: Night, heat: number, playerId: string | null): Promise<CupEntry[]> {
  const eggs = sgDay(night.date) ? await seatEggs(ctx, night.date, NIGHT_SG_ID) : undefined;
  return seatEntriesOf(ctx, salt, night.date, night.heats[heat]!, night.fill, playerId, eggs);
}

/** 枠順から、出走表に出す形にする（夜の組・KAMO CUP（SG）の昼の組）。eggs は申し込んだときの卵の番号（KAMO CUP（SG）のとき）。 */
async function seatEntriesOf(
  ctx: GameCtx,
  salt: string,
  date: string,
  seats: readonly string[],
  fill: readonly Entrant[],
  playerId: string | null,
  eggs?: Map<string, number>,
): Promise<CupEntry[]> {
  const out: CupEntry[] = [];
  for (const [i, s] of seats.entries()) {
    if (s.startsWith('#')) {
      const f = fill[Number(s.slice(1))];
      if (f) out.push({ lane: i + 1, name: f.name, look: f.look, owner: f.owner ?? '', me: false, places: [], note: fillNote(f.owner, f.name) });
      continue;
    }
    if (eggs && !eggs.has(s)) continue;
    const e = await entrantOf(ctx, salt, date, s, eggs?.get(s)).catch(() => null);
    if (!e) continue;
    out.push({
      lane: i + 1,
      name: e.career.name,
      look: e.entrant.look,
      owner: ownerNickname(s),
      me: s === playerId,
      places: e.career.races.map((r) => r.place),
      note: formNote(e.career.races),
    });
  }
  return out;
}

/** 走らせたあとの組（再現に使う公開の形）。 */
export interface HeatView {
  id: number;
  heat: number;
  name: string;
  field: Entrant[];
  seed: number;
  course: string;
  weather: Weather;
  order: number[];
  /** 自分の添字（出ていなければ -1）。 */
  me: number;
}

/** 走らせた組を読む（自分の位置だけ付けて返す。ほかの人の player_id は出さない）。 */
export async function heatView(ctx: GameCtx, date: string, heat: number, playerId: string | null): Promise<HeatView | null> {
  const r = await ctx.db.get<{ id: number; kind: string; seed: number; course: string; weather: string; field: string; players: string; places: string }>(
    'SELECT id, kind, seed, course, weather, field, players, places FROM kamo_cup_heat WHERE date = ? AND heat = ?',
    date,
    heat,
  );
  if (!r) return null;
  const players = JSON.parse(r.players) as (string | null)[];
  return {
    id: Number(r.id),
    heat,
    // KAMO CUP（SG）の昼の組は1組だけの本戦（D215）
    name: r.kind === 'sg' ? heatName('cup', 0) : heatName(r.kind as NightKind, heat),
    field: JSON.parse(r.field) as Entrant[],
    seed: Number(r.seed),
    course: r.course,
    weather: r.weather as Weather,
    order: JSON.parse(r.places) as number[],
    me: playerId ? players.indexOf(playerId) : -1,
  };
}

/** 今夜の自分の KAMO CUP（出るか・組・締切・調教など・出走表・走らせたあとの結果）。 */
export interface CupMine {
  date: string;
  kind: NightKind;
  /** 組の数と、出る人数（出走表の前は、今のところ G1 にいる今日のカモの数）。 */
  heats: number;
  entrants: number;
  /** 出走表が決まった（20時30分を過ぎた。D147）。 */
  planned: boolean;
  /** 自分の組（出ないなら null）。 */
  heat: number | null;
  heatName: string | null;
  prepCloseAt: string;
  startAt: string;
  prepClosed: boolean;
  settled: boolean;
  prep: CupPrep | null;
  /** 自分の組の出走表（走らせる前）。 */
  field: CupEntry[];
  /** その夜のコースと天気（全部の組で同じ）。 */
  course: string;
  weather: Weather;
  /** 走らせたあとの自分の組。 */
  result: HeatView | null;
  /** KAMO CUP（SG）の日（決まりの版2の日）だけ: 申し込みのようす（D215）。 */
  sg?: SgMine;
}

/** KAMO CUP（SG）の自分のようす（D215）。 */
export interface SgMine {
  /** 今日のカモが出られる（G1 を勝った、引退していない今日のカモ）。 */
  qualified: boolean;
  /** 今日のカモが G1 クラスにいる（出られなくても「G1 を勝つと出られます」と案内する）。 */
  g1: boolean;
  /** 申し込み: none（していない）/ wait（組待ち。取り消せる）/ seated（組が決まった）。 */
  state: 'none' | 'wait' | 'seated';
  /** 組待ちの申し込みの数（自分もふくむ）。 */
  waiting: number;
  /** 1組の頭数（10羽そろうと開く）。 */
  size: number;
  /** 10羽そろってから発走までの分。 */
  delayMinutes: number;
  /** 今日の申し込みを受け付けている（昼の組が0時の前に発走できるあいだ）。 */
  open: boolean;
  closeAt: string;
  /** 今夜21時の組の出走表が決まった（20時30分を過ぎた）。 */
  nightPlanned: boolean;
  /** 決まった組（seated のとき）: 発走の時刻・夜21時の組か・出走表。 */
  cup: { startAt: string; night: boolean; field: CupEntry[] } | null;
}

/** KAMO CUP（SG）の日の、自分の KAMO CUP（D215）。夜21時の組と、昼の組（10羽そろうたび）。 */
async function sgCupMine(ctx: GameCtx, salt: string, playerId: string, date: string, night: Night | null): Promise<CupMine> {
  const { course, weather } = cupOption(date);
  const saved = await ctx.db.get<{ training: string; food: string; tactic: string }>(
    'SELECT training, food, tactic FROM kamo_cup_prep WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  const now = await seasonNow(ctx, salt, date, playerId).catch(() => null);
  const c = now?.career;
  const g1 = c?.stage === 'kessho';
  const live = now ? await liveEntry(ctx, playerId, date, now.eggNo) : undefined;
  const waiting = (await waitingEntries(ctx, date)).length;
  let cup: SgMine['cup'] = null;
  if (live?.state === 'seated' && live.sgId === NIGHT_SG_ID && night) {
    const h = night.heats.findIndex((x) => x.includes(playerId));
    cup = { startAt: new Date(finalCloseAt(date)).toISOString(), night: true, field: h >= 0 ? await entriesOf(ctx, salt, night, h, playerId) : [] };
  } else if (live?.state === 'seated' && live.sgId !== null) {
    const d = await dayCupOf(ctx, live.sgId);
    if (d) cup = { startAt: d.startAt, night: false, field: await seatEntriesOf(ctx, salt, date, d.seats, [], playerId, await seatEggs(ctx, date, d.id)) };
  }
  const humans = night ? night.heats.reduce((a, h) => a + h.filter((s) => !s.startsWith('#')).length, 0) : waiting;
  return {
    date,
    kind: night ? night.kind : waiting > 0 ? 'cup' : 'final',
    heats: night ? night.heats.length : 0,
    entrants: humans,
    planned: !!night,
    heat: live?.state === 'seated' && live.sgId === NIGHT_SG_ID ? 0 : null,
    heatName: null,
    prepCloseAt: new Date(cupPrepCloseAt(date)).toISOString(),
    startAt: new Date(finalCloseAt(date)).toISOString(),
    prepClosed: ctx.now() >= cupPrepCloseAt(date),
    settled: night?.state === 'settled',
    prep: saved ? readPrep(saved) : null,
    field: [],
    course: course.id,
    weather,
    result: null,
    sg: {
      qualified: !!c && g1 && sgQualified(c),
      g1,
      state: live?.state === 'seated' ? 'seated' : live ? 'wait' : 'none',
      waiting,
      size: SG_SIZE,
      delayMinutes: SG_START_DELAY_MIN,
      open: ctx.now() < sgEntryCloseAt(date),
      closeAt: new Date(sgEntryCloseAt(date)).toISOString(),
      nightPlanned: !!night,
      cup,
    },
  };
}

/**
 * KAMO CUP（SG）に申し込む（D215）。G1 を勝った、引退していない今日のカモだけ。調教・エサ・作戦もいっしょに決める。
 * 組待ちのあいだに出し直すと、調教・エサ・作戦だけ置きかわる。組待ちが10羽そろったら、その場で昼の組を作る。
 */
export async function enterSg(ctx: GameCtx, salt: string, playerId: string, raw: unknown): Promise<void> {
  const date = jstDate(ctx.now());
  if (!sgDay(date)) throw new GameError('この日は、KAMO CUP（SG）の申し込みはありません');
  const p = readPrep(raw);
  if (ctx.now() >= sgEntryCloseAt(date)) throw new GameError('今日の KAMO CUP（SG）の申し込みは締め切りました。また明日');
  const now = await seasonNow(ctx, salt, date, playerId);
  if (!now || now.career.stage === 'retired') throw new GameError('KAMO CUP（SG）に申し込めるカモがいません');
  if (now.career.stage !== 'kessho' || !sgQualified(now.career)) throw new GameError('KAMO CUP（SG）に出られるのは、G1 を勝ったカモだけです');
  const live = await liveEntry(ctx, playerId, date, now.eggNo);
  if (live?.state === 'seated') throw new GameError('組が決まったので、もう変えられません');
  await ctx.db.run(
    `INSERT INTO kamo_cup_prep (date, player_id, training, food, tactic, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (date, player_id) DO UPDATE SET training = excluded.training, food = excluded.food, tactic = excluded.tactic, created_at = excluded.created_at`,
    date,
    playerId,
    p.training,
    p.food,
    p.tactic,
    new Date(ctx.now()).toISOString(),
  );
  if (!live) await addEntry(ctx, playerId, date, now.eggNo);
  await formDayCups(ctx, date);
}

/** KAMO CUP（SG）の申し込みを取り消す（組待ちのあいだだけ。D215）。 */
export async function cancelSg(ctx: GameCtx, playerId: string): Promise<void> {
  const date = jstDate(ctx.now());
  const row = await ctx.db.get<{ egg_no: number }>('SELECT egg_no FROM kamo_season WHERE player_id = ? AND week = ?', playerId, date);
  const live = row ? await liveEntry(ctx, playerId, date, Number(row.egg_no)) : undefined;
  if (!live) throw new GameError('KAMO CUP（SG）に申し込んでいません');
  if (live.state === 'seated' || !(await cancelEntry(ctx, playerId, date, live.eggNo))) throw new GameError('組が決まったので、もう取り消せません');
}

/** 今夜の自分の KAMO CUP。 */
export async function cupMine(ctx: GameCtx, salt: string, playerId: string): Promise<CupMine> {
  const date = jstDate(ctx.now());
  const night = await nightOf(ctx, date);
  // KAMO CUP（SG）の日は、申し込みのようす（D215）
  if (sgDay(date)) return sgCupMine(ctx, salt, playerId, date, night);
  const { course, weather } = cupOption(date);
  const saved0 = await ctx.db.get<{ training: string; food: string; tactic: string }>(
    'SELECT training, food, tactic FROM kamo_cup_prep WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  // 出走表の前（20時30分まで）: 今のところ G1 にいる今日のカモの数から、夜の形を見込む（D147）
  if (!night) {
    const n = Number((await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_season WHERE week = ? AND stage = 'kessho'", date))?.n ?? 0);
    const me = await ctx.db.get<{ stage: string }>('SELECT stage FROM kamo_season WHERE player_id = ? AND week = ?', playerId, date);
    return {
      date,
      kind: n >= CUP_MIN ? 'cup' : n > 0 ? 'main' : 'final',
      heats: 0,
      entrants: n,
      planned: false,
      heat: me?.stage === 'kessho' ? 0 : null,
      heatName: null,
      prepCloseAt: new Date(cupPrepCloseAt(date)).toISOString(),
      startAt: new Date(finalCloseAt(date)).toISOString(),
      prepClosed: false,
      settled: false,
      prep: saved0 ? readPrep(saved0) : null,
      field: [],
      course: course.id,
      weather,
      result: null,
    };
  }
  const heat = night.heats.findIndex((h) => h.includes(playerId));
  const saved = saved0;
  const settled = night.state === 'settled';
  return {
    date,
    kind: night.kind,
    heats: night.heats.length,
    entrants: night.heats.reduce((a, h) => a + h.filter((s) => !s.startsWith('#')).length, 0),
    planned: true,
    heat: heat >= 0 ? heat : null,
    heatName: heat >= 0 ? heatName(night.kind, heat) : null,
    prepCloseAt: new Date(cupPrepCloseAt(date)).toISOString(),
    startAt: new Date(finalCloseAt(date)).toISOString(),
    prepClosed: ctx.now() >= cupPrepCloseAt(date),
    settled,
    prep: saved ? readPrep(saved) : null,
    field: heat >= 0 && !settled ? await entriesOf(ctx, salt, night, heat, playerId) : [],
    course: course.id,
    weather,
    result: heat >= 0 && settled ? await heatView(ctx, date, heat, playerId) : null,
  };
}

/** 今夜のメインレース（予想の画面）。みんなのカモの夜は、これまでの FinalView。 */
export interface MainView extends FinalView {
  kind: NightKind;
  /** 「本戦」「メインレース」（みんなのカモの夜は null）。 */
  heatName: string | null;
  /** 走らせる前の出走表（みんなのカモの夜は空。画面が dailyFinal で作る）。 */
  entries: CupEntry[];
  /** 走らせたあとのメインレース（再現に使う）。 */
  race: HeatView | null;
  course: string | null;
  weatherOf: Weather | null;
  /** その夜の組の数。 */
  heats: number;
  /** 予想を受け付けている（今夜の出走表が決まる20時30分から。D147）。 */
  open: boolean;
  openAt: string;
}

/** 今夜のメインレースの様子（締切の前は出走表・人数・倍率、走らせたあとは結果も）。 */
export async function getMain(ctx: GameCtx, salt: string, playerId: string | null, date: string): Promise<MainView> {
  const night = await nightOf(ctx, date);
  if (!night || night.kind === 'final') {
    const v = await getFinal(ctx, salt, playerId, date);
    return {
      ...v,
      kind: 'final',
      heatName: null,
      entries: [],
      race: null,
      course: null,
      weatherOf: null,
      heats: 0,
      open: ctx.now() >= cupPrepCloseAt(date),
      openAt: new Date(cupPrepCloseAt(date)).toISOString(),
    };
  }
  const seats = night.heats[0]!;
  const settledRace = night.state === 'settled' ? await heatView(ctx, date, 0, playerId) : null;
  // 倍率と人数は枠番の順（1枠から。出られなかったカモの枠もふくむ）
  const size = seats.length;
  const rows = await ctx.db.all<{ lane: number; n: number }>(
    'WITH c AS (SELECT lane, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY created_at, player_id) AS rn FROM kamo_bet WHERE date = ?) SELECT lane, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY lane',
    date,
    PER_NETWORK,
  );
  const counts = Array.from({ length: size }, (_, i) => Number(rows.find((r) => Number(r.lane) === i + 1)?.n ?? 0));
  const mineRow = playerId ? await ctx.db.get<{ lane: number }>('SELECT lane FROM kamo_bet WHERE player_id = ? AND date = ?', playerId, date) : undefined;
  const close = finalCloseAt(date);
  const { course, weather } = cupOption(date);
  return {
    date,
    closeAt: new Date(close).toISOString(),
    closed: ctx.now() >= close,
    counts,
    odds: parimutuelOdds(counts.map((n) => n * 100)),
    mine: mineRow ? Number(mineRow.lane) : null,
    seed: settledRace?.seed ?? null,
    winnerLane: settledRace ? settledRace.field[settledRace.order[0]!]!.lane : null,
    top3: settledRace ? settledRace.order.slice(0, PODIUM_PLACES).map((i) => settledRace.field[i]!.lane) : null,
    kind: night.kind,
    heatName: heatName(night.kind, 0),
    entries: settledRace ? [] : await entriesOf(ctx, salt, night, 0, playerId),
    race: settledRace,
    course: course.id,
    weatherOf: weather,
    heats: night.heats.length,
    open: true,
    openAt: new Date(cupPrepCloseAt(date)).toISOString(),
  };
}

/** 今夜のメインレースに予想する（締切まで、1人1つ）。人のカモの夜は、出走表の頭数まで。 */
export async function placeMainBet(ctx: GameCtx, who: Who, raw: unknown): Promise<void> {
  const date = jstDate(ctx.now());
  // 21時の回がない日（版3。D227）は受け付けない（API に直接送れていた。D348）。ある日も、予想は今夜の出走表が決まってから（D147）
  if (nightless(date)) throw new GameError('21時の予想レースはありません。毎時0分の予想レースで予想できます');
  if (ctx.now() < cupPrepCloseAt(date)) throw new GameError('今夜の予想は、出走表が決まる20時30分からです');
  const night = await nightOf(ctx, date);
  const max = !night || night.kind === 'final' ? FINAL_LANES : night.heats[0]!.length; // 人のカモの夜は、メインレースの出走表の頭数まで（足したカモもふくむ）
  await placeFinalBet(ctx, who, raw, max);
}

/** 昼の組の、走らせる前の出走表（予想の画面。D217）。 */
export async function dayCupEntries(ctx: GameCtx, salt: string, cup: DayCup, playerId: string | null): Promise<CupEntry[]> {
  return seatEntriesOf(ctx, salt, cup.date, cup.seats, [], playerId, await seatEggs(ctx, cup.date, cup.id));
}
