/**
 * 的中カード（D167・D168）: 予想レース（毎時0分。D227 までは21時の回も）を当てた人が、「〇人中△人だけ」をシェアするカード。
 * 単勝（無料の予想）と、pt で買う2連単・ワイド（D162）。当てたかどうかは、締切のあとのレースの様子（予想・着順・倍率・人数）から確かめる。
 * カードは合言葉（8文字）で開け、/h/合言葉 がシェアの着地ページ、/og/h/合言葉.png が絵。
 * kamo_hitcard.race は、単勝なら main、2連単・ワイドなら main:exacta のように種類をつなげて残す（同じ夜・同じレース・同じ種類は1枚）。
 * D207 で外したファイナルレースのカード（last）は、もう開けない。
 */
import type { GameCtx } from './ctx.ts';
import { GameError, textOf } from './ctx.ts';
import { dailyFinal } from '../core/duckrace.ts';
import { titleById } from '../core/ducktitles.ts';
import { comboKey, ticketHits, type TicketKind } from '../core/ducktickets.ts';
import { EN } from '../web/duck/strings-en.ts';
import type { HitCardData } from '../pixel/hit-card.ts';
import { acceptableDates } from './kamo.ts';
import { getMain } from './kamocup.ts';
import { ticketView } from './kamoticket.ts';
import { pickRaceOf } from './kamopick.ts';
import { JST_OFFSET_MS } from './time.ts';

/** 当たりのカードのコードの字数 */
const HIT_CARD_CODE_LEN = 8;

/** 当てたレース（いまはメインレースだけ。表の列 race に残す）。 */
export type HitRace = 'main';
export type HitKind = 'win' | TicketKind;
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

interface HitRow {
  code: string;
  player_id: string;
  date: string;
  race: string;
  lang: string;
}

/** その夜のメインレースの名前と、枠ごとのカモ（締切のあと、走らせたあとだけ）。 */
export async function raceOf(
  ctx: GameCtx,
  salt: string,
  playerId: string,
  date: string,
  en: boolean,
): Promise<{
  raceName: string;
  duckOf: (lane: number) => { name: string; look: number } | undefined;
  win: { closed: boolean; winnerLane: number | null; mine: number | null; odds: number[]; counts: number[] };
} | null> {
  const v = await getMain(ctx, salt, playerId, date);
  const field = v.kind === 'final' ? dailyFinal(date).field : v.race?.field;
  if (!field) return null;
  const raceName =
    v.kind === 'cup'
      ? 'KAMO CUP' + (en ? ' main race' : ' 本戦')
      : v.kind === 'main'
        ? en
          ? 'G1 main race'
          : 'G1 メインレース'
        : en
          ? "Everyone's duck race"
          : 'みんなのカモのレース';
  return { raceName, duckOf: (lane) => field.find((e) => e.lane === lane), win: v };
}

/** その夜のそのレースのその種類で、その人が当てたなら、カードに載せる中身（当てていなければ null）。 */
async function hitOf(ctx: GameCtx, salt: string, playerId: string, date: string, race: HitRace, kind: HitKind, en: boolean): Promise<HitCardData | null> {
  const md = new Date(`${date}T00:00:00Z`);
  const dayLabel = en
    ? `${md.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${md.getUTCDate()} night`
    : `${md.getUTCMonth() + 1}月${md.getUTCDate()}日の夜`;
  const r = await raceOf(ctx, salt, playerId, date, en);
  if (!r) return null;
  if (kind === 'win') {
    const v = r.win;
    if (!v.closed || v.winnerLane === null || v.mine !== v.winnerLane) return null;
    const lane = v.winnerLane;
    const duck = r.duckOf(lane);
    if (!duck) return null;
    return {
      en,
      dayLabel,
      raceName: r.raceName,
      lane,
      name: duck.name,
      look: duck.look,
      odds: v.odds[lane - 1] ?? 1,
      total: v.counts.reduce((a, b) => a + b, 0),
      winners: v.counts[lane - 1] ?? 1,
    };
  }
  // 2連単・ワイド（D168）: 当たった組み合わせの2羽。人数は、その種類を買った人と、当たった人
  const t = await ticketView(ctx, salt, playerId, race, date);
  const res = t.results[kind];
  const mine = t.mine[kind];
  if (!t.closed || !t.top3 || !res?.hit || !mine) return null;
  const first = r.duckOf(mine.a);
  const second = r.duckOf(mine.b);
  if (!first || !second) return null;
  const counts = t.counts[kind];
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const winners =
    Object.entries(counts)
      .filter(([key]) => {
        const [a, b] = key.split('-').map(Number);
        return ticketHits(kind, t.top3!, a!, b!);
      })
      .reduce((a, [, n]) => a + n, 0) ||
    (counts[comboKey(kind, mine.a, mine.b)] ?? 1);
  return {
    en,
    dayLabel,
    raceName: r.raceName,
    kind,
    lane: mine.a,
    name: first.name,
    look: first.look,
    second: { lane: mine.b, name: second.name, look: second.look },
    odds: res.odds,
    total,
    winners,
  };
}

