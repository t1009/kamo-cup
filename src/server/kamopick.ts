/**
 * 予想をどこでも（D217。持ち主の「pt の予想は21時の回だけ。どうにかなりませんか」）。
 * - 毎時の予想レース: 毎時0分（日本時間）に10羽。最近の強い人のカモ（ゴースト）と名物のカモ。12・18・21時は G1 を勝ったカモだけの SG 予想レース（D268）。21時の回がある日（版2まで）は、21時の毎時のレースはない。
 *   予想できるのは、次に発走するレースだけ（前のレースの発走から、そのレースの発走まで）。的中は 20pt × 締切のときの倍率。
 * - 昼の KAMO CUP（SG）: 組が決まってから発走まで予想できる。的中は 100pt × 倍率（版2まで。版3からは KAMO CUP はすぐ走るので、昼の組はない。D227）。
 * - 夜21時の予想（版2まで）は kamo_bet と settleFinals（kamowallet.ts）。版3（D227）からは21時の回がなく、受け付けない（D348）。
 * 予想は1人1レースに1つ（発走までは出し直すと置きかわる）。無料で、外れても減らない。的中は開いたときに足す（cupTick と同じく、見に来たときに）。
 * 帳面は kamo_pick（レースの番号 'h:日付:時' / 'sg:組の id'）、毎時のレースの出走表は kamo_hourly、pt の記帳は種類 pick・番号はレースの番号。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError } from './ctx.ts';
import { nightless } from '../core/duckcup.ts';
import {
  CUP_PICK_PT,
  cupOption,
  cupPrepCloseAt,
  fillNote,
  hourlyField,
  hourlyKey,
  hourlyOption,
  isHourlySlot,
  isSgPickSlot,
  pickBaseOf,
  pickPayout,
} from '../core/duckcup.ts';
import {
  ALL_COURSES,
  SECTIONS,
  courseById,
  legacyTactic,
  parimutuelOdds,
  raceCapAt,
  raceTacticAt,
  raceGapAt,
  simulateRace,
  type Entrant,
  type Rival,
  type Weather,
} from '../core/duckrace.ts';
import { sha256Hex } from '../core/commit.ts';
import { finalCloseAt, jstDate, PER_NETWORK } from './kamo.ts';
import { credit } from './kamowallet.ts';
import { dayCupEntries, heatView, type CupEntry, type EntryForm } from './kamocup.ts';
import { starByName } from '../core/duckstars.ts';
import { SG_HEAT_BASE, dayCupOf, dayCupsOn, type DayCup } from './kamosg.ts';
import { DAY_MS, HOUR_MS } from './time.ts';
import { HEX_RADIX, SEED_HEX_LEN } from './encoding.ts';

/** 毎時のレースの候補にする人のカモ（ゴースト）の、ここ何日の分（日）。 */
const HOURLY_GHOST_DAYS = 3;
/** 毎時のレースの候補として読むゴーストの数（新しい順）。 */
const HOURLY_GHOST_POOL = 120;
/** 的中を見に行く日数（それより前の予想は、もう足さない）。 */
const PICK_SETTLE_DAYS = 14;
/** 自分の予想の結果を並べる時間（ミリ秒。発走からこの時間まで。D329）。 */
const MY_PICKS_WINDOW_MS = DAY_MS;
/** 自分の予想の結果を並べる数の上限（新しい順。D329）。 */
const MY_PICKS_MAX = 12;
/** 画面のまとめに出す、その日の昼の KAMO CUP（SG）の数（新しい順）。 */
const HUB_CUPS_MAX = 3;
/** 1日の時の数（0〜23時）。 */
const HOURS_PER_DAY = 24;
/** レースの番号の頭（毎時の予想レース・昼の KAMO CUP（SG））。 */
const HOURLY_HEAD = 'h:';
const SG_HEAD = 'sg:';
/** 人のカモの短評（毎時のレース。最近の G1・G2 を走ったゴースト）。 */
const GHOST_NOTE = 'ほかの人のカモ（最近の G1・G2）';

/** 得意・苦手と見る、区間の能力の差（まん中の区間とくらべて、これより離れていれば）。 */
const FORM_GAP = 1;

