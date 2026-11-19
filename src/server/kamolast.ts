/**
 * 毎晩21時15分のファイナルレースのサーバー側（D130。持ち主の「高知の最終レースのようなファイナルレース」）。
 * - 出られるのは、まだ未勝利の今週のカモ（今日の1戦をまだ走っていないとき）。出るかは自分で決める（20時30分まで。やめられる）。
 *   申し込むと、その日の1戦がファイナルレースになる（ほかの1戦は走れない）。
 * - 出走表: 20時30分を過ぎて最初に呼ばれたときに、申し込んだカモを日付の種で混ぜて6羽までの組に分ける。
 *   人が足りない組は、前の日までのほかの人の未勝利のカモ（足りなければ CPU）で埋める。
 * - 21時15分を過ぎて最初に呼ばれたとき、すべての組を走らせ、各人のシーズンに1戦（TurnChoice の cup に組の番号）として残す。
 *   組は kamo_cup_heat に kind = last で残すので、画面とサーバーの再現は KAMO CUP と同じ仕組み（FixedRace）で動く。
 * - 1着なら L をとばして重賞へ（advance。記録の title が LAST_TITLE）。レーティングは動かさない。
 * - どの夜もファイナルレースはある（申し込みが0羽の夜は、ほかの人の未勝利のカモと CPU の6羽）。予想は1組を、出走表が決まる20時30分から発走の21時15分まで（D131）。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError } from './ctx.ts';
import { cupPrepCloseAt, fillNote, formNote, lastHeatName, lastOption, lastStartAt, planLast, LAST_FILL_LEVEL, LAST_SIZE } from '../core/duckcup.ts';
import {
  DUCK_NAMES,
  PLAIN_FOODS,
  SEASON_RACES,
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
  type Training,
  type Weather,
} from '../core/duckrace.ts';
import { TRAININGS, prepareTurn, type TurnChoice } from '../core/duckturn.ts';
import { sha256Hex } from '../core/commit.ts';
import { cupsOf, jstDate, kamoKey, lineageOf, replayTurns, PER_NETWORK } from './kamo.ts';
import { matchesOf } from './kamoseason.ts';
import { heatView, type CupEntry, type HeatView } from './kamocup.ts';
import { log } from './log.ts';
import { HTTP } from './http.ts';
import { DAY_MS, ISO_DATE_LEN, MINUTE_MS } from './time.ts';
import { HEX_RADIX, SEED_HEX_LEN } from './encoding.ts';
import { FILL_COND_CENTER, FILL_COND_RANGE, PODIUM_PLACES, STALE_MINUTES } from './numbers.ts';
import { LOOK_TOTAL } from '../core/duckalbum.ts';

/** 組を残すときの heat の番号の始まり（KAMO CUP の組 0〜 と重ならないように。100 だと G1 が1,000羽の夜に重なるので、大きく離した。D135）。 */
export const LAST_HEAT_BASE = 10000;
/** 走らせているとみなす時間（kamocup.ts と同じ）。 */
const STALE_MS = STALE_MINUTES * MINUTE_MS;

/** ファイナルレースの調教とエサ。 */
export interface LastPrep {
  training: Training;
  food: Food;
}

/** その夜のファイナルレースの出走表。 */
interface LastNight {
  date: string;
  heats: string[][];
  fill: Entrant[];
  state: 'open' | 'settling' | 'settled';
}

/** 送られた調教とエサを確かめる。 */
function readPrep(raw: unknown): LastPrep {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const o = raw as Record<string, unknown>;
  if (!TRAININGS.includes(o.training as Training) || !PLAIN_FOODS.includes(o.food as Food)) throw new GameError('調教とエサが読めません');
  return { training: o.training as Training, food: o.food as Food };
}

