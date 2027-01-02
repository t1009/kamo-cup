/**
 * KAMO CUP の人と人の対戦（D107）。シーズンの戦績と順位には入らない（エキシビション）。
 * 出走表は人のカモだけ（CPU は入れない）。走るのは、今日のカモか、カモ小屋の引退したカモ（D154。強いカモほど後ろからスタートするハンデ戦）。
 * - 挑戦状: 今週のカモと手順を決めて、リンクを送る。1対1のマッチレース。受けた人は、自分の今週のカモで1回だけ挑む（相手の都合のよいときに走れる）。
 * いっせいレースと招待レース（D107・D111）は D207 で外した（表は残すが使わない）。
 * 結果はサーバーが決める。画面は、返した出走表と種で同じレースの絵を作る。
 */
import type { GameCtx, Who } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import { newCareer, ownerNickname, simulateRace, CLASS_LABEL, type Career, type Entrant, type Weather } from '../core/duckrace.ts';
import { HCAP_LABEL, handicapStep, validVersusPrep, versusCourse, versusEntrant, versusField } from '../core/duckversus.ts';
import { storedHead } from '../core/duckhead.ts';
import { checkDuckName } from '../core/duckname.ts';
import { missingChars } from '../pixel/text.ts';
import { jstDate } from './kamo.ts';
import { currentEgg, nestLineage } from './kamonest.ts';
import { seasonDuck } from './kamoseason.ts';
import { HTTP } from './http.ts';
import { DAY_MS } from './time.ts';
import { dressFor } from './kamowallet.ts';
import { SHORT_CODE_LEN } from './numbers.ts';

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
  const { eggNo } = await currentEgg(ctx, who.playerId, week);
  return { ...newCareer(week, key, eggNo, await nestLineage(ctx, who.playerId, week, eggNo)), name: nm.name };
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
  const rows = await ctx.db.all<{ id: number; name: string; look: number; date: string; egg_no: number; head: string; strip: string; duck: string }>(
    'SELECT id, name, look, date, egg_no, head, strip, duck FROM kamo_run WHERE player_id = ? AND duck IS NOT NULL ORDER BY id DESC LIMIT 300',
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
      head: storedHead(r),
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

/** 人どうしの勝ち負けを残す。 */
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
      // 手順を決めた挑戦状は、出走するときの姿（かぶりもの。D217）
      look: row.entrant ? (JSON.parse(row.entrant) as Entrant).look : Number(row.look),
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
  // 挑戦状のカモの見た目は、持ち主が今かぶせているかぶりもの（D217。挑む人のレースに、その姿で出る）
  const e0 = versusEntrant(c, key, o.prep, ownerNickname(who.playerId));
  const e = { ...e0, look: await dressFor(ctx, who.playerId, e0.look) };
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
  const mine0 = versusEntrant(c, key, o.prep, ownerNickname(who.playerId));
  const mine = { ...mine0, look: await dressFor(ctx, who.playerId, mine0.look) };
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
