/**
 * 一緒に見る部屋（D143。疑似ユーザーの声 第3回の F さん「遅れのある配信だと、21時の結果がコメント欄でネタバレされる」）。
 * - 配信者が、今夜のメインレース（21時）かファイナルレース（21時15分）の部屋を作る。リンク（6文字の合言葉）をコメント欄に貼る。
 * - 部屋の中では、配信者が「スタート」を押すまで結果を見せない（レースの種と着順を返さない）。押したら、全員が同じ時刻から同じレースを見る。
 * - 配信の遅れに合わせて、見る人の画面を 0・5・10 秒遅らせられる。スタートは、レースを走らせたあと（締切のあと）だけ。
 * - 部屋はその夜だけ。月額を増やさない（見る人は数秒ごとに部屋の様子を読むだけ）。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { jstDate } from './kamo.ts';
import { getMain, type HeatView } from './kamocup.ts';
import { getLastRace } from './kamolast.ts';
import { HTTP } from './http.ts';
import { SHORT_CODE_LEN } from './numbers.ts';

/** 合言葉の文字（見まちがえやすい 0・O・1・I は使わない）。 */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 遅らせる秒数の選択肢: 少し（秒） */
const WATCH_DELAY_SHORT = 5;
/** 遅らせる秒数の選択肢: 長め（秒） */
const WATCH_DELAY_LONG = 10;
/** 遅らせられる秒数。 */
export const WATCH_DELAYS = [0, WATCH_DELAY_SHORT, WATCH_DELAY_LONG] as const;
/** 遅らせられる秒数のどれか。 */
type WatchDelay = (typeof WATCH_DELAYS)[number];
/** 合言葉が重なったときに作り直す回数の上限 */
const CODE_TRIES = 8;

/** 部屋の様子（スタートのあとだけ、レースの中身が入る）。 */
export interface WatchView {
  code: string;
  date: string;
  race: 'main' | 'last';
  delay: number;
  host: boolean;
  /** レースを走らせ終えた（スタートを押せる）。 */
  ready: boolean;
  /** スタートを押した時刻（まだなら null）と、サーバーの今の時刻（画面の時計とのずれを直すため）。 */
  startedAt: string | null;
  now: string;
  /** スタートのあとだけ: 人のカモの夜は組の中身、みんなのカモの夜は種（画面が dailyFinal で作る）。 */
  heat: HeatView | null;
  finalSeed: number | null;
  title: string | null;
}

/** 今夜の部屋を作る（1人1夜1レースに1つ。もう作っていれば、それを返す）。 */
export async function createWatch(ctx: GameCtx, salt: string, playerId: string, raw: unknown): Promise<WatchView> {
  const o = raw && typeof raw === 'object' ? (raw as { race?: unknown; delay?: unknown }) : {};
  const race = o.race === 'last' ? 'last' : o.race === 'main' ? 'main' : null;
  if (!race) throw new GameError('どのレースの部屋かが読めません');
  const delay = WATCH_DELAYS.includes(o.delay as WatchDelay) ? (o.delay as number) : 0;
  const date = jstDate(ctx.now());
  const have = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_watch WHERE host_player_id = ? AND date = ? AND race = ?', playerId, date, race);
  if (have) return watchView(ctx, salt, have.code, playerId);
  for (let i = 0; i < CODE_TRIES; i++) {
    const bytes = new Uint8Array(SHORT_CODE_LEN);
    crypto.getRandomValues(bytes);
    const code = [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    const ins = await ctx.db.run(
      'INSERT OR IGNORE INTO kamo_watch (code, host_player_id, date, race, delay, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      code,
      playerId,
      date,
      race,
      delay,
      new Date(ctx.now()).toISOString(),
    );
    if (ins.changes > 0) return watchView(ctx, salt, code, playerId);
  }
  throw new GameError('部屋を作れませんでした。もう一度どうぞ', HTTP.serverError);
}

/** 部屋の遅らせる秒数を変える（配信者だけ。スタートの前だけ）。 */
export async function setWatchDelay(ctx: GameCtx, salt: string, playerId: string, code: string, raw: unknown): Promise<WatchView> {
  const delay = raw && typeof raw === 'object' ? (raw as { delay?: unknown }).delay : undefined;
  if (!WATCH_DELAYS.includes(delay as WatchDelay)) throw new GameError('遅らせる秒数が読めません');
  const r = await ctx.db.run('UPDATE kamo_watch SET delay = ? WHERE code = ? AND host_player_id = ? AND started_at IS NULL', delay as number, code, playerId);
  if (r.changes === 0) throw new GameError('変えられません（配信者だけ・スタートの前だけ）');
  return watchView(ctx, salt, code, playerId);
}

/** スタート（配信者だけ。レースを走らせ終えてから。2回目は何もしない）。 */
export async function startWatch(ctx: GameCtx, salt: string, playerId: string, code: string): Promise<WatchView> {
  const v = await watchView(ctx, salt, code, playerId);
  if (!v.host) throw new GameError('スタートを押せるのは、部屋を作った人だけです', HTTP.forbidden);
  if (!v.ready) throw new GameError('まだ発走していません。締切のあと、レースが走ってから押せます');
  await ctx.db.run('UPDATE kamo_watch SET started_at = ? WHERE code = ? AND started_at IS NULL', new Date(ctx.now()).toISOString(), code);
  return watchView(ctx, salt, code, playerId);
}

/** 部屋の様子。スタートの前は、レースの中身（種・着順）を返さない。 */
export async function watchView(ctx: GameCtx, salt: string, code: string, playerId: string | null): Promise<WatchView> {
  const row = await ctx.db.get<{ host_player_id: string; date: string; race: string; delay: number; started_at: string | null }>(
    'SELECT host_player_id, date, race, delay, started_at FROM kamo_watch WHERE code = ?',
    code,
  );
  if (!row) throw new GameError('その部屋は見つかりません', HTTP.notFound);
  const race = row.race === 'last' ? 'last' : 'main';
  let ready = false;
  let heat: HeatView | null = null;
  let finalSeed: number | null = null;
  let title: string | null = null;
  if (race === 'main') {
    const m = await getMain(ctx, salt, null, row.date);
    ready = m.kind === 'final' ? m.closed && m.seed !== null : !!m.race;
    title = m.heatName ?? null;
    if (row.started_at) {
      heat = m.race;
      finalSeed = m.kind === 'final' ? m.seed : null;
    }
  } else {
    const l = await getLastRace(ctx, salt, null, row.date);
    ready = !!l.race;
    title = l.heatName;
    if (row.started_at) heat = l.race;
  }
  return {
    code,
    date: row.date,
    race,
    delay: Number(row.delay),
    host: playerId === row.host_player_id,
    ready,
    startedAt: row.started_at,
    now: new Date(ctx.now()).toISOString(),
    heat,
    finalSeed,
    title,
  };
}