/** 今週のシーズンを再現する（ファイナルレースに出られるかを見るのと、出走するカモを作るのに使う）。 */
async function seasonOf(ctx: GameCtx, salt: string, playerId: string, week: string) {
  const season = await ctx.db.get<{ name: string; turns: string }>('SELECT name, turns FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  if (!season) return null;
  const key = await kamoKey(salt, playerId);
  const turns = JSON.parse(season.turns) as TurnChoice[];
  const matches = (await matchesOf(ctx, playerId, week)).map;
  const lineage = await lineageOf(ctx, playerId, week);
  const c = replayTurns(
    key,
    { date: week, eggNo: 0, name: season.name, turns, lineage },
    ctx.words.ng,
    matches,
    [],
    (await cupsOf(ctx, playerId, week)).map,
  ).career;
  return { key, name: season.name, turns, matches, lineage, career: c };
}

/** 今日申し込んでいるか（まだ走らせていない夜だけ。走らせたあとは、その日の枠が使われている）。今週の画面の「今日の1戦」を止めるのに使う。 */
export async function lastEntered(ctx: GameCtx, playerId: string, date: string): Promise<boolean> {
  const e = await ctx.db.get<{ n: number }>('SELECT 1 AS n FROM kamo_last_entry WHERE date = ? AND player_id = ?', date, playerId);
  if (!e) return false;
  const night = await ctx.db.get<{ state: string; heats: string }>('SELECT state, heats FROM kamo_last_night WHERE date = ?', date);
  if (!night) return true;
  // 出走表に入れなかった（締切の直前に申し込んだ）人は、今日の1戦をいつもどおり走れる（D135）
  return night.state !== 'settled' && (JSON.parse(night.heats) as string[][]).some((h) => h.includes(playerId));
}

/**
 * 今夜のファイナルレースに出られるか（出られないなら、その理由）。
 * 未勝利の今日のカモで、まだ7戦を走りきっていないこと（D147。申し込むと、結果が出るまでほかの1戦は走れない）。
 */
async function canEnter(ctx: GameCtx, salt: string, playerId: string, date: string): Promise<string | null> {
  if (ctx.now() >= cupPrepCloseAt(date)) return '今夜のファイナルレースの申し込みは締め切りました';
  const s = await seasonOf(ctx, salt, playerId, date);
  if (!s) return '今日の卵で1戦走ってから出られます';
  if (s.career.stage !== 'maiden' || s.turns.length >= SEASON_RACES) return 'ファイナルレースは未勝利のカモだけが出られます';
  return null;
}

/** ファイナルレースに申し込む（出し直すと、調教とエサが置きかわる）。 */
export async function enterLast(ctx: GameCtx, salt: string, playerId: string, raw: unknown): Promise<void> {
  const date = jstDate(ctx.now());
  const p = readPrep(raw);
  const already = await ctx.db.get<{ n: number }>('SELECT 1 AS n FROM kamo_last_entry WHERE date = ? AND player_id = ?', date, playerId);
  if (!already) {
    const why = await canEnter(ctx, salt, playerId, date);
    if (why) throw new GameError(why);
  } else if (ctx.now() >= cupPrepCloseAt(date)) throw new GameError('今夜のファイナルレースの申し込みは締め切りました');
  await ctx.db.run(
    `INSERT INTO kamo_last_entry (date, player_id, training, food, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (date, player_id) DO UPDATE SET training = excluded.training, food = excluded.food, created_at = excluded.created_at`,
    date,
    playerId,
    p.training,
    p.food,
    new Date(ctx.now()).toISOString(),
  );
  // 書いたあとで確かめなおす（出走表が先に決まった、なら取り消す。D135）
  if (already) return;
  const night = await ctx.db.get<{ n: number }>('SELECT 1 AS n FROM kamo_last_night WHERE date = ?', date);
  if (night) {
    await ctx.db.run('DELETE FROM kamo_last_entry WHERE date = ? AND player_id = ?', date, playerId);
    throw new GameError('今夜のファイナルレースの申し込みは締め切りました');
  }
}

/** 申し込みをやめる（20時30分まで。やめると、今日の1戦をいつもどおり走れる）。 */
export async function cancelLast(ctx: GameCtx, playerId: string): Promise<void> {
  const date = jstDate(ctx.now());
  if (ctx.now() >= cupPrepCloseAt(date)) throw new GameError('締切を過ぎたので、やめられません');
  // 出走表が先に決まっていたら、やめられない（空いた枠に予想が入るのを防ぐ。D135）
  const del = await ctx.db.run(
    'DELETE FROM kamo_last_entry WHERE date = ? AND player_id = ? AND NOT EXISTS (SELECT 1 FROM kamo_last_night WHERE date = ?)',
    date,
    playerId,
    date,
  );
  if (del.changes === 0 && (await ctx.db.get('SELECT 1 FROM kamo_last_night WHERE date = ?', date))) throw new GameError('締切を過ぎたので、やめられません');
}

/** 人が足りない組を埋めるカモ（前の日までのほかの人の未勝利のカモ。足りなければ CPU）。 */
async function fillLast(ctx: GameCtx, date: string, humans: readonly string[], need: number): Promise<Entrant[]> {
  const out: Entrant[] = [];
  if (need <= 0) return out;
  const rows = await ctx.db.all<{ owner_player_id: string; rival: string }>(
    "SELECT owner_player_id, rival FROM kamo_ghost WHERE stage = 'maiden' AND created_at < ? ORDER BY id DESC LIMIT 200",
    new Date(Date.parse(`${date}T00:00:00+09:00`)).toISOString(),
  );
  const owners = new Set(humans);
  for (const r of rows) {
    if (out.length >= need || owners.has(r.owner_player_id)) continue;
    owners.add(r.owner_player_id);
    const g = JSON.parse(r.rival) as Rival;
    out.push({
      name: g.name,
      lane: 0,
      ability: g.ability,
      cond: g.cond,
      look: g.look,
      tactic: 'jizai',
      owner: g.owner,
      ...(g.waza?.length ? { waza: g.waza } : {}),
      ...(g.kuse?.length ? { kuse: g.kuse } : {}),
    });
  }
  const r = rng(hashSeed(`lastfill:${date}`));
  const used = new Set(out.map((e) => e.name));
  while (out.length < need) {
    let nm = DUCK_NAMES[Math.floor(r() * DUCK_NAMES.length)]!;
    while (used.has(nm)) nm = DUCK_NAMES[Math.floor(r() * DUCK_NAMES.length)]!;
    used.add(nm);
    // 未勝利戦なので、作戦はみな自在（nextField と同じ）
    out.push({
      name: nm,
      lane: 0,
      ability: makeAbility(r, LAST_FILL_LEVEL),
      cond: (r() - FILL_COND_CENTER) * FILL_COND_RANGE,
      look: Math.floor(r() * LOOK_TOTAL),
      tactic: 'jizai',
    });
  }
  return out;
}

/** その夜の出走表（20時30分を過ぎていて、まだなければ決める）。締切の前は null。 */
async function lastNightOf(ctx: GameCtx, date: string): Promise<LastNight | null> {
  const row = await ctx.db.get<{ heats: string; fill: string; state: string }>('SELECT heats, fill, state FROM kamo_last_night WHERE date = ?', date);
  if (row) return { date, heats: JSON.parse(row.heats) as string[][], fill: JSON.parse(row.fill) as Entrant[], state: row.state as LastNight['state'] };
  if (ctx.now() < cupPrepCloseAt(date)) return null;
  const entries = await ctx.db.all<{ player_id: string }>('SELECT player_id FROM kamo_last_entry WHERE date = ?', date);
  // 申し込みが0羽の夜も、ほかの人の未勝利のカモと CPU で1組（予想できるように。D131）
  const plan = entries.length
    ? planLast(
        date,
        entries.map((e) => e.player_id),
      )
    : [[]];
  const need = plan.reduce((a, h) => a + (LAST_SIZE - h.length), 0);
  const fill = await fillLast(
    ctx,
    date,
    entries.map((e) => e.player_id),
    need,
  );
  let at = 0;
  // 枠順は、組ごとに日付の種で混ぜる。ここで決めて、1日変えない
  const heats = plan.map((h, k) => {
    const seats = [...h];
    while (seats.length < LAST_SIZE && at < fill.length) seats.push(`#${at++}`);
    const r = rng(hashSeed(`lastlanes:${date}:${k}`));
    for (let i = seats.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    }
    return seats;
  });
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_last_night (date, heats, fill, state, created_at) VALUES (?, ?, ?, ?, ?)',
    date,
    JSON.stringify(heats),
    JSON.stringify(fill),
    'open',
    new Date(ctx.now()).toISOString(),
  );
  return lastNightOf(ctx, date);
}

