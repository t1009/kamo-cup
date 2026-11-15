/**
 * KAMO CUP の pt の出し入れ（D103）。pt は帳面（kamo_pt_log）の合計で、同じ種類・同じ番号の記帳は1回だけ（二重に足さない）。
 * 入るもの: 引退（賞金＋今日の卵は珍しさ pt）、今夜の予想レースの的中（100pt × 締切のときの倍率）。
 * 出るもの: pt 専用の飾り（カードの枠・舞台の背景）、おかわりの卵の道具（1つの卵に1つ）。
 * pt は売らない・換金しない・ほかの人に渡せない。予想そのものは無料（外れても減らない）。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { DECOS, ITEMS, isItem, SHARE_PT, type DecoSlot, type ItemId } from '../core/duckshop.ts';

/** 決勝の的中を見に行く日数（それより前の予想は、もう足さない）。 */
const SETTLE_DAYS = 14;
/** おかわりの卵の番号の上限（kamo.ts の MAX_EGG_NO と同じ。1日1個。D145）。 */
const MAX_EGG = 1;

export interface WalletView {
  pt: number;
  owned: string[];
  equip: Partial<Record<DecoSlot, string>>;
  /** 最近の出し入れ（新しい順に10件）。 */
  recent: Array<{ kind: string; ref: string; amount: number; note: string | null; at: string }>;
}

/** 記帳する（同じ種類・同じ番号は1回だけ）。足したら true。 */
export async function credit(ctx: GameCtx, playerId: string, kind: string, ref: string, amount: number, note: string | null = null): Promise<boolean> {
  const r = await ctx.db.run('INSERT OR IGNORE INTO kamo_pt_log (player_id, kind, ref, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?)', playerId, kind, ref, Math.round(amount), note, new Date(ctx.now()).toISOString());
  return r.changes > 0;
}

/** いまの pt。 */
export async function balance(ctx: GameCtx, playerId: string): Promise<number> {
  const r = await ctx.db.get<{ n: number | null }>('SELECT SUM(amount) AS n FROM kamo_pt_log WHERE player_id = ?', playerId);
  return Number(r?.n ?? 0);
}

/** 今の飾り（枠・背景）。 */
export async function equipOf(ctx: GameCtx, playerId: string): Promise<Partial<Record<DecoSlot, string>>> {
  const rows = await ctx.db.all<{ slot: string; item: string }>('SELECT slot, item FROM kamo_equip WHERE player_id = ?', playerId);
  const out: Partial<Record<DecoSlot, string>> = {};
  for (const r of rows) if (r.slot === 'frame' || r.slot === 'stage') out[r.slot] = r.item;
  return out;
}

/** 予想の帳面（メインレースは kamo_bet、ファイナルレースは kamo_last_bet。D131）。pt の記帳の種類も同じ名前。 */
const BET_TABLE = { final: 'kamo_bet', last: 'kamo_last_bet' } as const;

/**
 * 締切の過ぎた今夜の予想レースの予想のうち、まだ足していない的中を足す。
 * @param resultOf その日の1着の枠と倍率（枠番の順）を返す（kamocup.ts の getMain、kamolast.ts の getLastRace から）
 * @param which メインレース（final）かファイナルレース（last）か
 */
export async function settleFinals(ctx: GameCtx, playerId: string, today: string, resultOf: (date: string) => Promise<{ closed: boolean; winnerLane: number | null; odds: number[] }>, which: keyof typeof BET_TABLE = 'final'): Promise<void> {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - SETTLE_DAYS * 86400e3).toISOString().slice(0, 10);
  const bets = await ctx.db.all<{ date: string; lane: number }>(
    `SELECT b.date, b.lane FROM ${BET_TABLE[which]} b WHERE b.player_id = ? AND b.date >= ?
     AND NOT EXISTS (SELECT 1 FROM kamo_pt_log l WHERE l.player_id = b.player_id AND l.kind = ? AND l.ref = b.date)`, playerId, from, which);
  for (const b of bets) {
    const res = await resultOf(b.date);
    if (!res.closed || res.winnerLane === null) continue;
    // 外れも0で記帳して、次から見に行かない
    const won = b.lane === res.winnerLane;
    // 倍率は枠番の順（みんなのカモの夜も、人のカモの夜も、1枠から。D125）
    await credit(ctx, playerId, which, b.date, won ? Math.floor(100 * (res.odds[b.lane - 1] ?? 1)) : 0, won ? `${b.lane}` : null);
  }
}

/** カードをシェアしたお礼（1日1回）。足したら got: true。 */
export async function shareReward(ctx: GameCtx, playerId: string, today: string): Promise<{ got: boolean; amount: number; pt: number }> {
  const got = await credit(ctx, playerId, 'share', today, SHARE_PT, null);
  return { got, amount: SHARE_PT, pt: await balance(ctx, playerId) };
}