/** 予想の帳面の番号を残すときの頭（kamo_hitcard.race が「pick:h:2026-11-23:14」。D227）。 */
const PICK_KEY_HEAD = 'pick:';

/** 毎時の予想レース（と版2の昼の KAMO CUP）で、その人が当てたなら、カードに載せる中身（D227。当てていなければ null）。 */
async function pickHitOf(ctx: GameCtx, salt: string, playerId: string, race: string, en: boolean): Promise<HitCardData | null> {
  const r = await pickRaceOf(ctx, salt, race, playerId);
  if (!r) return null;
  const v = r.view;
  const winnerLane = v.result?.winnerLane ?? null;
  if (!v.closed || winnerLane === null || v.mine !== winnerLane) return null;
  const duck = v.entries.find((e) => e.lane === winnerLane);
  if (!duck) return null;
  const start = new Date(Date.parse(v.startAt) + JST_OFFSET_MS);
  const md = `${start.getUTCMonth() + 1}月${start.getUTCDate()}日`;
  const dayLabel = en
    ? `${start.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${start.getUTCDate()} ${start.getUTCHours()}:00 JST`
    : v.kind === 'hourly'
      ? `${md} ${start.getUTCHours()}時`
      : md;
  const raceName = v.kind === 'hourly' ? (en ? 'Hourly prediction race' : '毎時の予想レース') : 'KAMO CUP（SG）';
  const winners = Math.max(1, v.counts[winnerLane - 1] ?? 0);
  return {
    en,
    dayLabel,
    raceName,
    lane: winnerLane,
    name: duck.name,
    look: duck.look,
    odds: v.odds[winnerLane - 1] ?? 1,
    // 自分は当てた人に入れる（同じ回線のまとまりの数の外にいても、カードは「0人」にしない）
    total: Math.max(
      v.counts.reduce((a, b) => a + b, 0),
      winners,
    ),
    winners,
  };
}

/** 名前の横に出している実績の名前。 */
async function pickedTitle(ctx: GameCtx, playerId: string, en: boolean): Promise<string | null> {
  const row = await ctx.db.get<{ pick: string | null }>('SELECT pick FROM kamo_title WHERE player_id = ?', playerId);
  const t = row?.pick ? titleById(row.pick) : undefined;
  return t ? (en ? (EN[t.name] ?? t.name) : t.name) : null;
}

/** 残すときのレースの名前（単勝は main、ほかは main:exacta など）と、その読み方。 */
const keyOf = (race: HitRace, kind: HitKind) => (kind === 'win' ? race : `${race}:${kind}`);
/** keyOf で作った名前を、レースと種類に戻す（読めない種類は win とみなす。メインレースでなければ null）。 */
const parseKey = (key: string): { race: HitRace; kind: HitKind } | null => {
  const [r, k] = key.split(':');
  return r === 'main' ? { race: r, kind: k === 'exacta' || k === 'wide' ? k : 'win' } : null;
};

/**
 * 的中カードを作る（同じ夜・同じレース・同じ種類なら、前に作った合言葉を返す）。当てていなければエラー。
 * @param raw { date, race, kind（win・exacta・wide。なければ win）, lang }
 */
