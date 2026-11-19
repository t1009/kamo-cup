/**
 * シェアのリンクから来た人のお礼（D152。D104 の「シェアしたら1日1回 50pt」を置きかえ）。
 * シェアしたかどうかはこちらで確かめられないので、リンク（引退カード /k/番号・挑戦状 /c/文字）から、はじめて来た人が
 * 1戦走り終えたときに、シェアした人と来た人の両方に pt を入れる。
 * - 来たことは、画面が開いたときに送る（SNS の機械がリンクの絵を取りに来ただけでは数えない）。的中カード /h/合言葉 も（D167）
 * - 来た人は、まだ一度も遊んでいない人だけ。シェアした人と同じ回線なら数えない（自分で別のブラウザから開くずる）
 * - シェアした人に入るのは1日 INVITE_PER_DAY 人分まで（それより多く来た分も、来た人数には数える）
 * - 来た人には、上限や同じ回線のときも入る（pt はほかの人に渡せないので、捨てアカウントに入っても得にならない）
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { INVITE_DAYS, INVITE_PER_DAY, INVITE_PT } from '../core/duckshop.ts';
import { ownerNickname } from '../core/duckrace.ts';
import { jstDate } from './kamo.ts';
import { credit } from './kamowallet.ts';
import { DAY_MS } from './time.ts';

/** 来た人の扱い（来ただけ / 両方に pt / シェアした人は今日の上限 / シェアした人と同じ回線 / 遊ぶのが遅すぎた）。 */
export type InviteStatus = 'land' | 'paid' | 'capped' | 'same' | 'late';

/** 遊んだ回線を覚える（シェアした人と来た人が同じ回線かを見るため）。 */
export async function touchNet(ctx: GameCtx, playerId: string, net: string): Promise<void> {
  await ctx.db.run(
    'INSERT INTO kamo_net (player_id, net, last_at) VALUES (?, ?, ?) ON CONFLICT (player_id, net) DO UPDATE SET last_at = excluded.last_at',
    playerId,
    net,
    new Date(ctx.now()).toISOString(),
  );
}

