/**
 * おかわりの組（D145。持ち主の「おかわりの卵でも、G1 に出られるようにしてあげてもいい」「おかわりは1日1回まで」）。
 * - おかわりの卵のカモが G1 に上がったら、20時30分まで「今夜21時の G1（おかわりの組）」に申し込める（1人1晩1羽。おかわりの卵は1日1個なので自然にそうなる）。
 *   申し込まなければ、今までどおりその場で CPU の G1 を走る。
 * - 今日の卵の KAMO CUP・予想・レーティングとは別の組（公平さを守る）。組は8羽立て（重賞と同じ。D150）。人が足りない組は、前の夜までの G1 の人のカモ・名物のカモ・CPU で8羽に。
 * - 21時を過ぎて最初に読まれたとき、組を走らせて kamo_cup_heat に kind = extra、heat = 20000 + 組の番号で残す。players は "x:プレイヤー"
 *   （今週の卵の再現 cupsOf の LIKE '"プレイヤー"' に当たらないように）。おかわりの卵の続きは画面が持っていて、結果を読んで1戦として足す。
 *   引退の記録のときは、サーバーが practiceCupsOf の組で同じように再現する。
 * - おかわりのカモは、ここで勝っても KAMO CUP の優勝の称号とレーティングには入らない（記録は「G1 優勝」。練習の卵の優勝）。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import { MAIN_SIZE, MAIN_TITLE, cupOption, cupPrepCloseAt } from '../core/duckcup.ts';
import {
  COURSES,
  PLAIN_FOODS,
  SEASON_RACES,
  TACTICS,
  hashSeed,
  ownerNickname,
  rng,
  simulateRace,
  type Entrant,
  type Food,
  type Rival,
  type Tactic,
  type Training,
  type Weather,
} from '../core/duckrace.ts';
import { TRAININGS, prepareTurn, type FixedRace, type TurnChoice } from '../core/duckturn.ts';
import { sha256Hex } from '../core/commit.ts';
import { finalCloseAt, jstDate, kamoKey, replayTurns, type CupMap } from './kamo.ts';
import { fillMain, nightOf } from './kamocup.ts';
import { itemsFor } from './kamowallet.ts';
import { log } from './log.ts';
import { MINUTE_MS } from './time.ts';
import { HEX_RADIX, SEED_HEX_LEN } from './encoding.ts';
import { STALE_MINUTES } from './numbers.ts';

/** 組を残すときの heat の番号の始まり（KAMO CUP の組・ファイナルレースと重ならないように）。 */
export const EXTRA_HEAT_BASE = 20000;
/** 走らせているとみなす時間。 */
const STALE_MS = STALE_MINUTES * MINUTE_MS;
/** 組の player の書き方（今週の卵の再現に当たらないように）。 */
const seatId = (playerId: string) => `x:${playerId}`;

interface ExtraNight {
  date: string;
  heats: string[][];
  fill: Entrant[];
  state: 'open' | 'settling' | 'settled';
}

interface ExtraPrep {
  training: Training;
  food: Food;
  tactic: Tactic;
}

/** 送られた（または保存してあった）調教・エサ・作戦を確かめて読む。決まった値でなければエラー。 */
function readPrep(raw: unknown): ExtraPrep {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const o = raw as Record<string, unknown>;
  if (!TRAININGS.includes(o.training as Training) || !PLAIN_FOODS.includes(o.food as Food) || !TACTICS.includes(o.tactic as Tactic))
    throw new GameError('調教・エサ・作戦が読めません');
  return { training: o.training as Training, food: o.food as Food, tactic: o.tactic as Tactic };
}

/** そのおかわりの卵の自動マッチングの相手（再現に使う）。 */
async function practiceMatches(ctx: GameCtx, playerId: string, date: string, eggNo: number) {
  const rows = await ctx.db.all<{ id: number; race_no: number; rivals: string }>(
    'SELECT id, race_no, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = ?',
    playerId,
    date,
    eggNo,
  );
  return new Map(rows.map((r) => [Number(r.id), { raceNo: Number(r.race_no), rivals: JSON.parse(r.rivals) as Rival[] }]));
}

