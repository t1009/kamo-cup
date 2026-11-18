/**
 * 的中カード（D167）: 今夜の予想レース（単勝）を当てた人が、「〇人中△人だけ」をシェアするカード。
 * 当てたかどうかは、締切のあとのレースの様子（予想・1着の枠・倍率・人数）から確かめる。カードは合言葉（8文字）で開け、/h/合言葉 がシェアの着地ページ、/og/h/合言葉.png が絵。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { dailyFinal } from '../core/duckrace.ts';
import { titleById } from '../core/ducktitles.ts';
import { EN } from '../web/duck/strings-en.ts';
import type { HitCardData } from '../pixel/hit-card.ts';
import { acceptableDates } from './kamo.ts';
import { getMain } from './kamocup.ts';
import { getLastRace } from './kamolast.ts';

export type HitRace = 'main' | 'last';
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

interface HitRow { code: string; player_id: string; date: string; race: string; lang: string }

/** その夜のそのレースで、その人が当てたなら、カードに載せる中身（当てていなければ null）。 */
async function hitOf(ctx: GameCtx, salt: string, playerId: string, date: string, race: HitRace, en: boolean): Promise<HitCardData | null> {
  const md = new Date(`${date}T00:00:00Z`);
  const dayLabel = en ? `${md.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${md.getUTCDate()} night` : `${md.getUTCMonth() + 1}月${md.getUTCDate()}日の夜`;
  if (race === 'main') {
    const v = await getMain(ctx, salt, playerId, date);
    if (!v.closed || v.winnerLane === null || v.mine !== v.winnerLane) return null;
    const lane = v.winnerLane;
    const duck = v.kind === 'final' ? dailyFinal(date).field.find((e) => e.lane === lane) : v.race?.field.find((e) => e.lane === lane);
    if (!duck) return null;
    const raceName = v.kind === 'cup' ? 'KAMO CUP' + (en ? ' main race' : ' 本戦') : v.kind === 'main' ? (en ? 'G1 main race' : 'G1 メインレース') : en ? "Everyone's duck race" : 'みんなのカモのレース';
    return { en, dayLabel, raceName, lane, name: duck.name, look: duck.look, odds: v.odds[lane - 1] ?? 1, total: v.counts.reduce((a, b) => a + b, 0), winners: v.counts[lane - 1] ?? 1 };
  }
  const v = await getLastRace(ctx, salt, playerId, date);
  if (!v.closed || v.winnerLane === null || v.mine !== v.winnerLane || !v.race) return null;
  const lane = v.winnerLane;
  const duck = v.race.field.find((e) => e.lane === lane);
  if (!duck) return null;
  return { en, dayLabel, raceName: en ? 'Final Race' : 'ファイナルレース', lane, name: duck.name, look: duck.look, odds: v.odds[lane - 1] ?? 1, total: v.counts.reduce((a, b) => a + b, 0), winners: v.counts[lane - 1] ?? 1 };
}

/** 名前の横に出している実績の名前。 */
async function pickedTitle(ctx: GameCtx, playerId: string, en: boolean): Promise<string | null> {
  const row = await ctx.db.get<{ pick: string | null }>('SELECT pick FROM kamo_title WHERE player_id = ?', playerId);
  const t = row?.pick ? titleById(row.pick) : undefined;
  return t ? (en ? EN[t.name] ?? t.name : t.name) : null;
}

/**
 * 的中カードを作る（同じ夜・同じレースなら、前に作った合言葉を返す）。当てていなければエラー。
 * @param raw { date, race, lang }
 */
export async function createHitCard(ctx: GameCtx, salt: string, playerId: string, raw: unknown): Promise<{ code: string; card: HitCardData }> {
  const o = raw && typeof raw === 'object' ? (raw as { date?: unknown; race?: unknown; lang?: unknown }) : {};
  const date = String(o.date ?? '');
  const race = o.race === 'last' ? 'last' : 'main';
  const en = o.lang === 'en';
  if (!acceptableDates(ctx.now()).includes(date)) throw new GameError('この夜のカードは、もう作れません');
  const card = await hitOf(ctx, salt, playerId, date, race, en);
  if (!card) throw new GameError('当てた予想が見つかりません');
  card.title = await pickedTitle(ctx, playerId, en);
  const had = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_hitcard WHERE player_id = ? AND date = ? AND race = ?', playerId, date, race);
  if (had) {
    await ctx.db.run('UPDATE kamo_hitcard SET lang = ? WHERE code = ?', en ? 'en' : 'ja', had.code);
    return { code: had.code, card };
  }
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  const code = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
  await ctx.db.run('INSERT INTO kamo_hitcard (code, player_id, date, race, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)', code, playerId, date, race, en ? 'en' : 'ja', new Date(ctx.now()).toISOString());
  return { code, card };
}

/** 合言葉から、的中カードの中身（だれでも読める。なければ null）。 */
export async function getHitCard(ctx: GameCtx, salt: string, code: unknown): Promise<{ code: string; playerId: string; card: HitCardData } | null> {
  const c = String(code ?? '').replace(/\.png$/, '').toUpperCase();
  if (!/^[0-9A-Z]{8}$/.test(c)) return null;
  const row = await ctx.db.get<HitRow>('SELECT * FROM kamo_hitcard WHERE code = ?', c);
  if (!row) return null;
  const en = row.lang === 'en';
  const card = await hitOf(ctx, salt, row.player_id, row.date, row.race === 'last' ? 'last' : 'main', en);
  if (!card) return null;
  card.title = await pickedTitle(ctx, row.player_id, en);
  return { code: row.code, playerId: row.player_id, card };
}
