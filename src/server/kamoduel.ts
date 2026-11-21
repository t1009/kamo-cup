/**
 * KAMO CUP の人と人の対戦（D107）。シーズンの戦績と順位には入らない（エキシビション）。
 * 出走表は人のカモだけ（CPU は入れない）。走るのは、今日のカモか、カモ小屋の引退したカモ（D154。強いカモほど後ろからスタートするハンデ戦）。
 * - 挑戦状: 今週のカモと手順を決めて、リンクを送る。1対1のマッチレース。受けた人は、自分の今週のカモで1回だけ挑む（相手の都合のよいときに走れる）。
 * - いっせいレース: そのとき開いている人どうしで部屋に入り、同じ時間のうちに手順を選んで、全員いっせいに走る。
 *   部屋のようすは、画面が1〜2秒ごとに読みにくる（常時つなぐ仕組みを使わず、ローカルと本番で同じ作り。サーバー代も小さい）。
 * 結果はサーバーが決める。画面は、返した出走表と種で同じレースの絵を作る。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import { newCareer, ownerNickname, simulateRace, CLASS_LABEL, TICKS_PER_SEC, type Career, type Entrant, type Weather } from '../core/duckrace.ts';
import { DEFAULT_PREP, HCAP_LABEL, handicapStep, validVersusPrep, versusCourse, versusEntrant, versusField } from '../core/duckversus.ts';
import { checkDuckName } from '../core/duckname.ts';
import { missingChars } from '../pixel/text.ts';
import { jstDate, lineageOf } from './kamo.ts';
import { seasonDuck } from './kamoseason.ts';
import { credit } from './kamowallet.ts';
import { HTTP } from './http.ts';
import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from './time.ts';
import { ONE_DECIMAL, SHORT_CODE_LEN } from './numbers.ts';

/** 人を待つ時間（最初の人が入ってから）。 */
export const LIVE_LOBBY_MS = 30_000;
/** 手順を選ぶ時間（人がそろってから）。 */
export const LIVE_PREP_MS = 40_000;
/** 1つの部屋の人数の上限。 */
export const LIVE_MAX = 6;
/** いっせいレースの1着の pt */
const LIVE_PT_FIRST = 30;
/** いっせいレースの2着の pt（LIVE_PT_SECOND_MIN_FIELD 羽以上のとき） */
const LIVE_PT_SECOND = 10;
/** いっせいレースの pt（1着。4羽以上なら2着にも。2つ以上の回線の人がいたときだけ。1日に pt が入るのは LIVE_PT_PER_DAY 回まで）。 */
export const LIVE_PT = [LIVE_PT_FIRST, LIVE_PT_SECOND] as const;
export const LIVE_PT_PER_DAY = 5;
/** いっせいレースで2着にも pt が入る、いちばん少ない頭数 */
const LIVE_PT_SECOND_MIN_FIELD = 4;
/** 入ったいっせいレースに戻れる、部屋ができてからの時間（分） */
const LIVE_RESUME_MINUTES = 5;
/** 挑戦状を作れる数（1日）と、挑める日数・1人が挑める回数（負けたら手順を変えて、もう一度。勝ったら終わり）。 */
export const DUEL_PER_DAY = 10;
export const DUEL_DAYS = 7;
export const DUEL_TRIES = 3;
/** 挑戦状のようすに出す、挑んだ記録の数の上限 */
const DUEL_TRIES_SHOWN = 20;

const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 段の言葉（引退していれば「引退」）。 */
const stageLabel = (s: string) => (CLASS_LABEL as Readonly<Record<string, string>>)[s] ?? s;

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
  const nm = checkDuckName(textOf(name ?? ''), ctx.words.ng, missingChars);
  if (!nm.ok) throw new GameError(nm.reason);
  const week = jstDate(ctx.now());
  return { ...newCareer(week, key, 0, await lineageOf(ctx, who.playerId, week)), name: nm.name };
}

/** カモ小屋の引退したカモ（D154。引退したときのカモを残した記録だけ）。 */
export interface StableDuck {
  /** 引退の記録の番号（対戦のときに run で送る）。 */
  id: number;
  name: string;
  look: number;
  date: string;
  eggNo: number;
  /** ハンデの段（未勝利 0〜G1 優勝 4）。 */
  hcap: number;
  head: string;
}

/** カモ小屋に出せるカモの数（段の高い順・新しい順）。 */
export const STABLE_LIST_MAX = 60;

