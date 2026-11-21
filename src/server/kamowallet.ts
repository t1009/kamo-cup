/**
 * KAMO CUP の pt の出し入れ（D103）。pt は帳面（kamo_pt_log）の合計で、同じ種類・同じ番号の記帳は1回だけ（二重に足さない）。
 * 入るもの: 引退（賞金＋今日の卵は珍しさ pt）、今夜の予想レースの的中（100pt × 締切のときの倍率）、シェアのリンクから来た人が遊んだお礼（kamoinvite.ts）、
 * 毎時の予想レース（20pt × 倍率）と昼の KAMO CUP（SG）（100pt × 倍率）の的中（D217。kamopick.ts）。
 * 出るもの: pt 専用の飾り（カードの枠・舞台の背景）と、着せ替えのかぶりもの（D214。絵が変わるだけ）。
 * pt は売らない・換金しない・ほかの人に渡せない。予想そのものは無料（外れても減らない）。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { DECOS, hatOfDeco, type DecoSlot } from '../core/duckshop.ts';
import { dressedLook } from '../core/duckrace.ts';
import { CUP_PICK_PT } from '../core/duckcup.ts';
import { DAY_MS, ISO_DATE_LEN } from './time.ts';

/** 決勝の的中を見に行く日数（それより前の予想は、もう足さない）。 */
const SETTLE_DAYS = 14;

export interface WalletView {
  pt: number;
  owned: string[];
  equip: Partial<Record<DecoSlot, string>>;
  /** 最近の出し入れ（新しい順に10件）。 */
  recent: { kind: string; ref: string; amount: number; note: string | null; at: string }[];
}

/** 記帳する（同じ種類・同じ番号は1回だけ）。足したら true。 */
export async function credit(ctx: GameCtx, playerId: string, kind: string, ref: string, amount: number, note: string | null = null): Promise<boolean> {
  const r = await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_pt_log (player_id, kind, ref, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    playerId,
    kind,
    ref,
    Math.round(amount),
    note,
    new Date(ctx.now()).toISOString(),
  );
  return r.changes > 0;
}

/**
 * 賞金の記帳の番号の頭（D210・D213）。1羽目の卵は「日付」（前からの記録のまま）、2羽目からは「日付#卵の番号」。
 * 番号は「頭:戦目」なので、卵ごとにぶつからない（「日付:%」は「日付#1:…」に当たらない）。
 */
function prizeRefHead(week: string, eggNo: number): string {
  return eggNo === 0 ? week : `${week}#${eggNo}`;
}

/**
 * 1戦ぶんの賞金を、手もちの pt に入れる（D210。走るたびに増えるのが見えるように。同じ日の同じ卵の同じ戦目は1回だけ）。
 * gain は、そのレースで増えた賞金（0 以下なら何もしない）。eggNo はその日の何羽目の卵か（D213）。
 */
export async function creditPrize(ctx: GameCtx, playerId: string, week: string, eggNo: number, raceNo: number, gain: number, name: string): Promise<void> {
  if (gain > 0) await credit(ctx, playerId, 'prize', `${prizeRefHead(week, eggNo)}:${raceNo}`, gain, name);
}

/** その日のその卵で、1戦ごとにもう入れた賞金の合計（引退のときに二重に入れないため。D210・D213）。 */
export async function prizeCredited(ctx: GameCtx, playerId: string, week: string, eggNo: number): Promise<number> {
  const r = await ctx.db.get<{ n: number | null }>(
    "SELECT SUM(amount) AS n FROM kamo_pt_log WHERE player_id = ? AND kind = 'prize' AND ref LIKE ?",
    playerId,
    `${prizeRefHead(week, eggNo)}:%`,
  );
  return Number(r?.n ?? 0);
}

/** いまの pt。 */
export async function balance(ctx: GameCtx, playerId: string): Promise<number> {
  const r = await ctx.db.get<{ n: number | null }>('SELECT SUM(amount) AS n FROM kamo_pt_log WHERE player_id = ?', playerId);
  return Number(r?.n ?? 0);
}

/** 飾りの場所の名前か（送られた値・DB の値を確かめる）。 */
function isSlot(x: unknown): x is DecoSlot {
  return x === 'frame' || x === 'stage' || x === 'hat';
}

/** 今の飾り（枠・背景・かぶりもの）。 */
export async function equipOf(ctx: GameCtx, playerId: string): Promise<Partial<Record<DecoSlot, string>>> {
  const rows = await ctx.db.all<{ slot: string; item: string }>('SELECT slot, item FROM kamo_equip WHERE player_id = ?', playerId);
  const out: Partial<Record<DecoSlot, string>> = {};
  for (const r of rows) if (isSlot(r.slot)) out[r.slot] = r.item;
  return out;
}