/** もう遊んだことのある人か（どれかの記録があるか）。 */
async function hasPlayed(ctx: GameCtx, playerId: string): Promise<boolean> {
  const r = await ctx.db.get<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM kamo_season WHERE player_id = ?) + (SELECT COUNT(*) FROM kamo_run WHERE player_id = ?)
      + (SELECT COUNT(*) FROM kamo_net WHERE player_id = ?) + (SELECT COUNT(*) FROM kamo_duel_try WHERE player_id = ?) AS n`,
    playerId,
    playerId,
    playerId,
    playerId,
  );
  return Number(r?.n ?? 0) > 0;
}

/**
 * リンクから来た（画面が開いたときに1回）。はじめて来た人なら、シェアした人を覚える。
 * @param from 'k:引退カードの番号' か 'c:挑戦状の文字'
 * @returns invited: この人が1戦走れば、両方に pt が入るか
 */
export async function landInvite(ctx: GameCtx, visitorId: string, from: unknown): Promise<{ invited: boolean; pt: number }> {
  const s = typeof from === 'string' ? from : '';
  const k = /^k:(\d{1,10})$/.exec(s);
  const c = /^c:([0-9A-Za-z]{6})$/.exec(s);
  const h = /^h:([0-9A-Za-z]{8})$/.exec(s);
  if (!k && !c && !h) throw new GameError('どこから来たかが読めません');
  const had = await ctx.db.get<{ status: string }>('SELECT status FROM kamo_invite WHERE visitor_id = ?', visitorId);
  if (had) return { invited: had.status === 'land', pt: INVITE_PT };
  if (await hasPlayed(ctx, visitorId)) return { invited: false, pt: INVITE_PT };
  const owner = k
    ? await ctx.db.get<{ player_id: string }>('SELECT player_id FROM kamo_run WHERE id = ?', Number(k[1]))
    : h
      ? await ctx.db.get<{ player_id: string }>('SELECT player_id FROM kamo_hitcard WHERE code = ?', h[1]!.toUpperCase())
      : await ctx.db.get<{ player_id: string }>('SELECT player_id FROM kamo_duel WHERE code = ?', c![1]!.toUpperCase());
  if (!owner || owner.player_id === visitorId) return { invited: false, pt: INVITE_PT };
  const src = k ? `k:${k[1]}` : h ? `h:${h[1]!.toUpperCase()}` : `c:${c![1]!.toUpperCase()}`;
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_invite (visitor_id, sharer_id, src, landed_at) VALUES (?, ?, ?, ?)',
    visitorId,
    owner.player_id,
    src,
    new Date(ctx.now()).toISOString(),
  );
  return { invited: true, pt: INVITE_PT };
}

/**
 * 来た人が1戦走り終えた（今日の卵の1戦・挑戦状）。はじめての1戦なら、両方に pt を入れる。
 * 走ったあとに毎回呼んでよい（2回目からは何もしない）。
 * @param net 来た人の回線（touchNet と同じ値）
 * @returns 扱いが決まったら、その扱い（paid ならシェアした人にも入った）と、来た人に入った pt（来たことのない人・2回目なら null）
 */
export async function playedInvite(ctx: GameCtx, visitorId: string, net: string): Promise<{ status: InviteStatus; amount: number } | null> {
  const row = await ctx.db.get<{ sharer_id: string; landed_at: string }>(
    "SELECT sharer_id, landed_at FROM kamo_invite WHERE visitor_id = ? AND status = 'land'",
    visitorId,
  );
  if (!row) return null;
  const now = ctx.now();
  const today = jstDate(now);
  let status: InviteStatus;
  if (now - Date.parse(row.landed_at) > INVITE_DAYS * DAY_MS) status = 'late';
  else if (await ctx.db.get('SELECT 1 AS x FROM kamo_net WHERE player_id = ? AND net = ?', row.sharer_id, net)) status = 'same';
  else {
    const paid = await ctx.db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM kamo_invite WHERE sharer_id = ? AND status = 'paid' AND played_date = ?",
      row.sharer_id,
      today,
    );
    status = Number(paid?.n ?? 0) >= INVITE_PER_DAY ? 'capped' : 'paid';
  }
  // 同じ人が同時に2回送っても、扱いを決めるのは1回だけ
  const r = await ctx.db.run(
    "UPDATE kamo_invite SET status = ?, played_at = ?, played_date = ? WHERE visitor_id = ? AND status = 'land'",
    status,
    new Date(now).toISOString(),
    today,
    visitorId,
  );
  if (r.changes === 0) return null;
  if (status === 'late') return { status, amount: 0 };
  await credit(ctx, visitorId, 'invited', 'welcome', INVITE_PT, ownerNickname(row.sharer_id));
  if (status === 'paid') await credit(ctx, row.sharer_id, 'invite', visitorId, INVITE_PT, ownerNickname(visitorId));
  return { status, amount: INVITE_PT };
}

/** シェアから来た人のようす（自分のリンクから来て遊んだ人数・そのうち pt が入った人数・自分がリンクから来てお礼をもらったか）。 */
export interface InviteStats {
  /** 自分のリンクから来て、1戦走った人の数（上限で pt が入らなかった人もふくむ。同じ回線の人はふくまない）。 */
  total: number;
  /** そのうち pt が入った人の数。 */
  paid: number;
  /** 自分がリンクから来て、お礼をもらったときの、シェアした人の呼び名。 */
  welcomedBy: string | null;
}

/** シェアから来た人のようす。 */
export async function inviteStats(ctx: GameCtx, playerId: string): Promise<InviteStats> {
  const r = await ctx.db.get<{ total: number; paid: number }>(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid FROM kamo_invite WHERE sharer_id = ? AND status IN ('paid', 'capped')",
    playerId,
  );
  const me = await ctx.db.get<{ sharer_id: string }>(
    "SELECT sharer_id FROM kamo_invite WHERE visitor_id = ? AND status IN ('paid', 'capped', 'same')",
    playerId,
  );
  return { total: Number(r?.total ?? 0), paid: Number(r?.paid ?? 0), welcomedBy: me ? ownerNickname(me.sharer_id) : null };
}