/** 自分のカモ小屋（引退したカモ）。 */
export async function myStable(ctx: GameCtx, playerId: string): Promise<StableDuck[]> {
  const rows = await ctx.db.all<{ id: number; name: string; look: number; date: string; egg_no: number; head: string; duck: string }>(
    'SELECT id, name, look, date, egg_no, head, duck FROM kamo_run WHERE player_id = ? AND duck IS NOT NULL ORDER BY id DESC LIMIT 300',
    playerId,
  );
  return rows
    .map((r) => ({
      id: Number(r.id),
      name: r.name,
      look: Number(r.look),
      date: r.date,
      eggNo: Number(r.egg_no),
      hcap: handicapStep(JSON.parse(r.duck) as Career),
      head: r.head,
    }))
    .sort((a, b) => b.hcap - a.hcap || b.id - a.id)
    .slice(0, STABLE_LIST_MAX);
}

/**
 * 対戦に使うカモ: run（引退の記録の番号）があればカモ小屋の引退したカモ（引退したときのまま）、なければ今日のカモ。
 * @returns カモと、カモ小屋のカモなら記録の番号
 */
async function pickDuck(ctx: GameCtx, who: Who, key: string, name: unknown, run: unknown): Promise<{ c: Career; runId: number | null }> {
  if (run === undefined || run === null) return { c: await myDuck(ctx, who, key, name), runId: null };
  const id = Number(run);
  const row =
    Number.isInteger(id) && id > 0
      ? await ctx.db.get<{ duck: string | null }>('SELECT duck FROM kamo_run WHERE id = ? AND player_id = ?', id, who.playerId)
      : undefined;
  if (!row?.duck) throw new GameError('カモ小屋のカモが見つかりません', HTTP.notFound);
  return { c: JSON.parse(row.duck) as Career, runId: id };
}

/** ハンデの段の言葉（出走表の Entrant から。古い記録にはないので、そのときは段の言葉）。 */
const hcapOf = (e: Entrant | null, stage: string): { stage: string; hcap: number | null } =>
  e?.hcap !== undefined ? { stage: HCAP_LABEL[e.hcap] ?? stageLabel(stage), hcap: e.hcap } : { stage: stageLabel(stage), hcap: null };

/** 人どうしの勝ち負けを残す（宿敵にも使う）。 */
async function recordVersus(ctx: GameCtx, a: string, b: string, aWon: boolean): Promise<void> {
  if (a === b) return;
  const at = new Date(ctx.now()).toISOString();
  const sql =
    'INSERT INTO kamo_versus (player_id, other_id, wins, losses, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (player_id, other_id) DO UPDATE SET wins = wins + excluded.wins, losses = losses + excluded.losses, last_at = excluded.last_at';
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
  /** stage はハンデの段の言葉（G1 優勝・G1・重賞・L・未勝利）。stable はカモ小屋の引退したカモ。 */
  duck: { name: string; look: number; stage: string; hcap: number | null; stable: boolean };
  course: string;
  weather: Weather;
  /** 手順を決めた（挑める）。 */
  ready: boolean;
  mine: boolean;
  expired: boolean;
  /** 挑んだ人たち（新しい順、20人まで）。won は挑戦した人から見た勝ち。 */
  tries: { nick: string; duck: string; won: boolean }[];
  wins: number;
  losses: number;
  /** 自分が挑んだ結果。 */
  myTry: { place: number; ownerPlace: number; tries: number; left: number } | null;
}

interface DuelRow {
  code: string;
  player_id: string;
  week: string;
  name: string;
  look: number;
  stage: string;
  seed: number;
  entrant: string | null;
  created_at: string;
  /** カモ小屋のカモで出したときの記録の番号（読むときは、列がない行に備えて undefined もありうるとする）。 */
  run_id?: number | null;
}

/** 合言葉から挑戦状の行を読む。形が違うか見つからなければ 404 のエラー。 */
async function duelRow(ctx: GameCtx, code: unknown): Promise<DuelRow> {
  const c = textOf(code ?? '').toUpperCase();
  const row = /^[0-9A-Z]{6}$/.test(c) ? await ctx.db.get<DuelRow>('SELECT * FROM kamo_duel WHERE code = ?', c) : undefined;
  if (!row) throw new GameError('挑戦状が見つかりません', HTTP.notFound);
  return row;
}

/** 挑戦状が、作ってから DUEL_DAYS 日を過ぎて期限切れか。 */
const duelExpired = (ctx: GameCtx, row: DuelRow) => ctx.now() - Date.parse(row.created_at) > DUEL_DAYS * DAY_MS;

