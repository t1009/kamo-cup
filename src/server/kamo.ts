/**
 * KAMO CUP のサーバー側。画面から届いた手順（TurnChoice の列）を、同じ鍵と種で再現して結果を決め、保存する（D068）。
 * 鍵はサーバーがプレイヤーごとに決める（画面が好きな鍵を選んで、やさしい相手を探せないように）。
 */
import { careerScore, dailyFinal, ghostsBetter, newCareer, parimutuelOdds, rarityTitle, simulateRace, topPercentOf, type Career, type Stage } from '../core/duckrace.ts';
import { careerHead, playTurn, quizHits, validChoice, validQuiz, type TurnChoice } from '../core/duckturn.ts';
import { checkDuckName } from '../core/duckname.ts';
import { sha256Hex } from '../core/commit.ts';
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
export function replayRun(key: string, input: RunInput, ng: readonly string[]): { career: Career; readHits: number } {
  const name = checkDuckName(String(input.name ?? ''), ng, missingChars);
  if (!name.ok) throw new GameError(name.reason);
  let c: Career = { ...newCareer(input.date, key, input.eggNo), name: name.name };
  if (!Array.isArray(input.turns) || input.turns.length === 0 || input.turns.length > MAX_TURNS) throw new GameError('レースの記録が読めません');
  for (const t of input.turns) {
    if (c.stage === 'retired') throw new GameError('レースの記録が多すぎます');
    if (!validChoice(c, key, t)) throw new GameError('レースの記録が読めません');
    const choice: TurnChoice = { option: t.option, training: t.training, food: t.food, ...(t.tactic ? { tactic: t.tactic } : {}) };
    c = playTurn(c, key, choice).career;
  }
  if (c.stage !== 'retired') throw new GameError('まだ引退していません');
  if (!validQuiz(input.quiz)) throw new GameError('読み当ての答えが読めません');
  return { career: c, readHits: quizHits(c, input.quiz) };
}

/** 引退したカモを受け取り、再現して保存する。同じ卵をもう一度送ったら、前の記録を返す（二重送信に強い）。 */
export async function submitRun(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<RunRow> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const input = raw as RunInput;
  if (typeof input.date !== 'string' || !acceptableDates(ctx.now()).includes(input.date)) throw new GameError('この日の卵は、もう受け付けていません');
  if (!Number.isInteger(input.eggNo) || input.eggNo < 0 || input.eggNo > MAX_EGG_NO) throw new GameError('卵の番号が読めません');
  const before = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (before) return before;
  const { career, readHits } = replayRun(key, input, ctx.words.ng);
  const strip = JSON.stringify(career.races.map((r) => ({ stage: r.stage, place: r.place })));
  const beat = career.races.reduce((a, r) => a + (r.beat ?? 0), 0);
  const createdAt = new Date(ctx.now()).toISOString();
  await ctx.db.run(
    `INSERT OR IGNORE INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    who.playerId, who.networkKey, input.date, input.eggNo, career.name, career.look, careerScore(career), careerHead(career), career.endReason ?? 'mishori',
    strip, readHits, beat, career.prize, JSON.stringify(input.turns), createdAt,
  );
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (!row) throw new GameError('保存できませんでした。もう一度どうぞ', 500);
  // 引退したときの順位を決めて残す（本物が30人以上なら本物、足りなければゴースト。おかわりもゴーストで出す）
  const real = await rankOf(ctx, row);
  const rank = real && real.topPercent !== null
    ? { top: real.topPercent, trials: real.total, kind: 'real' }
    : { top: topPercentOf(ghostsBetter(career, 0, GHOST_TRIALS), GHOST_TRIALS), trials: GHOST_TRIALS, kind: 'ghost' };
  await ctx.db.run('UPDATE kamo_run SET top_percent = ?, trials = ?, rank_kind = ? WHERE id = ?', rank.top, rank.trials, rank.kind, row.id);
  return { ...row, top_percent: rank.top, trials: rank.trials, rank_kind: rank.kind };
}

/** ゴーストの数（画面の試作と同じ1,500羽。サーバーでは1羽あたり約1.7ミリ秒。本物が30人に届くまでの日だけ計算する）。 */
export const GHOST_TRIALS = 1500;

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
export async function rankOf(ctx: GameCtx, row: Pick<RunRow, 'date' | 'egg_no' | 'score'>): Promise<Rank | null> {
  if (row.egg_no !== 0) return null;
  const r = await ctx.db.get<{ total: number; better: number }>(
    'SELECT COUNT(*) AS total, SUM(CASE WHEN score > ? THEN 1 ELSE 0 END) AS better FROM kamo_run WHERE date = ? AND egg_no = 0',
    row.score, row.date,
  );
  const total = Number(r?.total ?? 0);
  const better = Number(r?.better ?? 0);
  // 自分を除いた人数と比べる（topPercentOf は「自分を足した人数」で割る）
  return { total, better, topPercent: total >= MIN_REAL_FOR_RANK ? topPercentOf(better, total - 1) : null };
}

/** 引退カードの絵に渡す中身（サーバーで OGP 画像を描くとき）。 */
export function cardDataOf(run: Omit<RunRow, 'player_id'>, lookName: string): {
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

/** 記録を1件読む（シェアの着地ページ・OGP 用。プレイヤーの番号は外に出さない）。 */
export async function getRun(ctx: GameCtx, id: number): Promise<Omit<RunRow, 'player_id'> | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE id = ?', id);
  if (!row) return null;
  const { player_id: _p, ...rest } = row;
  return rest;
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
  const rows = await ctx.db.all<{ lane: number; n: number }>('SELECT lane, COUNT(*) AS n FROM kamo_bet WHERE date = ? GROUP BY lane', date);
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