/**
 * 持ち主が今かぶせているかぶりもので、カモの見た目の番号を着せ替える（D217。ほかの人に見えるレースの出走表・ゴーストに使う）。
 * かぶりものをつけていなければ、生まれつきのまま。図鑑に数えるときは bornLook でもどす。
 */
export async function dressFor(ctx: GameCtx, playerId: string, look: number): Promise<number> {
  return dressedLook(look, hatOfDeco((await equipOf(ctx, playerId)).hat));
}

/**
 * 締切の過ぎた今夜の予想レースの予想のうち、まだ足していない的中を足す。
 * 予想の帳面は kamo_bet、pt の記帳の種類は final。
 * @param resultOf その日の1着の枠と倍率（枠番の順）を返す（kamocup.ts の getMain から）
 */
export async function settleFinals(
  ctx: GameCtx,
  playerId: string,
  today: string,
  resultOf: (date: string) => Promise<{ closed: boolean; winnerLane: number | null; odds: number[] }>,
): Promise<void> {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - SETTLE_DAYS * DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
  const bets = await ctx.db.all<{ date: string; lane: number }>(
    `SELECT b.date, b.lane FROM kamo_bet b WHERE b.player_id = ? AND b.date >= ?
     AND NOT EXISTS (SELECT 1 FROM kamo_pt_log l WHERE l.player_id = b.player_id AND l.kind = 'final' AND l.ref = b.date)`,
    playerId,
    from,
  );
  for (const b of bets) {
    const res = await resultOf(b.date);
    if (!res.closed || res.winnerLane === null) continue;
    // 外れも0で記帳して、次から見に行かない
    const won = b.lane === res.winnerLane;
    // 倍率は枠番の順（みんなのカモの夜も、人のカモの夜も、1枠から。D125）
    await credit(ctx, playerId, 'final', b.date, won ? Math.floor(CUP_PICK_PT * (res.odds[b.lane - 1] ?? 1)) : 0, won ? `${b.lane}` : null);
  }
}

/** 財布（pt・持っている飾り・つけている飾り・最近の出し入れ）。 */
export async function walletView(ctx: GameCtx, playerId: string): Promise<WalletView> {
  const owned = await ctx.db.all<{ item: string }>('SELECT item FROM kamo_owned WHERE player_id = ? ORDER BY created_at', playerId);
  const recent = await ctx.db.all<{ kind: string; ref: string; amount: number; note: string | null; created_at: string }>(
    'SELECT kind, ref, amount, note, created_at FROM kamo_pt_log WHERE player_id = ? AND amount <> 0 ORDER BY created_at DESC LIMIT 10',
    playerId,
  );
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
  await ctx.db.run(
    'INSERT INTO kamo_equip (player_id, slot, item) VALUES (?, ?, ?) ON CONFLICT (player_id, slot) DO UPDATE SET item = excluded.item',
    playerId,
    deco.slot,
    deco.id,
  );
  return walletView(ctx, playerId);
}

/** 飾りをつける・はずす（id が null なら、その場所の飾りをはずす。かぶりものは生まれつきにもどる）。 */
export async function equipDeco(ctx: GameCtx, playerId: string, raw: unknown): Promise<WalletView> {
  const o = raw && typeof raw === 'object' ? (raw as { slot?: unknown; id?: unknown }) : {};
  if (!isSlot(o.slot)) throw new GameError('飾りの場所が読めません');
  if (o.id === null) {
    await ctx.db.run('DELETE FROM kamo_equip WHERE player_id = ? AND slot = ?', playerId, o.slot);
    return walletView(ctx, playerId);
  }
  const deco = DECOS.find((d) => d.id === o.id && d.slot === o.slot);
  if (!deco) throw new GameError('その飾りはありません');
  const have = await ctx.db.get<{ item: string }>('SELECT item FROM kamo_owned WHERE player_id = ? AND item = ?', playerId, deco.id);
  if (!have) throw new GameError('まだ持っていません');
  await ctx.db.run(
    'INSERT INTO kamo_equip (player_id, slot, item) VALUES (?, ?, ?) ON CONFLICT (player_id, slot) DO UPDATE SET item = excluded.item',
    playerId,
    deco.slot,
    deco.id,
  );
  return walletView(ctx, playerId);
}