/** 挑戦状のようす（だれでも読める）。 */
export async function getDuel(ctx: GameCtx, playerId: string | null, code: unknown): Promise<DuelView> {
  const row = await duelRow(ctx, code);
  if (!row.entrant && row.player_id !== playerId) throw new GameError('挑戦状が見つかりません', HTTP.notFound);
  const tries = await ctx.db.all<{ player_id: string; name: string; place: number; owner_place: number; tries: number }>(
    'SELECT player_id, name, place, owner_place, tries FROM kamo_duel_try WHERE code = ? ORDER BY created_at DESC',
    row.code,
  );
  const { course, weather } = versusCourse(Number(row.seed));
  const mine = tries.find((t) => t.player_id === playerId);
  const won = (t: { place: number; owner_place: number }) => Number(t.owner_place) < Number(t.place);
  return {
    code: row.code,
    owner: ownerNickname(row.player_id),
    duck: {
      name: row.name,
      look: Number(row.look),
      ...hcapOf(row.entrant ? (JSON.parse(row.entrant) as Entrant) : null, row.stage),
      stable: row.run_id !== null && row.run_id !== undefined,
    },
    course: course.id,
    weather,
    ready: !!row.entrant,
    mine: row.player_id === playerId,
    expired: duelExpired(ctx, row),
    tries: tries.slice(0, DUEL_TRIES_SHOWN).map((t) => ({ nick: ownerNickname(t.player_id), duck: t.name, won: won(t) })),
    wins: tries.filter(won).length,
    losses: tries.filter((t) => !won(t)).length,
    myTry: mine
      ? { place: Number(mine.place), ownerPlace: Number(mine.owner_place), tries: Number(mine.tries), left: won(mine) ? DUEL_TRIES - Number(mine.tries) : 0 }
      : null,
  };
}

/**
 * 挑戦状を作る（手順はまだ。コースと天気を見てから、setDuel で決める）。
 * @param key 自分の鍵（サーバーが決めたもの）
 */