/**
 * カモ柱の1羽分（D267。持ち主の「予想にはカモ柱あったほうがいい。得意なコース形態も書いてほしい」）。
 * 区間の能力は、まん中の区間より FORM_GAP 以上速い区間を得意、遅い区間を苦手にする（名物のカモは平らなので、どちらもない）。
 * @param me 予想する人自身のカモ（隠れた得意を出さない）
 */
export function entryForm(e: Entrant, me: boolean): EntryForm {
  const v = SECTIONS.map((s) => e.ability[s]);
  const mid = v.toSorted((a, b) => a - b)[1]!;
  return {
    kind: e.owner ? 'ghost' : starByName(e.name) ? 'star' : 'cpu',
    runs: e.record?.runs ?? null,
    wins: e.record?.wins ?? null,
    recent: e.record?.recent ?? [],
    tactic: e.tactic ?? 'jizai',
    strong: me ? [] : SECTIONS.filter((s) => e.ability[s] - mid >= FORM_GAP),
    weak: me ? [] : SECTIONS.filter((s) => mid - e.ability[s] >= FORM_GAP),
    weather: me ? null : e.ability.weather,
  };
}

/** 毎時のレースの1つの時（日付・時・発走の時刻）。 */
interface Slot {
  date: string;
  hour: number;
  key: string;
  start: number;
}

/** 予想の画面の1レース（毎時の予想レース・昼の KAMO CUP（SG））。 */
export interface PickRaceView {
  race: string;
  kind: 'hourly' | 'sg';
  /** SG の予想レースの回か（D268。毎時のレースのうち、G1 を勝ったカモだけの回）。 */
  sg?: boolean;
  startAt: string;
  /** 発走した（予想は締め切り）。 */
  closed: boolean;
  /** 的中の払い戻しのもと（pt。払い戻しは これ × 倍率）。 */
  base: number;
  /** 出走表（枠番の順）。 */
  entries: CupEntry[];
  /** 枠ごとの予想した人数と倍率（枠番の順）。 */
  counts: number[];
  odds: number[];
  mine: number | null;
  course: string;
  weather: Weather;
  /** 発走のあとだけ: 再現に使う出走表と種、着順、1着の枠。 */
  result: { field: Entrant[]; seed: number; order: number[]; winnerLane: number } | null;
  /** 自分の払い戻し（足したあとだけ。外れは 0。予想していない・まだなら null）。 */
  payout: number | null;
}

/** 予想の画面（次の毎時のレース・ひとつ前の毎時のレース・今日の昼の KAMO CUP（SG）・今夜21時）。 */
export interface PredictHub {
  now: string;
  next: PickRaceView;
  last: PickRaceView | null;
  /** ここ24時間に自分が予想して発走したレース（新しい順。D329）。予想していない人は空。 */
  history: PickRaceView[];
  cups: PickRaceView[];
  /** 夜21時の予想レース（版3の日はない。D227）。 */
  night: { startAt: string; openAt: string; open: boolean; closed: boolean; mine: number | null; payout: number | null } | null;
}

/** その時の発走の時刻（ミリ秒。日本時間のその時の0分）。 */
function slotStart(date: string, hour: number): number {
  return Date.parse(`${date}T${String(hour).padStart(2, '0')}:00:00+09:00`);
}

/** 前の日・今日・次の日の毎時のレースの時（発走の早い順）。 */
function slotsAround(now: number): Slot[] {
  const out: Slot[] = [];
  for (const d of [jstDate(now - DAY_MS), jstDate(now), jstDate(now + DAY_MS)])
    for (let h = 0; h < HOURS_PER_DAY; h++) if (isHourlySlot(h, d)) out.push({ date: d, hour: h, key: hourlyKey(d, h), start: slotStart(d, h) });
  return out;
}

/** 次に発走する毎時のレースと、その受け付けの始まり（ひとつ前のレースの発走）。ひとつ前のレース（なければ null）も返す。 */
function hourlyNow(now: number): { next: Slot; openAt: number; prev: Slot | null } {
  const slots = slotsAround(now);
  const i = slots.findIndex((s) => s.start > now);
  const prev = slots[i - 1] ?? null;
  // 次の日の分まで並べているので、次のレースはかならずある
  return { next: slots[i]!, openAt: prev ? prev.start : now - HOUR_MS, prev };
}