/** 出走するカモを、今のシーズンから作る（未勝利のままのときだけ。申し込んだ調教とエサを足した1羽）。 */
async function entrantOf(ctx: GameCtx, salt: string, date: string, playerId: string) {
  const s = await seasonOf(ctx, salt, playerId, date);
  if (s?.career.stage !== 'maiden') return null;
  const saved = await ctx.db.get<{ training: string; food: string }>(
    'SELECT training, food FROM kamo_last_entry WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  if (!saved) return null;
  const p = readPrep(saved);
  const choice: TurnChoice = { option: 0, training: p.training, food: p.food };
  const me = prepareTurn(s.career, s.key, choice).field.find((e) => e.isPlayer)!;
  return { playerId, ...s, choice, entrant: { ...me, isPlayer: false, owner: ownerNickname(playerId) } as Entrant };
}

/** 組のレースの種（秘密の塩から。21時15分までは公開しない）。 */
async function heatSeed(salt: string, date: string, heat: number): Promise<number> {
  return parseInt((await sha256Hex(`last:${salt}:${date}:${heat}`)).slice(0, SEED_HEX_LEN), HEX_RADIX);
}

/** 1つの組を走らせて残し、出たカモのシーズンに1戦として足す（2回呼ばれても二重にしない）。 */
async function runHeat(ctx: GameCtx, salt: string, night: LastNight, heat: number): Promise<void> {
  const { date } = night;
  const seatsOf = night.heats[heat]!;
  const week = date;
  const day = 0;
  // 1人の記録が再現できなくても（名前の NG 語が増えたなど）、その人だけ外して組は走らせる（全員の画面を止めない。D135）
  const humans = (
    await Promise.all(
      seatsOf
        .filter((s) => !s.startsWith('#'))
        .map((p) =>
          entrantOf(ctx, salt, date, p).catch((e: unknown) => {
            log.warn('ファイナルレース: 出走するカモを作れませんでした', { date, error: (e as Error).message });
            return null;
          }),
        ),
    )
  ).filter((x): x is NonNullable<typeof x> => !!x);
  const nowIso = new Date(ctx.now()).toISOString();
  const no = LAST_HEAT_BASE + heat;
  let row = await ctx.db.get<{ id: number }>('SELECT id FROM kamo_cup_heat WHERE date = ? AND heat = ?', date, no);
  if (!row) {
    // 人のカモが出られなくなっても、組は走らせる（予想があるので。枠番は出走表のまま）
    const seats: { pid: string | null; e: Entrant }[] = [];
    for (const [i, s] of seatsOf.entries()) {
      if (s.startsWith('#')) {
        const f = night.fill[Number(s.slice(1))];
        if (f) seats.push({ pid: null, e: { ...f, lane: i + 1 } });
        continue;
      }
      const h = humans.find((x) => x.playerId === s);
      if (h) seats.push({ pid: h.playerId, e: { ...h.entrant, lane: i + 1 } });
    }
    const field = seats.map((s) => s.e);
    const { course, weather } = lastOption(date);
    const seed = await heatSeed(salt, date, heat);
    const res = simulateRace(field, seed, course, weather);
    await ctx.db.run(
      'INSERT OR IGNORE INTO kamo_cup_heat (date, heat, kind, seed, course, weather, field, players, places, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      date,
      no,
      'last',
      seed,
      course.id,
      weather,
      JSON.stringify(field),
      JSON.stringify(seats.map((s) => s.pid)),
      JSON.stringify(res.order),
      nowIso,
    );
    row = await ctx.db.get<{ id: number }>('SELECT id FROM kamo_cup_heat WHERE date = ? AND heat = ?', date, no);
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
        { date: week, eggNo: 0, name: h.name, turns, lineage: h.lineage },
        ctx.words.ng,
        h.matches,
        [],
        (await cupsOf(ctx, h.playerId, week)).map,
      );
    } catch (e) {
      log.warn('ファイナルレース: シーズンに足せませんでした', { date, error: (e as Error).message });
      continue;
    }
    const c = after.career;
    const ghost = after.ghosts[after.ghosts.length - 1];
    await ctx.db.batch([
      {
        sql: 'UPDATE kamo_season SET turns = ?, stage = ?, races = ?, prize = ?, score = ?, updated_at = ? WHERE player_id = ? AND week = ?',
        params: [JSON.stringify(turns), c.stage, c.races.length, c.prize, careerScore(c), nowIso, h.playerId, week],
      },
      {
        sql: 'INSERT OR IGNORE INTO kamo_slot (player_id, week, slot, how, created_at) VALUES (?, ?, ?, ?, ?)',
        params: [h.playerId, week, day, 'last', nowIso],
      },
      ...(ghost
        ? [
            {
              sql: 'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
              params: [week, 'maiden', h.playerId, JSON.stringify({ ...ghost.rival, owner: ownerNickname(h.playerId) }), nowIso],
            },
          ]
        : []),
      // 自分で申し込んだ夜なので、遊んだ日に数える
      { sql: 'INSERT OR IGNORE INTO kamo_day (player_id, date) VALUES (?, ?)', params: [h.playerId, date] },
      ...after.looks.map((l) => ({ sql: 'INSERT OR IGNORE INTO kamo_seen (player_id, look) VALUES (?, ?)', params: [h.playerId, l] })),
    ]);
  }
}