export async function createDuel(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<DuelView> {
  const o = raw && typeof raw === 'object' ? (raw as { name?: unknown; run?: unknown }) : {};
  const today = jstDate(ctx.now());
  const since = new Date(Date.parse(`${today}T00:00:00+09:00`)).toISOString();
  const made = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_duel WHERE player_id = ? AND created_at >= ?', who.playerId, since);
  if (Number(made?.n ?? 0) >= DUEL_PER_DAY) throw new GameError(`挑戦状は1日${DUEL_PER_DAY}通までです`);
  const { c, runId } = await pickDuck(ctx, who, key, o.name, o.run);
  const b = new Uint8Array(SHORT_CODE_LEN);
  crypto.getRandomValues(b);
  const code = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
  await ctx.db.run(
    'INSERT INTO kamo_duel (code, player_id, week, name, look, stage, seed, entrant, created_at, run_id) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)',
    code,
    who.playerId,
    c.date,
    c.name,
    c.look,
    c.stage,
    randomSeed(),
    new Date(ctx.now()).toISOString(),
    runId,
  );
  return getDuel(ctx, who.playerId, code);
}

/** 挑戦状の手順を決める（決めたら、ほかの人が挑めるようになる。あとから変えられない）。 */
export async function setDuel(ctx: GameCtx, who: Who, key: string, code: unknown, raw: unknown): Promise<DuelView> {
  const row = await duelRow(ctx, code);
  if (row.player_id !== who.playerId) throw new GameError('自分の挑戦状ではありません', HTTP.forbidden);
  if (row.entrant) throw new GameError('この挑戦状の手順は、もう決まっています');
  const o = raw && typeof raw === 'object' ? (raw as { prep?: unknown; name?: unknown }) : {};
  if (!validVersusPrep(o.prep)) throw new GameError('手順が読めません');
  const { c } = await pickDuck(ctx, who, key, o.name ?? row.name, row.run_id);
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
export async function runDuel(
  ctx: GameCtx,
  who: Who,
  key: string,
  code: unknown,
  raw: unknown,
): Promise<VersusResult & { ownerAt: number; ownerPlace: number; left: number }> {
  const row = await duelRow(ctx, code);
  if (!row.entrant) throw new GameError('挑戦状が見つかりません', HTTP.notFound);
  if (row.player_id === who.playerId) throw new GameError('自分の挑戦状には挑めません');
  if (duelExpired(ctx, row)) throw new GameError('この挑戦状は期限が切れました');
  const before = await ctx.db.get<{ place: number; owner_place: number; tries: number }>(
    'SELECT place, owner_place, tries FROM kamo_duel_try WHERE code = ? AND player_id = ?',
    row.code,
    who.playerId,
  );
  if (before && Number(before.place) < Number(before.owner_place)) throw new GameError('この挑戦状には、もう勝ちました');
  if (before && Number(before.tries) >= DUEL_TRIES) throw new GameError(`この挑戦状には、もう${DUEL_TRIES}回挑みました`);
  const o = raw && typeof raw === 'object' ? (raw as { prep?: unknown; name?: unknown; run?: unknown }) : {};
  if (!validVersusPrep(o.prep)) throw new GameError('手順が読めません');
  const { c } = await pickDuck(ctx, who, key, o.name, o.run);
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
    ? await ctx.db.run(
        'UPDATE kamo_duel_try SET name = ?, place = ?, owner_place = ?, tries = tries + 1, created_at = ? WHERE code = ? AND player_id = ? AND tries = ?',
        c.name,
        place,
        ownerPlace,
        at2,
        row.code,
        who.playerId,
        Number(before.tries),
      )
    : await ctx.db.run(
        'INSERT OR IGNORE INTO kamo_duel_try (code, player_id, name, place, owner_place, tries, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
        row.code,
        who.playerId,
        c.name,
        place,
        ownerPlace,
        at2,
      );
  if (r.changes > 0) await recordVersus(ctx, who.playerId, row.player_id, place < ownerPlace);
  const tries = (before ? Number(before.tries) : 0) + 1;
  return {
    field: fieldFor(field, at[1]!),
    seed,
    course: course.id,
    weather,
    order: result.order,
    me: at[1]!,
    place,
    ownerAt: at[0]!,
    ownerPlace,
    left: place < ownerPlace ? 0 : DUEL_TRIES - tries,
  };
}

/** 自分が出した挑戦状（新しい順に5通）と、挑んだ人の結果。 */
export async function myDuels(ctx: GameCtx, playerId: string): Promise<DuelView[]> {
  const rows = await ctx.db.all<{ code: string }>(
    'SELECT code FROM kamo_duel WHERE player_id = ? AND entrant IS NOT NULL ORDER BY created_at DESC LIMIT 5',
    playerId,
  );
  return Promise.all(rows.map((r) => getDuel(ctx, playerId, r.code)));
}

// ---------------------------------------------------------------- いっせいレース

/** 招待レースに入れる人数（D111）。6羽をこえたら組に分ける。 */
export const ROOM_MAX = 30;
/** 招待レースの手順の時間の選択肢: 短い（秒） */
const ROOM_PREP_SHORT_SEC = 40;
/** 招待レースの手順の時間の選択肢: ふつう。既定（秒） */
const ROOM_PREP_DEFAULT_SEC = 60;
/** 招待レースの手順の時間の選択肢: 長い（秒） */
const ROOM_PREP_LONG_SEC = 90;
/** 招待レースの手順の時間の選択肢: いちばん長い（秒） */
const ROOM_PREP_LONGEST_SEC = 120;
/** 招待レースで、主が選べる手順の時間（秒）。 */
export const ROOM_PREP_SECS = [ROOM_PREP_SHORT_SEC, ROOM_PREP_DEFAULT_SEC, ROOM_PREP_LONG_SEC, ROOM_PREP_LONGEST_SEC] as const;
/** 招待レースの手順の時間の既定（ミリ秒） */
const ROOM_PREP_DEFAULT_MS = ROOM_PREP_DEFAULT_SEC * SECOND_MS;
/** 招待レースが、主のスタートを待ついちばん長い時間。 */
const ROOM_LOBBY_MS = 2 * HOUR_MS;
/** 主が1日に作れる招待レースの部屋の数 */
const ROOMS_PER_DAY = 10;
/** 組ごとにレースの種をずらす数（素数） */
const HEAT_SEED_STRIDE = 7919;

/** 全体の順位の1行（招待レース。組をこえて、同じコース・天気のタイムで並べる）。 */
export interface OverallRow {
  nick: string;
  duck: string;
  look: number;
  time: number;
  heat: number;
  me: boolean;
}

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
  /** 招待レースなら、合言葉（招待リンクに入れる）と、自分が主か。 */
  code: string | null;
  host: boolean;
  /** stage はハンデの段の言葉（D154）。 */
  members: { nick: string; duck: string; look: number; stage: string; hcap: number | null; ready: boolean; me: boolean; host: boolean }[];
  /** 走ったあと: 自分の組の出走表・種・着順・自分の番号と着順・入った pt。招待レースは全体の順位も。 */
  race: (VersusResult & { pt: number; heats: number; overall: OverallRow[]; overallPlace: number }) | null;
  /** 同じ部屋の次のレース（主が作ったら）。 */
  nextId: number | null;
}

interface LiveRow {
  id: number;
  status: LiveView['status'];
  seed: number;
  lock_at: number;
  prep_until: number | null;
  field: string | null;
  result: string | null;
  created_at: number;
  code: string | null;
  host: string | null;
  prep_ms: number | null;
}
interface MemberRow {
  player_id: string;
  network_key: string;
  stage: string;
  entrant: string;
  ready: number;
  joined_at: number;
  run_id: number | null;
}
/** 1つの組の結果（field は出走表、at は組の中の k 番目の人が出走表の何番目か、finish は k 番目の人のゴールの時刻）。 */
interface Heat {
  seed: number;
  members: number[];
  field: Entrant[];
  order: number[];
  at: number[];
  finish: number[];
}

/** 部屋の参加者を、入った順に読む。 */
const members = (ctx: GameCtx, id: number) =>
  ctx.db.all<MemberRow>(
    'SELECT player_id, network_key, stage, entrant, ready, joined_at, run_id FROM kamo_live_member WHERE live_id = ? ORDER BY joined_at, player_id',
    id,
  );
/** 部屋の行を読む（ある部屋だけに使う。ないときは確かめない）。 */
const liveRow = async (ctx: GameCtx, id: number) => (await ctx.db.get<LiveRow>('SELECT * FROM kamo_live WHERE id = ?', id))!;

/** 人数を、6羽までの組に分ける（なるべく同じ人数に。入った順に配る）。 */
export function splitHeats(n: number): number[][] {
  const count = Math.max(1, Math.ceil(n / LIVE_MAX));
  const out: number[][] = Array.from({ length: count }, () => []);
  for (let k = 0; k < n; k++) out[k % count]!.push(k);
  return out;
}

/** 全員の1羽で、組ごとに出走表を作って走らせる（同じ部屋・同じ手順なら、だれが先に読みにきても同じ結果）。 */
function runHeats(ms: readonly MemberRow[], seed: number): Heat[] {
  const { course, weather } = versusCourse(seed);
  return splitHeats(ms.length).map((g, h) => {
    const hs = (seed + h * HEAT_SEED_STRIDE) >>> 0;
    const { field, at } = versusField(
      g.map((k) => JSON.parse(ms[k]!.entrant) as Entrant),
      hs,
    );
    const res = simulateRace(field, hs, course, weather);
    return { seed: hs, members: g, field, order: res.order, at, finish: at.map((i) => res.finish[i]!) };
  });
}

/** 部屋の時間を進める（人がそろった・締切が来た・全員が手順を決めた）。読むたびに呼ぶので、決まった時刻に動かす仕組みは要らない。 */
async function tick(ctx: GameCtx, id: number): Promise<LiveRow> {
  const now = ctx.now();
  let row = await liveRow(ctx, id);
  const ms = await members(ctx, id);
  // だれでも入れる部屋は、時間か6人で始まる。招待レースは主がスタートする（長く放っておかれたら終わり）
  if (row.status === 'lobby' && (now >= Number(row.lock_at) || (!row.code && ms.length >= LIVE_MAX))) {
    if (ms.length >= 2 && !row.code)
      await ctx.db.run(
        "UPDATE kamo_live SET status = 'prep', prep_until = ? WHERE id = ? AND status = 'lobby'",
        Math.min(now, Number(row.lock_at)) + LIVE_PREP_MS,
        id,
      );
    else await ctx.db.run("UPDATE kamo_live SET status = 'solo' WHERE id = ? AND status = 'lobby'", id);
    row = await liveRow(ctx, id);
  }
  if (row.status === 'prep' && (now >= Number(row.prep_until) || ms.every((m) => Number(m.ready) === 1))) {
    const heats = runHeats(ms, Number(row.seed));
    const r = await ctx.db.run(
      "UPDATE kamo_live SET status = 'done', field = ?, result = ? WHERE id = ? AND status = 'prep'",
      JSON.stringify(heats.map((h) => h.field)),
      JSON.stringify(heats.map((h) => Object.fromEntries(Object.entries(h).filter(([k]) => k !== 'field')))),
      id,
    );
    if (r.changes > 0) await settleLive(ctx, row, ms, heats);
    row = await liveRow(ctx, id);
  }
  return row;
}

/** 走ったあと: 同じ組の人どうしの勝ち負けと、pt（だれでも入れる部屋だけ。2つ以上の回線の人がいたとき、1日 LIVE_PT_PER_DAY 回まで）。 */
async function settleLive(ctx: GameCtx, row: LiveRow, ms: readonly MemberRow[], heats: readonly Heat[]): Promise<void> {
  for (const h of heats) {
    const placeOf = (j: number) => h.order.indexOf(h.at[j]!) + 1;
    for (let a = 0; a < h.members.length; a++)
      for (let b = a + 1; b < h.members.length; b++)
        await recordVersus(ctx, ms[h.members[a]!]!.player_id, ms[h.members[b]!]!.player_id, placeOf(a) < placeOf(b));
  }
  // 招待レースは pt なし（仲間うちで集めるずるを防ぐ）
  if (row.code || heats.length !== 1) return;
  const h = heats[0]!;
  if (new Set(ms.map((m) => m.network_key)).size < 2) return;
  const since = new Date(Date.parse(`${jstDate(ctx.now())}T00:00:00+09:00`)).toISOString();
  for (const [j, k] of h.members.entries()) {
    const m = ms[k]!;
    const place = h.order.indexOf(h.at[j]!) + 1;
    const amount = place === 1 ? LIVE_PT[0] : place === 2 && ms.length >= LIVE_PT_SECOND_MIN_FIELD ? LIVE_PT[1] : 0;
    if (!amount) continue;
    const got = await ctx.db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM kamo_pt_log WHERE player_id = ? AND kind = 'live' AND created_at >= ?",
      m.player_id,
      since,
    );
    if (Number(got?.n ?? 0) >= LIVE_PT_PER_DAY) continue;
    await credit(ctx, m.player_id, 'live', String(row.id), amount, `いっせいレース ${place}着`);
  }
}

