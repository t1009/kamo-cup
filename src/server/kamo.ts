/**
 * KAMO CUP のサーバー側。画面から届いた手順（TurnChoice の列）を、同じ鍵と種で再現して結果を決め、保存する（D068）。
 * 鍵はサーバーがプレイヤーごとに決める（画面が好きな鍵を選んで、やさしい相手を探せないように）。
 */
import { careerScore, newCareer, topPercentOf, type Career } from '../core/duckrace.ts';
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
  return row;
}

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

/** 記録を1件読む（シェアの着地ページ・OGP 用。プレイヤーの番号は外に出さない）。 */
export async function getRun(ctx: GameCtx, id: number): Promise<Omit<RunRow, 'player_id'> | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE id = ?', id);
  if (!row) return null;
  const { player_id: _p, ...rest } = row;
  return rest;
}