/** おかわりの卵の、おかわりの組の記録（番号 → 自分から見た組）。引退の記録の再現と、画面の続きに使う。 */
export async function practiceCupsOf(ctx: GameCtx, playerId: string, date: string): Promise<{ map: CupMap; obj: Record<string, FixedRace> }> {
  const rows = await ctx.db.all<{ id: number; seed: number; course: string; weather: string; field: string; players: string }>(
    "SELECT id, seed, course, weather, field, players FROM kamo_cup_heat WHERE date = ? AND kind = 'extra' AND players LIKE ?",
    date,
    `%"${seatId(playerId)}"%`,
  );
  const map: CupMap = new Map();
  const obj: Record<string, FixedRace> = {};
  for (const r of rows) {
    const me = (JSON.parse(r.players) as (string | null)[]).indexOf(seatId(playerId));
    const course = COURSES.find((x) => x.id === r.course);
    if (me < 0 || !course) continue;
    const fixed: FixedRace = { field: JSON.parse(r.field) as Entrant[], me, seed: Number(r.seed), course, weather: r.weather as Weather, title: MAIN_TITLE };
    map.set(Number(r.id), fixed);
    obj[String(r.id)] = fixed;
  }
  return { map, obj };
}

/** 申し込んだおかわりのカモを、手順から作りなおす（G1 クラスでなければ null）。 */
async function practiceDuck(ctx: GameCtx, salt: string, playerId: string, date: string, eggNo: number, name: string, turns: TurnChoice[]) {
  const key = await kamoKey(salt, playerId);
  const items = await itemsFor(ctx, playerId, date, eggNo);
  const c = replayTurns(
    key,
    { date, eggNo, name, turns },
    ctx.words.ng,
    await practiceMatches(ctx, playerId, date, eggNo),
    items,
    (await practiceCupsOf(ctx, playerId, date)).map,
  ).career;
  return c.stage === 'kessho' && c.races.length < SEASON_RACES ? { key, career: c } : null;
}

/** 申し込む（20時30分まで。1人1晩1羽。出し直すと置きかわる）。 */
export async function enterExtra(ctx: GameCtx, salt: string, who: Who, raw: unknown): Promise<void> {
  const date = jstDate(ctx.now());
  if (ctx.now() >= cupPrepCloseAt(date)) throw new GameError('今夜のおかわりの組の申し込みは締め切りました（その場で CPU の G1 を走れます）');
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const o = raw as { eggNo?: unknown; name?: unknown; turns?: unknown };
  if (!Number.isInteger(o.eggNo) || (o.eggNo as number) < 1 || !Array.isArray(o.turns)) throw new GameError('おかわりの卵の記録が読めません');
  const p = readPrep(raw);
  const turns = o.turns as TurnChoice[];
  const duck = await practiceDuck(ctx, salt, who.playerId, date, o.eggNo as number, textOf(o.name ?? ''), turns);
  if (!duck) throw new GameError('おかわりの組に出られるのは、G1 クラスのおかわりのカモだけです');
  // 今週の卵が今夜の KAMO CUP に出る人は、おかわりでは出ない（1人1晩1羽）
  const night = await nightOf(ctx, date);
  if (night?.heats.some((h) => h.includes(who.playerId))) throw new GameError('今夜は今日の卵が G1 に出るので、おかわりの組には出られません');
  if (await ctx.db.get('SELECT 1 FROM kamo_extra_night WHERE date = ?', date))
    throw new GameError('今夜のおかわりの組の申し込みは締め切りました（その場で CPU の G1 を走れます）');
  await ctx.db.run(
    `INSERT INTO kamo_extra_entry (date, player_id, egg_no, name, turns, training, food, tactic, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (date, player_id) DO UPDATE SET egg_no = excluded.egg_no, name = excluded.name, turns = excluded.turns, training = excluded.training, food = excluded.food, tactic = excluded.tactic, created_at = excluded.created_at`,
    date,
    who.playerId,
    o.eggNo as number,
    duck.career.name,
    JSON.stringify(turns),
    p.training,
    p.food,
    p.tactic,
    new Date(ctx.now()).toISOString(),
  );
}