export async function createHitCard(ctx: GameCtx, salt: string, playerId: string, raw: unknown): Promise<{ code: string; card: HitCardData }> {
  const o = raw && typeof raw === 'object' ? (raw as { date?: unknown; race?: unknown; kind?: unknown; lang?: unknown }) : {};
  // 毎時の予想レース（と版2の昼の KAMO CUP）の的中カード（D227）: race に予想の帳面の番号
  if (typeof o.race === 'string' && o.race !== 'main') return createPickCard(ctx, salt, playerId, o.race, o.lang === 'en');
  const date = textOf(o.date ?? '');
  const race: HitRace = 'main';
  const kind: HitKind = o.kind === 'exacta' || o.kind === 'wide' ? o.kind : 'win';
  const en = o.lang === 'en';
  if (!acceptableDates(ctx.now()).includes(date)) throw new GameError('この夜のカードは、もう作れません');
  const card = await hitOf(ctx, salt, playerId, date, race, kind, en);
  if (!card) throw new GameError('当てた予想が見つかりません');
  card.title = await pickedTitle(ctx, playerId, en);
  const key = keyOf(race, kind);
  const had = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_hitcard WHERE player_id = ? AND date = ? AND race = ?', playerId, date, key);
  if (had) {
    await ctx.db.run('UPDATE kamo_hitcard SET lang = ? WHERE code = ?', en ? 'en' : 'ja', had.code);
    return { code: had.code, card };
  }
  const code = newCode();
  await ctx.db.run(
    'INSERT INTO kamo_hitcard (code, player_id, date, race, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    code,
    playerId,
    date,
    key,
    en ? 'en' : 'ja',
    new Date(ctx.now()).toISOString(),
  );
  return { code, card };
}

/** 予想レースの的中カードを作る（同じレースなら、前に作った合言葉を返す。D227）。当てていなければエラー。 */
async function createPickCard(ctx: GameCtx, salt: string, playerId: string, race: string, en: boolean): Promise<{ code: string; card: HitCardData }> {
  const card = await pickHitOf(ctx, salt, playerId, race, en);
  if (!card) throw new GameError('当てた予想が見つかりません');
  card.title = await pickedTitle(ctx, playerId, en);
  const r = await pickRaceOf(ctx, salt, race, playerId);
  const date = r?.date ?? '';
  const key = PICK_KEY_HEAD + race;
  const had = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_hitcard WHERE player_id = ? AND date = ? AND race = ?', playerId, date, key);
  if (had) {
    await ctx.db.run('UPDATE kamo_hitcard SET lang = ? WHERE code = ?', en ? 'en' : 'ja', had.code);
    return { code: had.code, card };
  }
  const code = newCode();
  await ctx.db.run(
    'INSERT INTO kamo_hitcard (code, player_id, date, race, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    code,
    playerId,
    date,
    key,
    en ? 'en' : 'ja',
    new Date(ctx.now()).toISOString(),
  );
  return { code, card };
}

/** カードの合言葉（8文字。まぎらわしい字を除いた字から）。 */
function newCode(): string {
  const b = new Uint8Array(HIT_CARD_CODE_LEN);
  crypto.getRandomValues(b);
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

/** 合言葉から、的中カードの中身（だれでも読める。なければ null）。 */
export async function getHitCard(ctx: GameCtx, salt: string, code: unknown): Promise<{ code: string; playerId: string; card: HitCardData } | null> {
  const c = textOf(code ?? '')
    .replace(/\.png$/, '')
    .toUpperCase();
  if (!/^[0-9A-Z]{8}$/.test(c)) return null;
  const row = await ctx.db.get<HitRow>('SELECT * FROM kamo_hitcard WHERE code = ?', c);
  if (!row) return null;
  const en = row.lang === 'en';
  if (row.race.startsWith(PICK_KEY_HEAD)) {
    const pc = await pickHitOf(ctx, salt, row.player_id, row.race.slice(PICK_KEY_HEAD.length), en);
    if (!pc) return null;
    pc.title = await pickedTitle(ctx, row.player_id, en);
    return { code: row.code, playerId: row.player_id, card: pc };
  }
  const parsed = parseKey(row.race);
  if (!parsed) return null;
  const card = await hitOf(ctx, salt, row.player_id, row.date, parsed.race, parsed.kind, en);
  if (!card) return null;
  card.title = await pickedTitle(ctx, row.player_id, en);
  return { code: row.code, playerId: row.player_id, card };
}