/** 部屋のようす（自分が入っている部屋だけ）。 */
export async function getLive(ctx: GameCtx, playerId: string, id: unknown): Promise<LiveView> {
  const n = Number(id);
  if (!Number.isInteger(n) || !(await ctx.db.get('SELECT 1 FROM kamo_live_member WHERE live_id = ? AND player_id = ?', n, playerId)))
    throw new GameError('部屋が見つかりません', HTTP.notFound);
  const row = await tick(ctx, n);
  const ms = await members(ctx, n);
  const { course, weather } = versusCourse(Number(row.seed));
  let race: LiveView['race'] = null;
  if (row.status === 'done' && row.field && row.result) {
    const fields = JSON.parse(row.field) as Entrant[][];
    const heats = JSON.parse(row.result) as Omit<Heat, 'field'>[];
    const k = ms.findIndex((m) => m.player_id === playerId);
    const hi = heats.findIndex((h) => h.members.includes(k));
    const h = heats[hi]!;
    const j = h.members.indexOf(k);
    const me = h.at[j]!;
    const pt = await ctx.db.get<{ amount: number }>("SELECT amount FROM kamo_pt_log WHERE player_id = ? AND kind = 'live' AND ref = ?", playerId, String(n));
    // 全体の順位（ゴールの時刻の順。組が1つなら、その組の着順と同じ）
    const all = heats
      .flatMap((x, xi) => x.members.map((mk, mj) => ({ mk, xi, time: x.finish[mj]!, place: x.order.indexOf(x.at[mj]!) })))
      .sort((a, b) => a.time - b.time || a.place - b.place);
    const overall = all.map((x) => {
      const e = JSON.parse(ms[x.mk]!.entrant) as Entrant;
      return {
        nick: ownerNickname(ms[x.mk]!.player_id),
        duck: e.name,
        look: e.look,
        time: Math.round((x.time / TICKS_PER_SEC) * ONE_DECIMAL) / ONE_DECIMAL,
        heat: x.xi + 1,
        me: x.mk === k,
      };
    });
    race = {
      field: fieldFor(fields[hi]!, me),
      seed: h.seed,
      course: course.id,
      weather,
      order: h.order,
      me,
      place: h.order.indexOf(me) + 1,
      pt: Number(pt?.amount ?? 0),
      heats: heats.length,
      overall: overall.slice(0, ROOM_MAX),
      overallPlace: overall.findIndex((x) => x.me) + 1,
    };
  }
  const next = row.code
    ? await ctx.db.get<{ id: number }>('SELECT id FROM kamo_live WHERE code = ? AND id > ? ORDER BY id DESC LIMIT 1', row.code, n)
    : undefined;
  return {
    id: n,
    status: row.status,
    now: ctx.now(),
    lockAt: Number(row.lock_at),
    prepUntil: row.prep_until === null ? null : Number(row.prep_until),
    course: course.id,
    weather,
    code: row.code,
    host: row.host === playerId,
    members: ms.map((m) => {
      const e = JSON.parse(m.entrant) as Entrant;
      return {
        nick: ownerNickname(m.player_id),
        duck: e.name,
        look: e.look,
        ...hcapOf(e, m.stage),
        ready: Number(m.ready) === 1,
        me: m.player_id === playerId,
        host: m.player_id === row.host,
      };
    }),
    race,
    nextId: next ? Number(next.id) : null,
  };
}