/** いちばん新しく発走した毎時のレース（番号と発走の時刻。発走の通知に使う。D261）。 */
export function startedHourly(now: number): { key: string; start: number } | null {
  const prev = hourlyNow(now).prev;
  return prev ? { key: prev.key, start: prev.start } : null;
}

/** レースの結果の種（秘密の塩から。発走までは公開しない）。 */
async function pickSeed(salt: string, race: string): Promise<number> {
  return parseInt((await sha256Hex(`pick:${salt}:${race}`)).slice(0, SEED_HEX_LEN), HEX_RADIX);
}

/** 毎時のレースの行。 */
interface HourlyRow {
  race: string;
  date: string;
  hour: number;
  start_at: string;
  field: string;
  players: string;
  course: string;
  weather: string;
}

/** 毎時のレースの行を読む（なければ undefined）。 */
async function hourlyRow(ctx: GameCtx, race: string): Promise<HourlyRow | undefined> {
  return ctx.db.get<HourlyRow>('SELECT race, date, hour, start_at, field, players, course, weather FROM kamo_hourly WHERE race = ?', race);
}

/**
 * 次の毎時のレースの出走表を、なければ決めて残す（受け付けの始まりより前のゴーストから選ぶので、いつ開いても同じ）。
 * 人のカモの見た目は、ゴーストに残した持ち主のかぶりもの（D217）。
 */
async function ensureHourly(ctx: GameCtx, slot: Slot, openAt: number): Promise<HourlyRow> {
  const have = await hourlyRow(ctx, slot.key);
  if (have) return have;
  // SG の回（D268）は、G1 を勝ったカモ（戦績の主な勝ちが G1）に SQL の側で絞ってから LIMIT（D275。あとで絞ると、人が増えたとき入らなくなる）
  const sgSlot = isSgPickSlot(slot.date, slot.hour);
  const rows = await ctx.db.all<{ owner_player_id: string; rival: string }>(
    `SELECT owner_player_id, rival FROM kamo_ghost WHERE stage IN ('kessho', 'g2') AND created_at >= ? AND created_at < ?${sgSlot ? " AND json_extract(rival, '$.record.main.stage') = 'kessho'" : ''} ORDER BY id DESC LIMIT ?`,
    new Date(openAt - HOURLY_GHOST_DAYS * DAY_MS).toISOString(),
    new Date(openAt).toISOString(),
    HOURLY_GHOST_POOL,
  );
  const pidOf = new Map<string, string>();
  // SG の回（D268）は、G1 を勝ったカモ（KAMO CUP の出走権をとったカモ）の記録だけ
  const sg = isSgPickSlot(slot.date, slot.hour);
  const pool = sg ? rows.filter((r) => (JSON.parse(r.rival) as Rival).record?.main?.stage === 'kessho') : rows;
  const ghosts: Entrant[] = pool.map((r) => {
    const g = JSON.parse(r.rival) as Rival;
    pidOf.set(`${g.owner}\u0000${g.name}`, r.owner_player_id);
    return {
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
      // 戦績（カモ柱に出す。D267）
      ...(g.record ? { record: g.record } : {}),
    };
  });
  const field = hourlyField(slot.date, slot.hour, ghosts);
  const { course, weather } = hourlyOption(slot.date, slot.hour);
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_hourly (race, date, hour, start_at, field, players, course, weather, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    slot.key,
    slot.date,
    slot.hour,
    new Date(slot.start).toISOString(),
    JSON.stringify(field),
    JSON.stringify(field.map((e) => (e.owner ? (pidOf.get(`${e.owner}\u0000${e.name}`) ?? null) : null))),
    course.id,
    weather,
    new Date(ctx.now()).toISOString(),
  );
  const row = await hourlyRow(ctx, slot.key);
  if (!row) throw new GameError('毎時の予想レースを用意できませんでした');
  return row;
}