/** その夜のファイナルレースを、21時15分を過ぎていれば走らせる（すでに走らせていれば何もしない）。 */
export async function settleLast(ctx: GameCtx, salt: string, date: string): Promise<void> {
  if (ctx.now() < lastStartAt(date)) return;
  const night = await lastNightOf(ctx, date);
  if (!night || night.state === 'settled') return;
  const nowIso = new Date(ctx.now()).toISOString();
  const claim = await ctx.db.run(
    "UPDATE kamo_last_night SET state = 'settling', settled_at = ? WHERE date = ? AND (state = 'open' OR (state = 'settling' AND settled_at < ?))",
    nowIso,
    date,
    new Date(ctx.now() - STALE_MS).toISOString(),
  );
  if (claim.changes === 0) return;
  try {
    for (const h of night.heats.keys()) await runHeat(ctx, salt, night, h);
    await ctx.db.run("UPDATE kamo_last_night SET state = 'settled', settled_at = ? WHERE date = ?", new Date(ctx.now()).toISOString(), date);
    if (night.heats.length) log.info(`ファイナルレースを走らせました: ${date} ${night.heats.length}組`);
  } catch (e) {
    log.error(`ファイナルレースを走らせられませんでした: ${date}`, e);
    throw e;
  }
}

/** 見回り（cupTick から）: 前の日と今日のファイナルレースを、時刻を過ぎていれば走らせる。今日の出走表も、締切を過ぎていれば決める。 */
export async function lastTick(ctx: GameCtx, salt: string): Promise<void> {
  const today = jstDate(ctx.now());
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
  await settleLast(ctx, salt, yesterday);
  await lastNightOf(ctx, today);
  await settleLast(ctx, salt, today);
}

