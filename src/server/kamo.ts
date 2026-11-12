/**
 * KAMO CUP のサーバー側。画面から届いた手順（TurnChoice の列）を、同じ鍵と種で再現して結果を決め、保存する（D068）。
 * 鍵はサーバーがプレイヤーごとに決める（画面が好きな鍵を選んで、やさしい相手を探せないように）。
 */
import { careerScore, dailyFinal, ghostsBetter, newCareer, parimutuelOdds, rarityTitle, simulateRace, topPercentOf, type Career, type Stage } from '../core/duckrace.ts';
import { careerHead, playTurn, quizHits, validChoice, validQuiz, type TurnChoice } from '../core/duckturn.ts';
import { checkDuckName } from '../core/duckname.ts';
import { sha256Hex } from '../core/commit.ts';
import type { Album } from '../core/duckalbum.ts';
import { missingChars } from '../pixel/text.ts';
import { GameError, type GameCtx, type Who } from './game.ts';

/** 1羽の手順の数の上限（未勝利戦3＋予選・準決勝・決勝の3。余裕を見て12）。 */
const MAX_TURNS = 12;
/** おかわりの卵の番号の上限（それより先は受け付けない）。 */
const MAX_EGG_NO = 50;

/** プレイヤーの KAMO CUP の鍵（プレイヤーの番号と秘密の塩から決まる。画面には教えるが、画面は選べない）。 */
export async function kamoKey(salt: string, playerId: string): Promise<string> {
  return (await sha256Hex(`kamo:${salt}:${playerId}`)).slice(0, 16);
}

/** 日本時間の日付（YYYY-MM-DD）。 */
export function jstDate(ms: number): string {
  return new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
}

/** 受け付ける日付（今日と昨日。日付をまたいで遊んだ人のため）。 */
export function acceptableDates(now: number): string[] {
  return [jstDate(now), jstDate(now - 24 * 3600e3)];
}

export interface RunInput {
  date: string;
  eggNo: number;
  name: string;
  turns: TurnChoice[];
  quiz: unknown;
}

export interface RunRow {
  id: number;
  player_id: string;
  network_key: string;
  turns: string;
  date: string;
  egg_no: number;
  name: string;
  look: number;
  score: number;
  head: string;
  end_reason: string;
  strip: string;
  read_hits: number;
  beat: number;
  prize: number;
  created_at: string;
  /** 引退したときの上位〇%と、比べた数・相手（real は本物のプレイヤー、ghost はゴースト）。 */
  top_percent: number | null;
  trials: number | null;
  rank_kind: string | null;
}

/** 手順を再現して、引退までのカモを作る（形がおかしい・途中で終わっていない手順はエラー）。 */
export function replayRun(key: string, input: RunInput, ng: readonly string[]): { career: Career; readHits: number; looks: number[] } {
  const name = checkDuckName(String(input.name ?? ''), ng, missingChars);
  if (!name.ok) throw new GameError(name.reason);
  let c: Career = { ...newCareer(input.date, key, input.eggNo), name: name.name };
  const looks = new Set<number>();
  if (!Array.isArray(input.turns) || input.turns.length === 0 || input.turns.length > MAX_TURNS) throw new GameError('レースの記録が読めません');
  for (const t of input.turns) {
    if (c.stage === 'retired') throw new GameError('レースの記録が多すぎます');
    if (!validChoice(c, key, t)) throw new GameError('レースの記録が読めません');
    const choice: TurnChoice = { option: t.option, training: t.training, food: t.food, ...(t.tactic ? { tactic: t.tactic } : {}) };
    const out = playTurn(c, key, choice);
    for (const e of out.prep.field) looks.add(e.look);
    c = out.career;
  }
  if (c.stage !== 'retired') throw new GameError('まだ引退していません');
  if (!validQuiz(input.quiz)) throw new GameError('読み当ての答えが読めません');
  return { career: c, readHits: quizHits(c, input.quiz), looks: [...looks] };
}