/** 枠ごとの予想した人数（同じ回線のまとまりからは、先に予想した PER_NETWORK 人まで）。 */
async function pickCounts(ctx: GameCtx, race: string, size: number): Promise<number[]> {
  const rows = await ctx.db.all<{ lane: number; n: number }>(
    'WITH c AS (SELECT lane, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY created_at, player_id) AS rn FROM kamo_pick WHERE race = ?) SELECT lane, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY lane',
    race,
    PER_NETWORK,
  );
  return Array.from({ length: size }, (_, i) => Number(rows.find((r) => Number(r.lane) === i + 1)?.n ?? 0));
}

/** 倍率（パリミュチュエル。人数1人を100とみなす。夜の予想と同じ）。 */
function oddsOf(counts: readonly number[]): number[] {
  return parimutuelOdds(counts.map((n) => n * 100));
}

/** 毎時のレースの結果（発走のあとだけ）。 */
async function hourlyResult(salt: string, row: HourlyRow): Promise<NonNullable<PickRaceView['result']>> {
  const field = JSON.parse(row.field) as Entrant[];
  const course = courseById(row.course) ?? ALL_COURSES[0]!;
  const seed = await pickSeed(salt, row.race);
  const res = simulateRace(
    field,
    seed,
    course,
    row.weather as Weather,
    false,
    'ryo',
    1,
    raceGapAt(Date.parse(row.start_at)),
    raceCapAt(Date.parse(row.start_at)),
    raceTacticAt(Date.parse(row.start_at)),
  );
  return { field, seed, order: res.order, winnerLane: field[res.order[0]!]!.lane };
}

/** 昼の KAMO CUP（SG）の結果（走らせたあとだけ。人がだれも出られなかった組は null）。 */
async function sgResult(ctx: GameCtx, cup: DayCup): Promise<PickRaceView['result']> {
  if (cup.state !== 'settled') return null;
  const h = await heatView(ctx, cup.date, SG_HEAT_BASE + cup.id, null);
  if (!h) return null;
  return { field: h.field, seed: h.seed, order: h.order, winnerLane: h.field[h.order[0]!]!.lane };
}

/** 自分の予想と、足した払い戻し。 */
async function mineOf(ctx: GameCtx, race: string, playerId: string | null): Promise<{ mine: number | null; payout: number | null }> {
  if (!playerId) return { mine: null, payout: null };
  const p = await ctx.db.get<{ lane: number }>('SELECT lane FROM kamo_pick WHERE player_id = ? AND race = ?', playerId, race);
  const l = await ctx.db.get<{ amount: number }>("SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'pick' AND ref = ?", playerId, race);
  return { mine: p ? Number(p.lane) : null, payout: l ? Number(l.amount) : null };
}

/** 毎時のレースの画面の形。 */
async function hourlyView(ctx: GameCtx, salt: string, row: HourlyRow, playerId: string | null): Promise<PickRaceView> {
  const field = JSON.parse(row.field) as Entrant[];
  const players = JSON.parse(row.players) as (string | null)[];
  const closed = ctx.now() >= Date.parse(row.start_at);
  const counts = await pickCounts(ctx, row.race, field.length);
  return {
    race: row.race,
    kind: 'hourly',
    startAt: row.start_at,
    closed,
    base: pickBaseOf(row.race),
    sg: isSgPickSlot(row.date, row.hour),
    entries: field.map((e, i) => ({
      lane: e.lane,
      name: e.name,
      look: e.look,
      owner: e.owner ?? '',
      me: !!playerId && players[i] === playerId,
      places: [],
      note: e.owner ? GHOST_NOTE : fillNote(undefined, e.name),
      form: entryForm(e, !!playerId && players[i] === playerId),
    })),
    counts,
    odds: oddsOf(counts),
    ...(await mineOf(ctx, row.race, playerId)),
    course: row.course,
    weather: row.weather as Weather,
    result: closed ? await hourlyResult(salt, row) : null,
  };
}

