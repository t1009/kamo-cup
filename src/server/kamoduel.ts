/**
 * KAMO CUP の人と人の対戦（D107）。シーズンの戦績と順位には入らない（エキシビション）。
 * 出走表は人のカモだけ（CPU は入れない）。
 * - 挑戦状: 今週のカモと手順を決めて、リンクを送る。1対1のマッチレース。受けた人は、自分の今週のカモで1回だけ挑む（相手の都合のよいときに走れる）。
 * - いっせいレース: そのとき開いている人どうしで部屋に入り、同じ時間のうちに手順を選んで、全員いっせいに走る。
 *   部屋のようすは、画面が1〜2秒ごとに読みにくる（常時つなぐ仕組みを使わず、ローカルと本番で同じ作り。サーバー代も小さい）。
 * 結果はサーバーが決める。画面は、返した出走表と種で同じレースの絵を作る。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError } from './ctx.ts';
import { weekStart } from '../core/duckevent.ts';
import { newCareer, ownerNickname, simulateRace, STAGE_LABEL, type Career, type Entrant, type Stage, type Weather } from '../core/duckrace.ts';
import { DEFAULT_PREP, validVersusPrep, versusCourse, versusEntrant, versusField, type VersusPrep } from '../core/duckversus.ts';
import { checkDuckName } from '../core/duckname.ts';
import { missingChars } from '../pixel/text.ts';
import { jstDate } from './kamo.ts';
import { seasonDuck } from './kamoseason.ts';
import { credit } from './kamowallet.ts';

/** 人を待つ時間（最初の人が入ってから）。 */
export const LIVE_LOBBY_MS = 30_000;
/** 手順を選ぶ時間（人がそろってから）。 */
export const LIVE_PREP_MS = 40_000;
/** 1つの部屋の人数の上限。 */
export const LIVE_MAX = 6;
/** いっせいレースの pt（1着。4羽以上なら2着にも。2つ以上の回線の人がいたときだけ。1日に pt が入るのは LIVE_PT_PER_DAY 回まで）。 */
export const LIVE_PT = [30, 10] as const;
export const LIVE_PT_PER_DAY = 5;
/** 挑戦状を作れる数（1日）と、挑める日数・1人が挑める回数（負けたら手順を変えて、もう一度。勝ったら終わり）。 */
export const DUEL_PER_DAY = 10;
export const DUEL_DAYS = 7;
export const DUEL_TRIES = 3;

const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 段の言葉（引退していれば「引退」）。 */
const stageLabel = (s: string) => STAGE_LABEL[s as Stage] ?? s;

/** でたらめな種（部屋・挑戦状ごと）。 */
function randomSeed(): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0]! >>> 1;
}

/**
 * 対戦に使う、自分の今週のカモ。シーズンを走っていればその続き、まだなら今週の卵に名前をつけたばかりのカモ。
 * @param name シーズンをまだ走っていないときの名前
 */
async function myDuck(ctx: GameCtx, who: Who, key: string, name: unknown): Promise<Career> {
  const c = await seasonDuck(ctx, who.playerId, key);
  if (c) return c;
  const nm = checkDuckName(String(name ?? ''), ctx.words.ng, missingChars);
  if (!nm.ok) throw new GameError(nm.reason);
  return { ...newCareer(weekStart(jstDate(ctx.now())), key, 0), name: nm.name };
}

/** 人どうしの勝ち負けを残す（宿敵にも使う）。 */
async function recordVersus(ctx: GameCtx, a: string, b: string, aWon: boolean): Promise<void> {
  if (a === b) return;
  const at = new Date(ctx.now()).toISOString();
  const sql = 'INSERT INTO kamo_versus (player_id, other_id, wins, losses, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (player_id, other_id) DO UPDATE SET wins = wins + excluded.wins, losses = losses + excluded.losses, last_at = excluded.last_at';
  await ctx.db.batch([
    { sql, params: [a, b, aWon ? 1 : 0, aWon ? 0 : 1, at] },
    { sql, params: [b, a, aWon ? 0 : 1, aWon ? 1 : 0, at] },
  ]);
}