/** 部屋に入る（今日のカモか、カモ小屋のカモ run で。名前は、まだ今日のカモがいない人のため）。 */
async function addMember(ctx: GameCtx, who: Who, key: string, id: number, name: unknown, run: unknown = null): Promise<void> {
  // シーズンをまだ走っていない人が名前を送らなかったら、前に入った部屋のカモの名前のまま
  let nm = name;
  if (nm === undefined) {
    const prev = await ctx.db.get<{ entrant: string }>(
      'SELECT entrant FROM kamo_live_member WHERE player_id = ? ORDER BY joined_at DESC LIMIT 1',
      who.playerId,
    );
    if (prev) nm = (JSON.parse(prev.entrant) as Entrant).name;
  }
  const { c, runId } = await pickDuck(ctx, who, key, nm, run);
  const e = versusEntrant(c, key, DEFAULT_PREP, ownerNickname(who.playerId));
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_live_member (live_id, player_id, network_key, stage, entrant, ready, joined_at, run_id) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
    id,
    who.playerId,
    who.networkKey,
    c.stage,
    JSON.stringify(e),
    ctx.now(),
    runId,
  );
}

/**
 * いっせいレースに入る。code があれば招待レース（いちばん新しいレース。人を待っているときだけ入れる）。
 * なければ、人を待っている部屋があればそこへ、なければ新しい部屋を作る。入っている途中の部屋（5分以内）があれば、その部屋を返す。
 */