/** 財布（pt・持っている飾り・つけている飾り・最近の出し入れ）。 */
export async function walletView(ctx: GameCtx, playerId: string): Promise<WalletView> {
  const owned = await ctx.db.all<{ item: string }>('SELECT item FROM kamo_owned WHERE player_id = ? ORDER BY created_at', playerId);
  const recent = await ctx.db.all<{ kind: string; ref: string; amount: number; note: string | null; created_at: string }>(
    'SELECT kind, ref, amount, note, created_at FROM kamo_pt_log WHERE player_id = ? AND amount <> 0 ORDER BY created_at DESC LIMIT 10', playerId);
  return {
    pt: await balance(ctx, playerId),
    owned: owned.map((o) => o.item),
    equip: await equipOf(ctx, playerId),
    recent: recent.map((r) => ({ kind: r.kind, ref: r.ref, amount: Number(r.amount), note: r.note, at: r.created_at })),
  };
}

/** 飾りを買う（pt 専用。同じものは1回だけ）。 */
export async function buyDeco(ctx: GameCtx, playerId: string, raw: unknown): Promise<WalletView> {
  const id = raw && typeof raw === 'object' ? (raw as { id?: unknown }).id : undefined;
  const deco = DECOS.find((d) => d.id === id);
  if (!deco) throw new GameError('その飾りはありません');
  const have = await ctx.db.get<{ item: string }>('SELECT item FROM kamo_owned WHERE player_id = ? AND item = ?', playerId, deco.id);
  if (have) throw new GameError('もう持っています');
  if ((await balance(ctx, playerId)) < deco.price) throw new GameError('pt が足りません');
  if (!(await credit(ctx, playerId, 'buy', deco.id, -deco.price, deco.name))) throw new GameError('もう持っています');
  await ctx.db.run('INSERT OR IGNORE INTO kamo_owned (player_id, item, created_at) VALUES (?, ?, ?)', playerId, deco.id, new Date(ctx.now()).toISOString());
  // 買った飾りは、すぐにつける
  await ctx.db.run('INSERT INTO kamo_equip (player_id, slot, item) VALUES (?, ?, ?) ON CONFLICT (player_id, slot) DO UPDATE SET item = excluded.item', playerId, deco.slot, deco.id);
  return walletView(ctx, playerId);
}

/** 飾りをつける・はずす（id が null なら、その場所の飾りをはずす）。 */
export async function equipDeco(ctx: GameCtx, playerId: string, raw: unknown): Promise<WalletView> {
  const o = raw && typeof raw === 'object' ? (raw as { slot?: unknown; id?: unknown }) : {};
  if (o.slot !== 'frame' && o.slot !== 'stage') throw new GameError('飾りの場所が読めません');
  if (o.id === null) {
    await ctx.db.run('DELETE FROM kamo_equip WHERE player_id = ? AND slot = ?', playerId, o.slot);
    return walletView(ctx, playerId);
  }
  const deco = DECOS.find((d) => d.id === o.id && d.slot === o.slot);
  if (!deco) throw new GameError('その飾りはありません');
  const have = await ctx.db.get<{ item: string }>('SELECT item FROM kamo_owned WHERE player_id = ? AND item = ?', playerId, deco.id);
  if (!have) throw new GameError('まだ持っていません');
  await ctx.db.run('INSERT INTO kamo_equip (player_id, slot, item) VALUES (?, ?, ?) ON CONFLICT (player_id, slot) DO UPDATE SET item = excluded.item', playerId, deco.slot, deco.id);
  return walletView(ctx, playerId);
}

/**
 * おかわりの卵で道具を使う（卵を割る前。1つの卵に1つ。今日の卵には使えない）。
 * @param dates 受け付ける日付（kamo.ts の acceptableDates）
 */
export async function useItem(ctx: GameCtx, playerId: string, dates: readonly string[], raw: unknown): Promise<WalletView> {
  const o = raw && typeof raw === 'object' ? (raw as { date?: unknown; eggNo?: unknown; item?: unknown }) : {};
  if (typeof o.date !== 'string' || !dates.includes(o.date)) throw new GameError('この日の卵には使えません');
  if (!Number.isInteger(o.eggNo) || (o.eggNo as number) < 1 || (o.eggNo as number) > MAX_EGG) throw new GameError('道具は、おかわりの卵にだけ使えます');
  if (!isItem(o.item)) throw new GameError('その道具はありません');
  const item = ITEMS.find((i) => i.id === o.item)!;
  if ((await balance(ctx, playerId)) < item.price) throw new GameError('pt が足りません');
  if (!(await credit(ctx, playerId, 'item', `${o.date}:${o.eggNo as number}`, -item.price, item.id))) throw new GameError('この卵には、もう道具を使いました');
  return walletView(ctx, playerId);
}

/** その卵で使った道具（サーバーの再現に使う）。 */
export async function itemsFor(ctx: GameCtx, playerId: string, date: string, eggNo: number): Promise<ItemId[]> {
  if (eggNo === 0) return [];
  const r = await ctx.db.get<{ note: string | null }>("SELECT note FROM kamo_pt_log WHERE player_id = ? AND kind = 'item' AND ref = ?", playerId, `${date}:${eggNo}`);
  return r?.note && isItem(r.note) ? [r.note] : [];
}