/** 画面に返す出走表（自分のカモに印。持ち主の番号は返さない）。 */
function fieldFor(field: readonly Entrant[], me: number): Entrant[] {
  return field.map((e, i) => (i === me ? { ...e, isPlayer: true } : e));
}

// ---------------------------------------------------------------- 挑戦状

/** 挑戦状のようす。 */
export interface DuelView {
  code: string;
  /** 挑戦した人の呼び名と、そのカモ。 */
  owner: string;
  duck: { name: string; look: number; stage: string };
  course: string;
  weather: Weather;
  /** 手順を決めた（挑める）。 */
  ready: boolean;
  mine: boolean;
  expired: boolean;
  /** 挑んだ人たち（新しい順、20人まで）。won は挑戦した人から見た勝ち。 */
  tries: Array<{ nick: string; duck: string; won: boolean }>;
  wins: number;
  losses: number;
  /** 自分が挑んだ結果。 */
  myTry: { place: number; ownerPlace: number; tries: number; left: number } | null;
}

interface DuelRow { code: string; player_id: string; week: string; name: string; look: number; stage: string; seed: number; entrant: string | null; created_at: string }

async function duelRow(ctx: GameCtx, code: unknown): Promise<DuelRow> {
  const c = String(code ?? '').toUpperCase();
  const row = /^[0-9A-Z]{6}$/.test(c) ? await ctx.db.get<DuelRow>('SELECT * FROM kamo_duel WHERE code = ?', c) : undefined;
  if (!row) throw new GameError('挑戦状が見つかりません', 404);
  return row;
}

const duelExpired = (ctx: GameCtx, row: DuelRow) => ctx.now() - Date.parse(row.created_at) > DUEL_DAYS * 86400e3;

/** 挑戦状のようす（だれでも読める）。 */
export async function getDuel(ctx: GameCtx, playerId: string | null, code: unknown): Promise<DuelView> {
  const row = await duelRow(ctx, code);
  if (!row.entrant && row.player_id !== playerId) throw new GameError('挑戦状が見つかりません', 404);
  const tries = await ctx.db.all<{ player_id: string; name: string; place: number; owner_place: number; tries: number }>(
    'SELECT player_id, name, place, owner_place, tries FROM kamo_duel_try WHERE code = ? ORDER BY created_at DESC', row.code);
  const { course, weather } = versusCourse(Number(row.seed));
  const mine = tries.find((t) => t.player_id === playerId);
  const won = (t: { place: number; owner_place: number }) => Number(t.owner_place) < Number(t.place);
  return {
    code: row.code,
    owner: ownerNickname(row.player_id),
    duck: { name: row.name, look: Number(row.look), stage: stageLabel(row.stage) },
    course: course.id,
    weather,
    ready: !!row.entrant,
    mine: row.player_id === playerId,
    expired: duelExpired(ctx, row),
    tries: tries.slice(0, 20).map((t) => ({ nick: ownerNickname(t.player_id), duck: t.name, won: won(t) })),
    wins: tries.filter(won).length,
    losses: tries.filter((t) => !won(t)).length,
    myTry: mine ? { place: Number(mine.place), ownerPlace: Number(mine.owner_place), tries: Number(mine.tries), left: won(mine) ? DUEL_TRIES - Number(mine.tries) : 0 } : null,
  };
}

/**
 * 挑戦状を作る（手順はまだ。コースと天気を見てから、setDuel で決める）。
 * @param key 自分の鍵（サーバーが決めたもの）
 */