/** 今夜の自分のファイナルレース（画面の欄）。 */
export interface LastMine {
  date: string;
  /** 申し込める（出られない理由があれば why）。 */
  canEnter: boolean;
  why: string | null;
  entered: boolean;
  prep: LastPrep | null;
  /** 今のところの申し込みの数（締切のあとは出走する人のカモの数）。 */
  entrants: number;
  closeAt: string;
  startAt: string;
  closed: boolean;
  settled: boolean;
  /** 組の数と自分の組（締切のあと）。 */
  heats: number;
  heat: number | null;
  heatName: string | null;
  /** 自分の組の出走表（締切のあと、走らせる前）。 */
  field: CupEntry[];
  course: string;
  weather: Weather;
}

/** 出走表に出す形にする（名前・見た目・持ち主・今週の着順）。 */
async function entriesOf(ctx: GameCtx, salt: string, night: LastNight, heat: number, playerId: string): Promise<CupEntry[]> {
  const out: CupEntry[] = [];
  for (const [i, s] of night.heats[heat]!.entries()) {
    if (s.startsWith('#')) {
      const f = night.fill[Number(s.slice(1))];
      if (f) out.push({ lane: i + 1, name: f.name, look: f.look, owner: f.owner ?? '', me: false, places: [], note: fillNote(f.owner, true, f.name) });
      continue;
    }
    const e = await entrantOf(ctx, salt, night.date, s).catch(() => null);
    if (!e) continue;
    out.push({
      lane: i + 1,
      name: e.career.name,
      look: e.career.look,
      owner: ownerNickname(s),
      me: s === playerId,
      places: e.career.races.map((r) => r.place),
      note: formNote(e.career.races),
    });
  }
  return out;
}