export async function joinLive(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<LiveView> {
  const now = ctx.now();
  const o = raw && typeof raw === 'object' ? (raw as { name?: unknown; code?: unknown; run?: unknown }) : {};
  if (o.code !== undefined) {
    const code = textOf(o.code).toUpperCase();
    if (!/^[0-9A-Z]{6}$/.test(code)) throw new GameError('部屋が見つかりません', HTTP.notFound);
    const room = await ctx.db.get<LiveRow>('SELECT * FROM kamo_live WHERE code = ? ORDER BY id DESC LIMIT 1', code);
    if (!room) throw new GameError('部屋が見つかりません', HTTP.notFound);
    if (await ctx.db.get('SELECT 1 FROM kamo_live_member WHERE live_id = ? AND player_id = ?', room.id, who.playerId))
      return getLive(ctx, who.playerId, room.id);
    if (room.status !== 'lobby' || now >= Number(room.lock_at)) throw new GameError('いまはレース中です。主が次のレースを作るまで、少し待ってください');
    const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_live_member WHERE live_id = ?', room.id);
    if (Number(n?.n ?? 0) >= ROOM_MAX) throw new GameError(`この部屋は${ROOM_MAX}人でいっぱいです`);
    await addMember(ctx, who, key, Number(room.id), o.name, o.run);
    return getLive(ctx, who.playerId, room.id);
  }
  const cur = await ctx.db.get<{ id: number }>(
    "SELECT l.id FROM kamo_live l JOIN kamo_live_member m ON m.live_id = l.id WHERE m.player_id = ? AND l.code IS NULL AND l.status IN ('lobby', 'prep') AND l.created_at > ? ORDER BY l.id DESC LIMIT 1",
    who.playerId,
    now - LIVE_RESUME_MINUTES * MINUTE_MS,
  );
  if (cur) {
    const v = await getLive(ctx, who.playerId, cur.id);
    if (v.status === 'lobby' || v.status === 'prep') return v;
  }
  const { c } = await pickDuck(ctx, who, key, o.name, o.run);
  const open = await ctx.db.get<{ id: number }>(
    `SELECT l.id FROM kamo_live l WHERE l.status = 'lobby' AND l.code IS NULL AND l.lock_at > ?
     AND (SELECT COUNT(*) FROM kamo_live_member m WHERE m.live_id = l.id) < ? ORDER BY l.id LIMIT 1`,
    now,
    LIVE_MAX,
  );
  let id: number;
  if (open) id = Number(open.id);
  else {
    const r = await ctx.db.run(
      "INSERT INTO kamo_live (status, seed, lock_at, prep_until, field, result, created_at) VALUES ('lobby', ?, ?, NULL, NULL, NULL, ?)",
      randomSeed(),
      now + LIVE_LOBBY_MS,
      now,
    );
    id = r.lastId;
  }
  await addMember(ctx, who, key, id, c.name, o.run);
  return getLive(ctx, who.playerId, id);
}

/** 招待レースを作る（作った人が主。招待リンクの合言葉を返す）。前のレースの code を渡すと、同じ部屋の次のレース。 */
export async function createRoom(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<LiveView> {
  const o = raw && typeof raw === 'object' ? (raw as { name?: unknown; code?: unknown; run?: unknown }) : {};
  const now = ctx.now();
  let code: string;
  if (o.code !== undefined) {
    code = textOf(o.code).toUpperCase();
    const last = await ctx.db.get<LiveRow>('SELECT * FROM kamo_live WHERE code = ? ORDER BY id DESC LIMIT 1', code);
    if (last?.host !== who.playerId) throw new GameError('次のレースを作れるのは、部屋の主だけです', HTTP.forbidden);
    if (last.status === 'lobby' && now < Number(last.lock_at)) return getLive(ctx, who.playerId, last.id);
    // 今日のカモがまだいない主は、前のレースの名前のまま。カモを選び直さなければ、前のレースと同じカモ（カモ小屋のカモもふくむ）
    const prev = await ctx.db.get<{ entrant: string; run_id: number | null }>(
      'SELECT entrant, run_id FROM kamo_live_member WHERE live_id = ? AND player_id = ?',
      last.id,
      who.playerId,
    );
    if (prev && o.name === undefined) o.name = (JSON.parse(prev.entrant) as Entrant).name;
    if (prev && o.run === undefined) o.run = prev.run_id;
  } else {
    const made = await ctx.db.get<{ n: number }>(
      'SELECT COUNT(DISTINCT code) AS n FROM kamo_live WHERE host = ? AND created_at > ?',
      who.playerId,
      now - DAY_MS,
    );
    if (Number(made?.n ?? 0) >= ROOMS_PER_DAY) throw new GameError('部屋は1日10個までです');
    const b = new Uint8Array(SHORT_CODE_LEN);
    crypto.getRandomValues(b);
    code = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
  }
  const r = await ctx.db.run(
    "INSERT INTO kamo_live (status, seed, lock_at, prep_until, field, result, created_at, code, host, prep_ms) VALUES ('lobby', ?, ?, NULL, NULL, NULL, ?, ?, ?, ?)",
    randomSeed(),
    now + ROOM_LOBBY_MS,
    now,
    code,
    who.playerId,
    ROOM_PREP_DEFAULT_MS,
  );
  await addMember(ctx, who, key, r.lastId, o.name, o.run);
  return getLive(ctx, who.playerId, r.lastId);
}

/** 招待レースを主がスタートする（2人から。手順を選ぶ時間を決める）。 */
export async function startRoom(ctx: GameCtx, who: Who, id: unknown, raw: unknown): Promise<LiveView> {
  const v = await getLive(ctx, who.playerId, id);
  if (!v.code || !v.host) throw new GameError('スタートできるのは、部屋の主だけです', HTTP.forbidden);
  if (v.status !== 'lobby') throw new GameError('もうスタートしています');
  if (v.members.length < 2) throw new GameError('2人からスタートできます');
  const secs = Number(raw && typeof raw === 'object' ? (raw as { prepSec?: unknown }).prepSec : ROOM_PREP_DEFAULT_SEC);
  const prep = (ROOM_PREP_SECS as readonly number[]).includes(secs) ? secs * SECOND_MS : ROOM_PREP_DEFAULT_MS;
  await ctx.db.run("UPDATE kamo_live SET status = 'prep', prep_ms = ?, prep_until = ? WHERE id = ? AND status = 'lobby'", prep, ctx.now() + prep, v.id);
  return getLive(ctx, who.playerId, v.id);
}

/** 手順を決める（人を待っているあいだでも、選ぶ時間のうちでも。決めなければ、休ませて・パン・おまかせ）。 */
export async function prepLive(ctx: GameCtx, who: Who, key: string, id: unknown, raw: unknown): Promise<LiveView> {
  const v = await getLive(ctx, who.playerId, id);
  if (v.status !== 'lobby' && v.status !== 'prep') throw new GameError('手順を選ぶ時間は終わりました');
  const o = raw && typeof raw === 'object' ? (raw as { prep?: unknown; name?: unknown }) : {};
  if (!validVersusPrep(o.prep)) throw new GameError('手順が読めません');
  // シーズンをまだ走っていない人は、部屋に入ったときの名前のまま
  const joined = await ctx.db.get<{ entrant: string; run_id: number | null }>(
    'SELECT entrant, run_id FROM kamo_live_member WHERE live_id = ? AND player_id = ?',
    v.id,
    who.playerId,
  );
  const { c } = await pickDuck(ctx, who, key, o.name ?? (joined ? (JSON.parse(joined.entrant) as Entrant).name : undefined), joined?.run_id ?? null);
  const e = versusEntrant(c, key, o.prep, ownerNickname(who.playerId));
  await ctx.db.run('UPDATE kamo_live_member SET entrant = ?, ready = 1 WHERE live_id = ? AND player_id = ?', JSON.stringify(e), v.id, who.playerId);
  return getLive(ctx, who.playerId, v.id);
}

/** 人を待っているあいだに抜ける（ほかの人が待たされないように）。主は抜けられない。 */
export async function leaveLive(ctx: GameCtx, who: Who, id: unknown): Promise<{ ok: true }> {
  const n = Number(id);
  if (Number.isInteger(n))
    await ctx.db.run(
      "DELETE FROM kamo_live_member WHERE live_id = ? AND player_id = ? AND live_id IN (SELECT id FROM kamo_live WHERE status = 'lobby' AND (host IS NULL OR host != ?))",
      n,
      who.playerId,
      who.playerId,
    );
  return { ok: true };
}

/** いま人を待っている人数（だれでも入れる部屋だけ。シーズンの画面に出す）。 */
export async function liveWaiting(ctx: GameCtx): Promise<{ waiting: number }> {
  const r = await ctx.db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM kamo_live_member m JOIN kamo_live l ON l.id = m.live_id WHERE l.status = 'lobby' AND l.code IS NULL AND l.lock_at > ?",
    ctx.now(),
  );
  return { waiting: Number(r?.n ?? 0) };
}