export async function createDuel(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<DuelView> {
  const name = raw && typeof raw === 'object' ? (raw as { name?: unknown }).name : undefined;
  const today = jstDate(ctx.now());
  const since = new Date(Date.parse(`${today}T00:00:00+09:00`)).toISOString();
  const made = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_duel WHERE player_id = ? AND created_at >= ?', who.playerId, since);
  if (Number(made?.n ?? 0) >= DUEL_PER_DAY) throw new GameError(`挑戦状は1日${DUEL_PER_DAY}通までです`);
  const c = await myDuck(ctx, who, key, name);
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  const code = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
  await ctx.db.run('INSERT INTO kamo_duel (code, player_id, week, name, look, stage, seed, entrant, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)',
    code, who.playerId, c.date, c.name, c.look, c.stage, randomSeed(), new Date(ctx.now()).toISOString());
  return getDuel(ctx, who.playerId, code);
}

/** 挑戦状の手順を決める（決めたら、ほかの人が挑めるようになる。あとから変えられない）。 */
export async function setDuel(ctx: GameCtx, who: Who, key: string, code: unknown, raw: unknown): Promise<DuelView> {
  const row = await duelRow(ctx, code);
  if (row.player_id !== who.playerId) throw new GameError('自分の挑戦状ではありません', 403);
  if (row.entrant) throw new GameError('この挑戦状の手順は、もう決まっています');
  const o = raw && typeof raw === 'object' ? (raw as { prep?: unknown; name?: unknown }) : {};
  if (!validVersusPrep(o.prep)) throw new GameError('手順が読めません');
  const c = await myDuck(ctx, who, key, o.name ?? row.name);
  const e = versusEntrant(c, key, o.prep, ownerNickname(who.playerId));
  await ctx.db.run('UPDATE kamo_duel SET entrant = ? WHERE code = ? AND entrant IS NULL', JSON.stringify(e), row.code);
  return getDuel(ctx, who.playerId, row.code);
}

/** 対戦の結果（画面がレースの絵を作るための出走表と種、サーバーが決めた着順）。 */
export interface VersusResult {
  field: Entrant[];
  seed: number;
  course: string;
  weather: Weather;
  order: number[];
  /** 出走表の中の自分の番号と着順。 */
  me: number;
  place: number;
}

/** 挑戦状に挑む（負けたら、手順を変えて DUEL_TRIES 回まで。勝ったら終わり）。 */
export async function runDuel(ctx: GameCtx, who: Who, key: string, code: unknown, raw: unknown): Promise<VersusResult & { ownerAt: number; ownerPlace: number; left: number }> {
  const row = await duelRow(ctx, code);
  if (!row.entrant) throw new GameError('挑戦状が見つかりません', 404);
  if (row.player_id === who.playerId) throw new GameError('自分の挑戦状には挑めません');
  if (duelExpired(ctx, row)) throw new GameError('この挑戦状は期限が切れました');
  const before = await ctx.db.get<{ place: number; owner_place: number; tries: number }>('SELECT place, owner_place, tries FROM kamo_duel_try WHERE code = ? AND player_id = ?', row.code, who.playerId);
  if (before && Number(before.place) < Number(before.owner_place)) throw new GameError('この挑戦状には、もう勝ちました');
  if (before && Number(before.tries) >= DUEL_TRIES) throw new GameError(`この挑戦状には、もう${DUEL_TRIES}回挑みました`);
  const o = raw && typeof raw === 'object' ? (raw as { prep?: unknown; name?: unknown }) : {};
  if (!validVersusPrep(o.prep)) throw new GameError('手順が読めません');
  const c = await myDuck(ctx, who, key, o.name);
  const mine = versusEntrant(c, key, o.prep, ownerNickname(who.playerId));
  const theirs = JSON.parse(row.entrant) as Entrant;
  const seed = Number(row.seed);
  const { field, at } = versusField([theirs, mine], seed);
  const { course, weather } = versusCourse(seed);
  const result = simulateRace(field, seed, course, weather);
  const place = result.order.indexOf(at[1]!) + 1;
  const ownerPlace = result.order.indexOf(at[0]!) + 1;
  const at2 = new Date(ctx.now()).toISOString();
  const r = before
    ? await ctx.db.run('UPDATE kamo_duel_try SET name = ?, place = ?, owner_place = ?, tries = tries + 1, created_at = ? WHERE code = ? AND player_id = ? AND tries = ?', c.name, place, ownerPlace, at2, row.code, who.playerId, Number(before.tries))
    : await ctx.db.run('INSERT OR IGNORE INTO kamo_duel_try (code, player_id, name, place, owner_place, tries, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)', row.code, who.playerId, c.name, place, ownerPlace, at2);
  if (r.changes > 0) await recordVersus(ctx, who.playerId, row.player_id, place < ownerPlace);
  const tries = (before ? Number(before.tries) : 0) + 1;
  return { field: fieldFor(field, at[1]!), seed, course: course.id, weather, order: result.order, me: at[1]!, place, ownerAt: at[0]!, ownerPlace, left: place < ownerPlace ? 0 : DUEL_TRIES - tries };
}

/** 自分が出した挑戦状（新しい順に5通）と、挑んだ人の結果。 */
export async function myDuels(ctx: GameCtx, playerId: string): Promise<DuelView[]> {
  const rows = await ctx.db.all<{ code: string }>('SELECT code FROM kamo_duel WHERE player_id = ? AND entrant IS NOT NULL ORDER BY created_at DESC LIMIT 5', playerId);
  return Promise.all(rows.map((r) => getDuel(ctx, playerId, r.code)));
}

// ---------------------------------------------------------------- いっせいレース

/** いっせいレースの部屋のようす（画面が1〜2秒ごとに読む）。 */
export interface LiveView {
  id: number;
  status: 'lobby' | 'prep' | 'done' | 'solo';
  /** サーバーの今の時刻と、人を待つ締切・手順の締切（ミリ秒。画面の時計のずれを直すため）。 */
  now: number;
  lockAt: number;
  prepUntil: number | null;
  course: string;
  weather: Weather;
  members: Array<{ nick: string; duck: string; look: number; stage: string; ready: boolean; me: boolean }>;
  /** 走ったあと: 出走表・種・着順・自分の番号と着順・入った pt。 */
  race: (VersusResult & { pt: number }) | null;
}

interface LiveRow { id: number; status: LiveView['status']; seed: number; lock_at: number; prep_until: number | null; field: string | null; result: string | null; created_at: number }
interface MemberRow { player_id: string; network_key: string; stage: string; entrant: string; ready: number; joined_at: number }

const members = (ctx: GameCtx, id: number) => ctx.db.all<MemberRow>('SELECT player_id, network_key, stage, entrant, ready, joined_at FROM kamo_live_member WHERE live_id = ? ORDER BY joined_at, player_id', id);

/** 部屋の時間を進める（人がそろった・締切が来た・全員が手順を決めた）。読むたびに呼ぶので、決まった時刻に動かす仕組みは要らない。 */
async function tick(ctx: GameCtx, id: number): Promise<LiveRow> {
  const now = ctx.now();
  let row = (await ctx.db.get<LiveRow>('SELECT * FROM kamo_live WHERE id = ?', id))!;
  const ms = await members(ctx, id);
  if (row.status === 'lobby' && (now >= Number(row.lock_at) || ms.length >= LIVE_MAX)) {
    if (ms.length >= 2) await ctx.db.run("UPDATE kamo_live SET status = 'prep', prep_until = ? WHERE id = ? AND status = 'lobby'", Math.min(now, Number(row.lock_at)) + LIVE_PREP_MS, id);
    else await ctx.db.run("UPDATE kamo_live SET status = 'solo' WHERE id = ? AND status = 'lobby'", id);
    row = (await ctx.db.get<LiveRow>('SELECT * FROM kamo_live WHERE id = ?', id))!;
  }
  if (row.status === 'prep' && (now >= Number(row.prep_until) || ms.every((m) => Number(m.ready) === 1))) {
    // 全員の1羽で出走表を作って走らせる（同じ部屋・同じ手順なら、だれが先に読みにきても同じ結果）
    const seed = Number(row.seed);
    const { field, at } = versusField(ms.map((m) => JSON.parse(m.entrant) as Entrant), seed);
    const { course, weather } = versusCourse(seed);
    const result = simulateRace(field, seed, course, weather);
    const r = await ctx.db.run("UPDATE kamo_live SET status = 'done', field = ?, result = ? WHERE id = ? AND status = 'prep'", JSON.stringify(field), JSON.stringify({ order: result.order, at }), id);
    if (r.changes > 0) await settleLive(ctx, id, ms, result.order, at);
    row = (await ctx.db.get<LiveRow>('SELECT * FROM kamo_live WHERE id = ?', id))!;
  }
  return row;
}

/** 走ったあと: 人どうしの勝ち負けと、pt（2つ以上の回線の人がいたときだけ。1日 LIVE_PT_PER_DAY 回まで）。 */
async function settleLive(ctx: GameCtx, id: number, ms: readonly MemberRow[], order: readonly number[], at: readonly number[]): Promise<void> {
  const placeOf = (k: number) => order.indexOf(at[k]!) + 1;
  for (let a = 0; a < ms.length; a++) for (let b = a + 1; b < ms.length; b++) await recordVersus(ctx, ms[a]!.player_id, ms[b]!.player_id, placeOf(a) < placeOf(b));
  if (new Set(ms.map((m) => m.network_key)).size < 2) return;
  const since = new Date(Date.parse(`${jstDate(ctx.now())}T00:00:00+09:00`)).toISOString();
  for (const [k, m] of ms.entries()) {
    const amount = placeOf(k) === 1 ? LIVE_PT[0] : placeOf(k) === 2 && ms.length >= 4 ? LIVE_PT[1] : 0;
    if (!amount) continue;
    const got = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_pt_log WHERE player_id = ? AND kind = 'live' AND created_at >= ?", m.player_id, since);
    if (Number(got?.n ?? 0) >= LIVE_PT_PER_DAY) continue;
    await credit(ctx, m.player_id, 'live', String(id), amount, `いっせいレース ${placeOf(k)}着`);
  }
}

/** 部屋のようす（自分が入っている部屋だけ）。 */
export async function getLive(ctx: GameCtx, playerId: string, id: unknown): Promise<LiveView> {
  const n = Number(id);
  if (!Number.isInteger(n) || !(await ctx.db.get('SELECT 1 FROM kamo_live_member WHERE live_id = ? AND player_id = ?', n, playerId))) throw new GameError('部屋が見つかりません', 404);
  const row = await tick(ctx, n);
  const ms = await members(ctx, n);
  const { course, weather } = versusCourse(Number(row.seed));
  let race: LiveView['race'] = null;
  if (row.status === 'done' && row.field && row.result) {
    const field = JSON.parse(row.field) as Entrant[];
    const { order, at } = JSON.parse(row.result) as { order: number[]; at: number[] };
    const k = ms.findIndex((m) => m.player_id === playerId);
    const me = at[k]!;
    const pt = await ctx.db.get<{ amount: number }>("SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'live' AND ref = ?", playerId, String(n));
    race = { field: fieldFor(field, me), seed: Number(row.seed), course: course.id, weather, order, me, place: order.indexOf(me) + 1, pt: Number(pt?.amount ?? 0) };
  }
  return {
    id: n,
    status: row.status,
    now: ctx.now(),
    lockAt: Number(row.lock_at),
    prepUntil: row.prep_until === null ? null : Number(row.prep_until),
    course: course.id,
    weather,
    members: ms.map((m) => {
      const e = JSON.parse(m.entrant) as Entrant;
      return { nick: ownerNickname(m.player_id), duck: e.name, look: e.look, stage: stageLabel(m.stage), ready: Number(m.ready) === 1, me: m.player_id === playerId };
    }),
    race,
  };
}

/**
 * いっせいレースに入る。人を待っている部屋があればそこへ、なければ新しい部屋を作る。
 * 入っている途中の部屋（5分以内）があれば、その部屋を返す。
 */
export async function joinLive(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<LiveView> {
  const now = ctx.now();
  const cur = await ctx.db.get<{ id: number }>(
    "SELECT l.id FROM kamo_live l JOIN kamo_live_member m ON m.live_id = l.id WHERE m.player_id = ? AND l.status IN ('lobby', 'prep') AND l.created_at > ? ORDER BY l.id DESC LIMIT 1",
    who.playerId, now - 5 * 60_000);
  if (cur) {
    const v = await getLive(ctx, who.playerId, cur.id);
    if (v.status === 'lobby' || v.status === 'prep') return v;
  }
  const name = raw && typeof raw === 'object' ? (raw as { name?: unknown }).name : undefined;
  const c = await myDuck(ctx, who, key, name);
  const open = await ctx.db.get<{ id: number }>(
    `SELECT l.id FROM kamo_live l WHERE l.status = 'lobby' AND l.lock_at > ?
     AND (SELECT COUNT(*) FROM kamo_live_member m WHERE m.live_id = l.id) < ? ORDER BY l.id LIMIT 1`, now, LIVE_MAX);
  let id: number;
  if (open) id = Number(open.id);
  else {
    const r = await ctx.db.run("INSERT INTO kamo_live (status, seed, lock_at, prep_until, field, result, created_at) VALUES ('lobby', ?, ?, NULL, NULL, NULL, ?)", randomSeed(), now + LIVE_LOBBY_MS, now);
    id = r.lastId;
  }
  const e = versusEntrant(c, key, DEFAULT_PREP, ownerNickname(who.playerId));
  await ctx.db.run('INSERT OR IGNORE INTO kamo_live_member (live_id, player_id, network_key, stage, entrant, ready, joined_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    id, who.playerId, who.networkKey, c.stage, JSON.stringify(e), now);
  return getLive(ctx, who.playerId, id);
}

/** 手順を決める（人を待っているあいだでも、選ぶ時間のうちでも。決めなければ、休ませて・パン・おまかせ）。 */
export async function prepLive(ctx: GameCtx, who: Who, key: string, id: unknown, raw: unknown): Promise<LiveView> {
  const v = await getLive(ctx, who.playerId, id);
  if (v.status !== 'lobby' && v.status !== 'prep') throw new GameError('手順を選ぶ時間は終わりました');
  const o = raw && typeof raw === 'object' ? (raw as { prep?: unknown; name?: unknown }) : {};
  if (!validVersusPrep(o.prep)) throw new GameError('手順が読めません');
  // シーズンをまだ走っていない人は、部屋に入ったときの名前のまま
  const joined = await ctx.db.get<{ entrant: string }>('SELECT entrant FROM kamo_live_member WHERE live_id = ? AND player_id = ?', v.id, who.playerId);
  const c = await myDuck(ctx, who, key, o.name ?? (joined ? (JSON.parse(joined.entrant) as Entrant).name : undefined));
  const e = versusEntrant(c, key, o.prep as VersusPrep, ownerNickname(who.playerId));
  await ctx.db.run('UPDATE kamo_live_member SET entrant = ?, ready = 1 WHERE live_id = ? AND player_id = ?', JSON.stringify(e), v.id, who.playerId);
  return getLive(ctx, who.playerId, v.id);
}

/** 人を待っているあいだに抜ける（ほかの人が待たされないように）。 */
export async function leaveLive(ctx: GameCtx, who: Who, id: unknown): Promise<{ ok: true }> {
  const n = Number(id);
  if (Number.isInteger(n)) await ctx.db.run("DELETE FROM kamo_live_member WHERE live_id = ? AND player_id = ? AND live_id IN (SELECT id FROM kamo_live WHERE status = 'lobby')", n, who.playerId);
  return { ok: true };
}

/** いま人を待っている人数（シーズンの画面に出す）。 */
export async function liveWaiting(ctx: GameCtx): Promise<{ waiting: number }> {
  const r = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM kamo_live_member m JOIN kamo_live l ON l.id = m.live_id WHERE l.status = 'lobby' AND l.lock_at > ?", ctx.now());
  return { waiting: Number(r?.n ?? 0) };
}