/** 今夜の自分のファイナルレース。 */
export async function lastMine(ctx: GameCtx, salt: string, playerId: string): Promise<LastMine> {
  const date = jstDate(ctx.now());
  const night = await lastNightOf(ctx, date);
  const saved = await ctx.db.get<{ training: string; food: string }>(
    'SELECT training, food FROM kamo_last_entry WHERE date = ? AND player_id = ?',
    date,
    playerId,
  );
  const count = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_last_entry WHERE date = ?', date);
  const why = saved ? null : await canEnter(ctx, salt, playerId, date);
  const heat = night ? night.heats.findIndex((h) => h.includes(playerId)) : -1;
  const settled = night?.state === 'settled';
  const { course, weather } = lastOption(date);
  return {
    date,
    canEnter: !saved && !why,
    why,
    entered: !!saved,
    prep: saved ? readPrep(saved) : null,
    entrants: night ? night.heats.reduce((a, h) => a + h.filter((s) => !s.startsWith('#')).length, 0) : Number(count?.n ?? 0),
    closeAt: new Date(cupPrepCloseAt(date)).toISOString(),
    startAt: new Date(lastStartAt(date)).toISOString(),
    closed: ctx.now() >= cupPrepCloseAt(date),
    settled,
    heats: night?.heats.length ?? 0,
    heat: heat >= 0 ? heat : null,
    heatName: heat >= 0 && night ? lastHeatName(heat, night.heats.length) : null,
    field: night && heat >= 0 && !settled ? await entriesOf(ctx, salt, night, heat, playerId) : [],
    course: course.id,
    weather,
  };
}

// ---------------------------------------------------------------- ファイナルレースの予想（D131）