/** 申し込みをやめる（20時30分まで）。 */
export async function cancelExtra(ctx: GameCtx, playerId: string): Promise<void> {
  const date = jstDate(ctx.now());
  const del = await ctx.db.run(
    'DELETE FROM kamo_extra_entry WHERE date = ? AND player_id = ? AND NOT EXISTS (SELECT 1 FROM kamo_extra_night WHERE date = ?)',
    date,
    playerId,
    date,
  );
  if (del.changes === 0 && (await ctx.db.get('SELECT 1 FROM kamo_extra_night WHERE date = ?', date))) throw new GameError('締切を過ぎたので、やめられません');
}

/** その夜のおかわりの組（20時30分を過ぎていて、まだなければ決める）。 */
async function extraNightOf(ctx: GameCtx, date: string): Promise<ExtraNight | null> {
  const row = await ctx.db.get<{ heats: string; fill: string; state: string }>('SELECT heats, fill, state FROM kamo_extra_night WHERE date = ?', date);
  if (row) return { date, heats: JSON.parse(row.heats) as string[][], fill: JSON.parse(row.fill) as Entrant[], state: row.state as ExtraNight['state'] };
  if (ctx.now() < cupPrepCloseAt(date)) return null;
  const entries = await ctx.db.all<{ player_id: string }>('SELECT player_id FROM kamo_extra_entry WHERE date = ? ORDER BY player_id', date);
  const ids = entries.map((e) => e.player_id);
  // 申し込んだ人を日付の種で混ぜて、8羽までの組に分ける（腕前では分けない。練習の組）
  const r = rng(hashSeed(`extraplan:${date}`));
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  const k = Math.ceil(ids.length / MAIN_SIZE);
  const plan: string[][] = [];
  for (let h = 0, at = 0; h < k; h++) {
    const size = Math.floor(ids.length / k) + (h < ids.length % k ? 1 : 0);
    plan.push(ids.slice(at, at + size));
    at += size;
  }
  const need = plan.reduce((a, h) => a + Math.max(0, MAIN_SIZE - h.length), 0);
  const fill = await fillMain(ctx, date, ids, need, hashSeed(`extrafill:${date}`));
  let at = 0;
  const heats = plan.map((h, n) => {
    const seats = h.map(seatId);
    while (seats.length < MAIN_SIZE && at < fill.length) seats.push(`#${at++}`);
    const rr = rng(hashSeed(`extralanes:${date}:${n}`));
    for (let i = seats.length - 1; i > 0; i--) {
      const j = Math.floor(rr() * (i + 1));
      [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    }
    return seats;
  });
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_extra_night (date, heats, fill, state, created_at) VALUES (?, ?, ?, ?, ?)',
    date,
    JSON.stringify(heats),
    JSON.stringify(fill),
    'open',
    new Date(ctx.now()).toISOString(),
  );
  return extraNightOf(ctx, date);
}