/** 昼の KAMO CUP（SG）の画面の形。 */
async function sgView(ctx: GameCtx, salt: string, cup: DayCup, playerId: string | null): Promise<PickRaceView> {
  const race = `${SG_HEAD}${cup.id}`;
  const closed = cup.state !== 'open' || ctx.now() >= Date.parse(cup.startAt);
  const result = await sgResult(ctx, cup);
  const counts = await pickCounts(ctx, race, cup.seats.length);
  const { course, weather } = cupOption(cup.date);
  return {
    race,
    kind: 'sg',
    startAt: cup.startAt,
    closed,
    base: CUP_PICK_PT,
    entries: result
      ? result.field.map((e) => ({ lane: e.lane, name: e.name, look: e.look, owner: e.owner ?? '', me: false, places: [], note: '' }))
      : await dayCupEntries(ctx, salt, cup, playerId),
    counts,
    odds: oddsOf(counts),
    ...(await mineOf(ctx, race, playerId)),
    course: course.id,
    weather,
    result,
  };
}

/** 予想を受け取る（{ race, lane }）。次の毎時のレースか、組が決まって発走の前の昼の KAMO CUP（SG）だけ。出し直すと置きかわる。 */
export async function placePick(ctx: GameCtx, who: Who, raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { race, lane } = raw as { race?: unknown; lane?: unknown };
  if (typeof race !== 'string') throw new GameError('レースが読めません');
  let size: number;
  if (race.startsWith(HOURLY_HEAD)) {
    const { next, openAt } = hourlyNow(ctx.now());
    if (race !== next.key) throw new GameError('このレースは、いまは予想できません（予想できるのは、次に発走する毎時のレースです）');
    size = (JSON.parse((await ensureHourly(ctx, next, openAt)).field) as Entrant[]).length;
  } else if (race.startsWith(SG_HEAD)) {
    const cup = await dayCupOf(ctx, Number(race.slice(SG_HEAD.length)));
    if (!cup || `${SG_HEAD}${cup.id}` !== race) throw new GameError('その KAMO CUP は見つかりません');
    if (cup.state !== 'open' || ctx.now() >= Date.parse(cup.startAt)) throw new GameError('この KAMO CUP の予想は締め切りました');
    size = cup.seats.length;
  } else throw new GameError('レースが読めません');
  if (!Number.isInteger(lane) || (lane as number) < 1 || (lane as number) > size) throw new GameError('枠の番号が読めません');
  await ctx.db.run(
    `INSERT INTO kamo_pick (player_id, race, lane, network_key, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (player_id, race) DO UPDATE SET lane = excluded.lane, created_at = excluded.created_at`,
    who.playerId,
    race,
    lane as number,
    who.networkKey,
    new Date(ctx.now()).toISOString(),
  );
}

/** そのレースの答え（払い戻しのもと・1着の枠・倍率）。まだ発走していない・走らせていなければ null。 */
async function outcomeOf(ctx: GameCtx, salt: string, race: string): Promise<{ base: number; winnerLane: number | null; odds: number[] } | null> {
  if (race.startsWith(HOURLY_HEAD)) {
    const row = await hourlyRow(ctx, race);
    if (!row || ctx.now() < Date.parse(row.start_at)) return null;
    const res = await hourlyResult(salt, row);
    return { base: pickBaseOf(race), winnerLane: res.winnerLane, odds: oddsOf(await pickCounts(ctx, race, (JSON.parse(row.field) as Entrant[]).length)) };
  }
  const cup = await dayCupOf(ctx, Number(race.slice(SG_HEAD.length)));
  if (cup?.state !== 'settled') return null;
  // 人がだれも出られず走らなかった組は、だれも当たらない
  const res = await sgResult(ctx, cup);
  return { base: CUP_PICK_PT, winnerLane: res?.winnerLane ?? null, odds: oddsOf(await pickCounts(ctx, race, cup.seats.length)) };
}

/**
 * 1つの予想レースのようす（的中カード用。D227）。毎時の予想レース（h:日付:時）と、版2の昼の KAMO CUP（sg:組）。なければ null。
 * @returns レースのようすと、その日付（カードの日付）
 */
export async function pickRaceOf(ctx: GameCtx, salt: string, race: string, playerId: string): Promise<{ view: PickRaceView; date: string } | null> {
  if (race.startsWith(HOURLY_HEAD)) {
    const row = await hourlyRow(ctx, race);
    return row ? { view: await hourlyView(ctx, salt, row, playerId), date: row.date } : null;
  }
  if (!race.startsWith(SG_HEAD)) return null;
  const cup = await dayCupOf(ctx, Number(race.slice(SG_HEAD.length)));
  return cup ? { view: await sgView(ctx, salt, cup, playerId), date: cup.date } : null;
}