/** 引退したカモを受け取り、再現して保存する。同じ卵をもう一度送ったら、前の記録を返す（二重送信に強い）。 */
export async function submitRun(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<RunRow> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const input = raw as RunInput;
  if (typeof input.date !== 'string' || !acceptableDates(ctx.now()).includes(input.date)) throw new GameError('この日の卵は、もう受け付けていません');
  if (!Number.isInteger(input.eggNo) || input.eggNo < 0 || input.eggNo > MAX_EGG_NO) throw new GameError('卵の番号が読めません');
  const before = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (before) return before;
  const used = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_run WHERE network_key = ? AND date = ?', who.networkKey, input.date);
  if (Number(used?.n ?? 0) >= RUNS_PER_NETWORK_PER_DAY) throw new GameError('今日はこれ以上受け付けられません。また明日どうぞ', 429);
  const { career, readHits, looks } = replayRun(key, input, ctx.words.ng);
  const strip = JSON.stringify(career.races.map((r) => ({ stage: r.stage, place: r.place })));
  const beat = career.races.reduce((a, r) => a + (r.beat ?? 0), 0);
  const createdAt = new Date(ctx.now()).toISOString();
  await ctx.db.run(
    `INSERT OR IGNORE INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    who.playerId, who.networkKey, input.date, input.eggNo, career.name, career.look, careerScore(career), careerHead(career), career.endReason ?? 'mishori',
    strip, readHits, beat, career.prize, JSON.stringify(input.turns), createdAt,
  );
  // 図鑑: 一緒に走ったカモ（自分も含む）
  await ctx.db.batch(looks.map((l) => ({ sql: 'INSERT OR IGNORE INTO kamo_seen (player_id, look) VALUES (?, ?)', params: [who.playerId, l] })));
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (!row) throw new GameError('保存できませんでした。もう一度どうぞ', 500);
  // 引退したときの順位を決めて残す（本物が30人以上なら本物、足りなければゴースト。おかわりもゴーストで出す）
  const real = await rankOf(ctx, row);
  const rank = real && real.topPercent !== null
    ? { top: real.topPercent, trials: real.total, kind: 'real' }
    : row.egg_no === 0
      ? { top: topPercentOf(ghostsBetter(career, 0, GHOST_TRIALS), GHOST_TRIALS), trials: GHOST_TRIALS, kind: 'ghost' }
      // おかわりの卵は順位に入らず、いくつでも遊べるので、軽いゴースト（300羽・約0.7秒）で比べる（サーバー代を抑える）
      : { top: topPercentOf(ghostsBetter(career, 0, GHOST_TRIALS_EXTRA), GHOST_TRIALS_EXTRA), trials: GHOST_TRIALS_EXTRA, kind: 'ghost' };
  await ctx.db.run('UPDATE kamo_run SET top_percent = ?, trials = ?, rank_kind = ? WHERE id = ?', rank.top, rank.trials, rank.kind, row.id);
  return { ...row, top_percent: rank.top, trials: rank.trials, rank_kind: rank.kind };
}

/** 同じ回線のまとまりから、順位と予想の人数に数える人数（家族で遊ぶ分は数える）。 */
export const PER_NETWORK = 3;
/** 同じ回線のまとまりから、1日に受け付ける引退の記録の数（荒らしで DB がふくらまないように）。 */
export const RUNS_PER_NETWORK_PER_DAY = 200;

/** ゴーストの数（画面の試作と同じ1,500羽。サーバーでは1羽あたり約1.7ミリ秒。本物が30人に届くまでの日だけ計算する）。 */
export const GHOST_TRIALS = 1500;
/** おかわりの卵のゴーストの数。 */
export const GHOST_TRIALS_EXTRA = 300;

/** 本物のプレイヤーだけで順位を出せる人数（これより少ないうちは、画面がゴーストで補う。CLAUDE.md の「30人で最低ライン」）。 */
export const MIN_REAL_FOR_RANK = 30;

export interface Rank {
  /** その日の今日の卵（1つ目）を引退まで育てた人数。 */
  total: number;
  /** 自分より点の高かった人数。 */
  better: number;
  /** 上位〇%（total が MIN_REAL_FOR_RANK 未満なら null。画面がゴーストで補う）。 */
  topPercent: number | null;
}

/** 同じ卵（その日の1つ目の卵）を育てた全員の中での順位。おかわりの卵は順位に入らない（null）。 */
export async function rankOf(ctx: GameCtx, row: Pick<RunRow, 'id' | 'date' | 'egg_no' | 'score'>): Promise<Rank | null> {
  if (row.egg_no !== 0) return null;
  // 同じ回線のまとまりからは、先に来た PER_NETWORK 人までを数える（クッキーを消して低い点を足し、自分の順位を上げるずるを防ぐ）
  const r = await ctx.db.get<{ total: number; better: number; mine: number }>(
    `WITH c AS (SELECT id, score, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY id) AS rn FROM kamo_run WHERE date = ? AND egg_no = 0)
     SELECT COUNT(*) AS total, SUM(CASE WHEN score > ? THEN 1 ELSE 0 END) AS better, SUM(CASE WHEN id = ? THEN 1 ELSE 0 END) AS mine FROM c WHERE rn <= ?`,
    row.date, row.score, row.id, PER_NETWORK,
  );
  // 自分が数の外でも、自分は人数に入れる
  const total = Number(r?.total ?? 0) + (Number(r?.mine ?? 0) ? 0 : 1);
  const better = Number(r?.better ?? 0);
  // 自分を除いた人数と比べる（topPercentOf は「自分を足した人数」で割る）
  return { total, better, topPercent: total >= MIN_REAL_FOR_RANK ? topPercentOf(better, total - 1) : null };
}

/** 引退カードの絵に渡す中身（サーバーで OGP 画像を描くとき）。 */
export function cardDataOf(run: PublicRun, lookName: string): {
  name: string; look: number; lookName: string; dayLabel: string; head: string; tone: 'win' | 'good' | 'bad';
  races: Array<{ stage: Stage; place: number }>; topPercent: number; trials: number; title: string; readHits: number; readOf: number; losers: null;
} {
  const races = JSON.parse(run.strip) as Array<{ stage: Stage; place: number }>;
  const last = races[races.length - 1];
  const tone = run.end_reason === 'mishori' ? 'bad' : run.end_reason === 'kanso' && last?.place === 1 ? 'win' : 'good';
  const top = run.top_percent ?? 100;
  return {
    name: run.name, look: run.look, lookName, dayLabel: `${Number(run.date.slice(5, 7))}月${Number(run.date.slice(8, 10))}日の${run.egg_no ? 'おかわり' : '卵'}`,
    head: run.head, tone, races, topPercent: top, trials: run.trials ?? GHOST_TRIALS, title: rarityTitle(top), readHits: run.read_hits, readOf: 3, losers: null,
  };
}

/** 外に出してよい記録（プレイヤーの番号・回線の符号・手順は出さない）。 */
export type PublicRun = Omit<RunRow, 'player_id' | 'network_key' | 'turns'>;

export function publicRun(row: RunRow): PublicRun {
  const { player_id: _p, network_key: _n, turns: _t, ...rest } = row;
  return rest;
}

/** 記録を1件読む（シェアの着地ページ・OGP 用）。 */
export async function getRun(ctx: GameCtx, id: number): Promise<PublicRun | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE id = ?', id);
  return row ? publicRun(row) : null;
}

// ---------------------------------------------------------------- 今日の決勝（R5）

/** 今日の決勝の締切（日本時間の21時。CLAUDE.md「締切は夜の決まった時刻にそろえる」）。 */
export const FINAL_CLOSE_HOUR_JST = 21;

/** その日の決勝の締切の時刻（ミリ秒）。 */
export function finalCloseAt(date: string): number {
  return Date.parse(`${date}T${String(FINAL_CLOSE_HOUR_JST).padStart(2, '0')}:00:00+09:00`);
}

/**
 * 決勝のレースの種。締切までは秘密（秘密の塩から作る）。締切のあとに公開し、全員が同じレースを再生する。
 * 出走表は日付で決まって公開だが、種がないと結果は計算できない（賭ける前に結果を知るずるを防ぐ）。
 */
export async function finalSeed(salt: string, date: string): Promise<number> {
  return parseInt((await sha256Hex(`final:${salt}:${date}`)).slice(0, 8), 16);
}

export interface FinalView {
  date: string;
  closeAt: string;
  closed: boolean;
  /** 枠ごとの予想した人数（本物）。 */
  counts: number[];
  /** 倍率（パリミュチュエル。各枠に呼び水 FINAL_SEED を置く）。 */
  odds: number[];
  /** 自分の予想（なければ null）。 */
  mine: number | null;
  /** 締切のあとだけ: レースの種と、1着の枠。 */
  seed: number | null;
  winnerLane: number | null;
}

/** 今日の決勝の様子（締切の前は人数と倍率まで、締切のあとは種と結果も）。 */
export async function getFinal(ctx: GameCtx, salt: string, playerId: string | null, date: string): Promise<FinalView> {
  const { field, option } = dailyFinal(date);
  // 同じ回線のまとまりからは、先に予想した PER_NETWORK 人までを数える
  const rows = await ctx.db.all<{ lane: number; n: number }>(
    'WITH c AS (SELECT lane, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY created_at, player_id) AS rn FROM kamo_bet WHERE date = ?) SELECT lane, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY lane',
    date, PER_NETWORK,
  );
  const counts = field.map((e) => Number(rows.find((r) => r.lane === e.lane)?.n ?? 0));
  const mineRow = playerId ? await ctx.db.get<{ lane: number }>('SELECT lane FROM kamo_bet WHERE player_id = ? AND date = ?', playerId, date) : undefined;
  const close = finalCloseAt(date);
  const closed = ctx.now() >= close;
  let seed: number | null = null;
  let winnerLane: number | null = null;
  if (closed) {
    seed = await finalSeed(salt, date);
    const res = simulateRace(field, seed, option.course, option.weather);
    winnerLane = field[res.order[0]!]!.lane;
  }
  return { date, closeAt: new Date(close).toISOString(), closed, counts, odds: parimutuelOdds(counts.map((n) => n * 100)), mine: mineRow?.lane ?? null, seed, winnerLane };
}

/** 今日の決勝に予想する（締切まで、1人1つ。出し直すと置きかわる）。 */
export async function placeFinalBet(ctx: GameCtx, who: Who, raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { date, lane } = raw as { date?: unknown; lane?: unknown };
  if (typeof date !== 'string' || date !== jstDate(ctx.now())) throw new GameError('今日の決勝にだけ予想できます');
  if (ctx.now() >= finalCloseAt(date)) throw new GameError('今日の決勝の予想は締め切りました');
  if (!Number.isInteger(lane) || (lane as number) < 1 || (lane as number) > 6) throw new GameError('枠の番号が読めません');
  await ctx.db.run(
    `INSERT INTO kamo_bet (player_id, date, lane, network_key, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (player_id, date) DO UPDATE SET lane = excluded.lane, created_at = excluded.created_at`,
    who.playerId, date, lane as number, who.networkKey, new Date(ctx.now()).toISOString(),
  );
}

// ---------------------------------------------------------------- 図鑑・連続日数・引き継ぎ（R6）

/** 図鑑（src/core/duckalbum.ts の Album と同じ形）。画面は端末の図鑑とあわせる。 */
export async function getAlbum(ctx: GameCtx, playerId: string): Promise<Album> {
  const runs = await ctx.db.all<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? ORDER BY id', playerId);
  const seen = await ctx.db.all<{ look: number }>('SELECT look FROM kamo_seen WHERE player_id = ? ORDER BY look', playerId);
  return {
    days: [...new Set(runs.filter((r) => r.egg_no === 0).map((r) => r.date))].sort(),
    raised: runs.map((r) => ({
      date: r.date, eggNo: r.egg_no, look: r.look, name: r.name, head: r.head, topPercent: r.top_percent ?? 100, title: rarityTitle(r.top_percent ?? 100),
      strip: (JSON.parse(r.strip) as Array<{ place: number }>).map((x) => x.place).join('-'),
    })),
    seen: seen.map((x) => x.look),
  };
}

/** 引き継ぎコードの文字（見まちがえやすい 0 O 1 I L を除く）。 */
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 引き継ぎコードを出す（24時間有効・1回だけ）。前に出したコードは消す。 */
export async function issueTransfer(ctx: GameCtx, playerId: string): Promise<{ code: string; expiresAt: string }> {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  const code = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
  const expiresAt = new Date(ctx.now() + 24 * 3600e3).toISOString();
  await ctx.db.batch([
    { sql: 'DELETE FROM kamo_transfer WHERE player_id = ? OR expires_at < ?', params: [playerId, new Date(ctx.now()).toISOString()] },
    { sql: 'INSERT INTO kamo_transfer (code, player_id, expires_at) VALUES (?, ?, ?)', params: [code, playerId, expiresAt] },
  ]);
  return { code, expiresAt };
}

/** 引き継ぎコードを使う。正しければ、そのプレイヤーの番号を返す（コードは消える）。 */
export async function redeemTransfer(ctx: GameCtx, raw: unknown): Promise<string> {
  const code = typeof raw === 'string' ? raw.toUpperCase().replace(/[^0-9A-Z]/g, '') : '';
  if (code.length !== 8) throw new GameError('コードは8文字です');
  const row = await ctx.db.get<{ player_id: string; expires_at: string }>('SELECT player_id, expires_at FROM kamo_transfer WHERE code = ?', code);
  if (!row || row.expires_at < new Date(ctx.now()).toISOString()) throw new GameError('コードが見つからないか、期限が切れています');
  await ctx.db.run('DELETE FROM kamo_transfer WHERE code = ?', code);
  return row.player_id;
}