/** 出走するおかわりのカモ（申し込みの手順を再現して、申し込んだ調教・エサ・作戦を足した1羽）。 */
async function entrantOf(ctx: GameCtx, salt: string, date: string, playerId: string): Promise<Entrant | null> {
  const e = await ctx.db.get<{ egg_no: number; name: string; turns: string; training: string; food: string; tactic: string }>(
    'SELECT egg_no, name, turns, training, food, tactic FROM kamo_extra_entry WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  if (!e) return null;
  const duck = await practiceDuck(ctx, salt, playerId, date, Number(e.egg_no), e.name, JSON.parse(e.turns) as TurnChoice[]).catch(() => null);
  if (!duck) return null;
  const p = readPrep(e);
  const me = prepareTurn(duck.career, duck.key, { option: 0, training: p.training, food: p.food, tactic: p.tactic }).field.find((x) => x.isPlayer)!;
  return { ...me, isPlayer: false, owner: ownerNickname(playerId) };
}

/** その夜のおかわりの組を、21時を過ぎていれば走らせる。 */
export async function settleExtra(ctx: GameCtx, salt: string, date: string): Promise<void> {
  if (ctx.now() < finalCloseAt(date)) return;
  const night = await extraNightOf(ctx, date);
  if (!night || night.state === 'settled') return;
  const nowIso = new Date(ctx.now()).toISOString();
  const claim = await ctx.db.run(
    "UPDATE kamo_extra_night SET state = 'settling', settled_at = ? WHERE date = ? AND (state = 'open' OR (state = 'settling' AND settled_at < ?))",
    nowIso,
    date,
    new Date(ctx.now() - STALE_MS).toISOString(),
  );
  if (claim.changes === 0) return;
  const { course, weather } = cupOption(date);
  for (const [h, seatsOf] of night.heats.entries()) {
    const no = EXTRA_HEAT_BASE + h;
    if (await ctx.db.get('SELECT 1 FROM kamo_cup_heat WHERE date = ? AND heat = ?', date, no)) continue;
    const seats: { pid: string | null; e: Entrant }[] = [];
    for (const [i, s] of seatsOf.entries()) {
      if (s.startsWith('#')) {
        const f = night.fill[Number(s.slice(1))];
        if (f) seats.push({ pid: null, e: { ...f, lane: i + 1 } });
        continue;
      }
      // 1人の記録が再現できなくても、その人だけ外して走らせる（D135 と同じ）
      const e = await entrantOf(ctx, salt, date, s.slice(2)).catch(() => null);
      if (e) seats.push({ pid: s, e: { ...e, lane: i + 1 } });
      else log.warn('おかわりの組: 出走するカモを作れませんでした', { date });
    }
    const field = seats.map((x) => x.e);
    const seed = parseInt((await sha256Hex(`extra:${salt}:${date}:${h}`)).slice(0, SEED_HEX_LEN), HEX_RADIX);
    const res = simulateRace(field, seed, course, weather);
    await ctx.db.run(
      'INSERT OR IGNORE INTO kamo_cup_heat (date, heat, kind, seed, course, weather, field, players, places, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      date,
      no,
      'extra',
      seed,
      course.id,
      weather,
      JSON.stringify(field),
      JSON.stringify(seats.map((x) => x.pid)),
      JSON.stringify(res.order),
      nowIso,
    );
  }
  await ctx.db.run("UPDATE kamo_extra_night SET state = 'settled', settled_at = ? WHERE date = ?", new Date(ctx.now()).toISOString(), date);
  if (night.heats.length) log.info(`おかわりの組を走らせました: ${date} ${night.heats.length}組`);
}

/** 見回り（cupTick から）: 今日のおかわりの組を、締切を過ぎていれば決め、21時を過ぎていれば走らせる。 */
export async function extraTick(ctx: GameCtx, salt: string): Promise<void> {
  const today = jstDate(ctx.now());
  await extraNightOf(ctx, today);
  await settleExtra(ctx, salt, today);
}

/** 今夜の自分のおかわりの組（画面の欄）。 */
export interface ExtraMine {
  date: string;
  entered: boolean;
  eggNo: number | null;
  prep: ExtraPrep | null;
  closeAt: string;
  startAt: string;
  closed: boolean;
  settled: boolean;
  course: string;
  weather: Weather;
  /** 走らせたあとの自分の組（番号と、自分から見た組）。 */
  heatId: number | null;
  fixed: FixedRace | null;
}

/** 今夜のおかわりの欄に出すもの（申しこんだか・選んだ手順・締切・結果が出たか など）を集める。 */
export async function extraMine(ctx: GameCtx, playerId: string): Promise<ExtraMine> {
  const date = jstDate(ctx.now());
  const e = await ctx.db.get<{ egg_no: number; training: string; food: string; tactic: string }>(
    'SELECT egg_no, training, food, tactic FROM kamo_extra_entry WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  const night = await ctx.db.get<{ state: string }>('SELECT state FROM kamo_extra_night WHERE date = ?', date);
  const cups = await practiceCupsOf(ctx, playerId, date);
  const first = Object.entries(cups.obj)[0];
  const { course, weather } = cupOption(date);
  return {
    date,
    entered: !!e,
    eggNo: e ? Number(e.egg_no) : null,
    prep: e ? readPrep(e) : null,
    closeAt: new Date(cupPrepCloseAt(date)).toISOString(),
    startAt: new Date(finalCloseAt(date)).toISOString(),
    closed: ctx.now() >= cupPrepCloseAt(date),
    settled: night?.state === 'settled',
    course: course.id,
    weather,
    heatId: first ? Number(first[0]) : null,
    fixed: first ? first[1] : null,
  };
}