/** 今夜のファイナルレースの予想の画面（1組。出走表が決まる前は人数だけ）。 */
export interface LastRaceView {
  date: string;
  /** 出走表が決まった（20時30分を過ぎた）。予想はここから。 */
  open: boolean;
  openAt: string;
  /** 予想の締切（発走の21時15分）。 */
  closeAt: string;
  closed: boolean;
  /** 申し込んだ人のカモの数（出走表が決まる前は、今のところの数）。 */
  entrants: number;
  heats: number;
  /** 1組の名前（「ファイナルレース」か「ファイナルレース 1組」）。 */
  heatName: string;
  /** 1組の出走表（走らせる前）。 */
  entries: CupEntry[];
  /** 枠ごとの予想した人数と倍率（枠番の順）。 */
  counts: number[];
  odds: number[];
  mine: number | null;
  /** 走らせたあとの1組（再現に使う）と、1着の枠。 */
  race: HeatView | null;
  winnerLane: number | null;
  /** 1〜3着の枠（D162）。 */
  top3: number[] | null;
  course: string;
  weather: Weather;
}

/** 今夜（date）のファイナルレースの予想の様子。 */
export async function getLastRace(ctx: GameCtx, salt: string, playerId: string | null, date: string): Promise<LastRaceView> {
  const night = await lastNightOf(ctx, date);
  const seats = night?.heats[0] ?? [];
  const settled = night?.state === 'settled';
  const race = settled ? await heatView(ctx, date, LAST_HEAT_BASE, playerId) : null;
  const rows = await ctx.db.all<{ lane: number; n: number }>(
    'WITH c AS (SELECT lane, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY created_at, player_id) AS rn FROM kamo_last_bet WHERE date = ?) SELECT lane, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY lane',
    date,
    PER_NETWORK,
  );
  const counts = Array.from({ length: seats.length }, (_, i) => Number(rows.find((r) => Number(r.lane) === i + 1)?.n ?? 0));
  const mineRow = playerId ? await ctx.db.get<{ lane: number }>('SELECT lane FROM kamo_last_bet WHERE player_id = ? AND date = ?', playerId, date) : undefined;
  const count = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_last_entry WHERE date = ?', date);
  const { course, weather } = lastOption(date);
  const heats = night?.heats.length ?? 0;
  return {
    date,
    open: !!night,
    openAt: new Date(cupPrepCloseAt(date)).toISOString(),
    closeAt: new Date(lastStartAt(date)).toISOString(),
    closed: ctx.now() >= lastStartAt(date),
    entrants: night ? night.heats.reduce((a, h) => a + h.filter((s) => !s.startsWith('#')).length, 0) : Number(count?.n ?? 0),
    heats,
    heatName: lastHeatName(0, heats),
    entries: night && !settled ? await entriesOf(ctx, salt, night, 0, playerId ?? '') : [],
    counts,
    odds: parimutuelOdds(counts.map((n) => n * 100)),
    mine: mineRow ? Number(mineRow.lane) : null,
    race,
    winnerLane: race ? race.field[race.order[0]!]!.lane : null,
    top3: race ? race.order.slice(0, PODIUM_PLACES).map((i) => race.field[i]!.lane) : null,
    course: course.id,
    weather,
  };
}

/** 今夜のファイナルレースに予想する（出走表が決まってから発走まで、1人1つ。出し直すと置きかわる）。 */
export async function placeLastBet(ctx: GameCtx, who: Who, raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { date, lane } = raw as { date?: unknown; lane?: unknown };
  if (typeof date !== 'string' || date !== jstDate(ctx.now())) throw new GameError('今夜のファイナルレースにだけ予想できます');
  if (ctx.now() >= lastStartAt(date)) throw new GameError('今夜のファイナルレースの予想は締め切りました');
  const night = await lastNightOf(ctx, date);
  if (!night) throw new GameError('ファイナルレースの予想は、出走表が決まる20時30分からです');
  const max = night.heats[0]?.length ?? 0;
  if (!Number.isInteger(lane) || (lane as number) < 1 || (lane as number) > max) throw new GameError('枠の番号が読めません');
  await ctx.db.run(
    `INSERT INTO kamo_last_bet (player_id, date, lane, network_key, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (player_id, date) DO UPDATE SET lane = excluded.lane, created_at = excluded.created_at`,
    who.playerId,
    date,
    lane as number,
    who.networkKey,
    new Date(ctx.now()).toISOString(),
  );
}