/** 発走の過ぎた予想のうち、まだ足していない的中を足す（外れも 0 で記帳して、次から見に行かない。同じレースは1回だけ）。 */
export async function settlePicks(ctx: GameCtx, salt: string, playerId: string): Promise<void> {
  const picks = await ctx.db.all<{ race: string; lane: number }>(
    `SELECT p.race, p.lane FROM kamo_pick p WHERE p.player_id = ? AND p.created_at >= ?
     AND NOT EXISTS (SELECT 1 FROM kamo_pt_log l WHERE l.player_id = p.player_id AND l.kind = 'pick' AND l.ref = p.race)`,
    playerId,
    new Date(ctx.now() - PICK_SETTLE_DAYS * DAY_MS).toISOString(),
  );
  for (const p of picks) {
    const o = await outcomeOf(ctx, salt, p.race);
    if (!o) continue;
    const lane = Number(p.lane);
    const won = lane === o.winnerLane;
    await credit(ctx, playerId, 'pick', p.race, won ? pickPayout(o.base, o.odds[lane - 1] ?? 1) : 0, won ? `${lane}` : null);
  }
}

/**
 * 自分の予想の結果（D329。持ち主の「予想したレースが見られるようにしてほしい」）。ここ24時間に予想して発走したレースを、新しい順に。
 * 予想の画面の「ひとつ前の回」だけでは、予想して閉じた人が、自分の予想した回の結果を見られなかった。
 */
export async function myPickResults(ctx: GameCtx, salt: string, playerId: string): Promise<PickRaceView[]> {
  const now = ctx.now();
  // 予想は発走の前（毎時のレースは1時間前から）に出すので、出した時刻は発走より最大で1時間早い
  const picks = await ctx.db.all<{ race: string }>(
    'SELECT race FROM kamo_pick WHERE player_id = ? AND created_at >= ? ORDER BY created_at DESC',
    playerId,
    new Date(now - MY_PICKS_WINDOW_MS - HOUR_MS).toISOString(),
  );
  const out: PickRaceView[] = [];
  for (const p of picks) {
    const r = await pickRaceOf(ctx, salt, p.race, playerId);
    if (!r?.view.closed || !r.view.result) continue;
    if (now - Date.parse(r.view.startAt) > MY_PICKS_WINDOW_MS) continue;
    out.push(r.view);
  }
  return out.sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)).slice(0, MY_PICKS_MAX);
}

/** 予想の画面のまとめ（次の毎時のレースは、なければここで出走表を決める）。 */
export async function predictHub(ctx: GameCtx, salt: string, playerId: string | null): Promise<PredictHub> {
  const now = ctx.now();
  const { next, openAt, prev } = hourlyNow(now);
  const nextRow = await ensureHourly(ctx, next, openAt);
  const prevRow = prev ? await hourlyRow(ctx, prev.key) : undefined;
  const today = jstDate(now);
  const cups = await dayCupsOn(ctx, today, HUB_CUPS_MAX);
  const bet = playerId ? await ctx.db.get<{ lane: number }>('SELECT lane FROM kamo_bet WHERE player_id = ? AND date = ?', playerId, today) : undefined;
  const paid = playerId
    ? await ctx.db.get<{ amount: number }>("SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'final' AND ref = ?", playerId, today)
    : undefined;
  return {
    now: new Date(now).toISOString(),
    next: await hourlyView(ctx, salt, nextRow, playerId),
    last: prevRow ? await hourlyView(ctx, salt, prevRow, playerId) : null,
    history: playerId ? await myPickResults(ctx, salt, playerId) : [],
    cups: await Promise.all(cups.map((c) => sgView(ctx, salt, c, playerId))),
    night: nightless(today)
      ? null
      : {
          startAt: new Date(finalCloseAt(today)).toISOString(),
          openAt: new Date(cupPrepCloseAt(today)).toISOString(),
          open: now >= cupPrepCloseAt(today),
          closed: now >= finalCloseAt(today),
          mine: bet ? Number(bet.lane) : null,
          payout: paid ? Number(paid.amount) : null,
        },
  };
}
