/**
 * KAMO CUP の「どこでやめているか」を日ごとに数える（D099。宣伝のプラン P1）。
 * 画面が決まった名前の出来事を送り、サーバーは「その日にその出来事をした人の数」だけを足す（1人1日1回）。
 * 何を選んだか・どの画面を何秒見たかなどは残さない。1人1日1回を見分けるための端末の番号は、3日たったら消す。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { HTTP } from './http.ts';
import { ISO_DATE_LEN } from './time.ts';
import { PERMILLE, PERMILLE_PER_PERCENT } from './numbers.ts';
import { LIFE_KINDS, SOURCE_KINDS, VIA_KINDS } from '../core/duckcount.ts';

export { SOURCE_KINDS, VIA_KINDS, sourceOf, viaOf } from '../core/duckcount.ts';

/** 数える出来事（この順で、ひとつ前からどれだけ残ったかを見る）。 */
export const COUNT_EVENTS = [
  'open', // 画面を開いた
  'land', // シェアの着地ページを開いた
  'land_play', // 着地ページから「遊ぶ」を押した
  'hatch', // 卵を割った（遊び始めた）
  'race1', // 1レース目を走り終えた
  'race2', // 2レース目に出走した
  'retire', // 引退した（今日の卵）
  'share', // シェア・画像の保存・縦の画像・文のコピーのどれかを押した
  'final_pick', // 今夜の予想レースを予想した
  'duel_run', // 挑戦状に挑んだ（D107）
  // D270（持ち主の「だめだったら何がダメだったのかとかわかるようにしていきたい」）
  'return', // 前の日にも開いた端末が、また開いた（次の日も来た。北極星。サーバーが open から数える）
  'egg_view', // 今日の卵の画面を見た（開いた → 卵を割った のあいだ）
  'touch', // 画面に一度でもさわった（D391。さわらずに消えたのは自動の見回りの疑い。どこをさわったかは残さない）
  'egg_tap', // 卵を1回でもたたいた（D335。卵は4〜6回で割れる。たたかずに帰ったか、途中でやめたかを分ける）
  'child_egg', // 途中でやめた次の朝に、子の卵の画面から始まった（D387。この人は読み当てをしないかぎり retire に入らない）
  ...SOURCE_KINDS, // 開いたときの来た元（5つの分け方だけ）
  ...VIA_KINDS, // 開いたアドレスの ?via= のしるし（D320。投稿サイト・記事ごと）
  ...LIFE_KINDS, // 「競走ガモに生まれたら」のページ（D430。ゲームを開いた人数とは別に数える）
] as const;
/** 画面からは送れない出来事（サーバーが数える）。 */
const SERVER_ONLY: readonly CountEvent[] = ['return'];
export type CountEvent = (typeof COUNT_EVENTS)[number];

/** 来た元ごとにも数える出来事（D320。サーバーが「hatch:via_itch」のような名前で足す。画面からは送れない）。 */
const BY_SOURCE: readonly CountEvent[] = ['touch', 'hatch', 'race2', 'return'];
/** 来た元ごとの数（開いた・さわった・卵を割った・2戦目・次の日も来た）。 */
export interface SourceFunnel {
  open: number;
  touch: number;
  hatch: number;
  race2: number;
  return: number;
}

/** 1人1日1回を見分ける記録を残す日数。 */
const SEEN_KEEP_DAYS = 3;
/** 「さわった」を数えはじめた日（D391）。前の日は 0 人ではなく、数えていない。 */
const TOUCH_FROM = '2026-12-26';
/** 管理の集計で一度に見られる日数の上限 */
const REPORT_DAYS_MAX = 60;

/** 日付（YYYY-MM-DD）から n 日前。 */
function daysBefore(date: string, n: number): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - n);
  return t.toISOString().slice(0, ISO_DATE_LEN);
}

/** 出来事を1回だけ数える（同じ人の同じ日の2回目からは数えない）。数えたら true。 */
async function countOnce(ctx: GameCtx, playerId: string, date: string, name: string): Promise<boolean> {
  const res = await ctx.db.run('INSERT OR IGNORE INTO kamo_count_seen (date, name, player_id) VALUES (?, ?, ?)', date, name, playerId);
  if (res.changes === 0) return false;
  await ctx.db.run('INSERT INTO kamo_count (date, name, n) VALUES (?, ?, 1) ON CONFLICT (date, name) DO UPDATE SET n = n + 1', date, name);
  return true;
}

/**
 * データセンター（クラウド・レンタルサーバー）の回線の持ち主の名前（D283）。ブラウザのふりをした自動のプログラムは、ここから来る。
 * Workers Logs（D280）で見つけた Contabo・Hetzner・OVH・Microsoft のほか、よくある大手を入れた。家や携帯の回線の会社は入れない。
 * iPhone のプライベートリレー（Akamai・Cloudflare・Fastly から出る）や WARP（Cloudflare）を使う人は本物の人なので、その会社は入れない。
 */
const HOSTING_ORG =
  /contabo|hetzner|\bovh|microsoft|amazon|\baws\b|google(?! fiber)|digitalocean|akamai connected cloud|linode|vultr|choopa|oracle|alibaba|tencent|huawei cloud|scaleway|online s\.a\.s|leaseweb|\bm247\b|datacamp|cdn77|hostinger|ionos|netcup|kamatera|hostwinds|colocrossing|psychz|quadranet|servers\.com|zenlayer|g-core|gcore|sakura internet|gmo internet|xserver|idc frontier|kagoya|hostpapa|egihosting|techoff|hostroyale/i;

/** 回線の持ち主の名前（Cloudflare の AS の名前）が、データセンターのものか（D283）。 */
export function fromHosting(org: string): boolean {
  return HOSTING_ORG.test(org);
}

/**
 * その人がその日に開いたときの来た元（D320）。?via= のしるしがあれば、しるしを先にする。なければ、先に数えた来た元。どちらもなければ null。
 */
async function sourceOn(ctx: GameCtx, playerId: string, date: string): Promise<string | null> {
  const row = await ctx.db.get<{ name: string }>(
    `SELECT name FROM kamo_count_seen WHERE date = ? AND player_id = ? AND (substr(name, 1, 4) = 'via_' OR substr(name, 1, 4) = 'src_')
     ORDER BY substr(name, 1, 4) = 'via_' DESC, rowid LIMIT 1`,
    date,
    playerId,
  );
  return row?.name ?? null;
}

/** 来た元ごとの数に1つ足す（D320）。来た元が分からなければ足さない。 */
async function countBySource(ctx: GameCtx, playerId: string, date: string, name: CountEvent, sourceDate: string): Promise<void> {
  const src = await sourceOn(ctx, playerId, sourceDate);
  if (src) await countOnce(ctx, playerId, date, `${name}:${src}`);
}

/** 運営の端末か（D321。数えに入れない）。 */
async function isStaff(ctx: GameCtx, playerId: string): Promise<boolean> {
  return (await ctx.db.get('SELECT 1 AS x FROM kamo_staff WHERE player_id = ?', playerId)) !== undefined;
}

/** 出来事を1つ数える（同じ人の同じ日の2回目からは数えない）。データセンターの回線（D283）と運営の端末（D321）からは数えない。 */
export async function countEvent(ctx: GameCtx, playerId: string, date: string, raw: unknown, network = ''): Promise<{ ok: true }> {
  const name = raw && typeof raw === 'object' ? (raw as { name?: unknown }).name : undefined;
  if (typeof name !== 'string' || !(COUNT_EVENTS as readonly string[]).includes(name) || SERVER_ONLY.includes(name as CountEvent))
    throw new GameError('数えられない出来事です');
  if (fromHosting(network)) return { ok: true };
  if (await isStaff(ctx, playerId)) return { ok: true };
  const first = await countOnce(ctx, playerId, date, name);
  if (first && BY_SOURCE.includes(name as CountEvent)) await countBySource(ctx, playerId, date, name as CountEvent, date);
  if (first && name === 'open') {
    // その日の最初の1件のときだけ、古い見分けの記録を消す（毎回は消さない）
    await ctx.db.run('DELETE FROM kamo_count_seen WHERE date < ?', daysBefore(date, SEEN_KEEP_DAYS));
    // 前の日にも開いていれば、次の日も来た（D270。見分けの記録は3日残るので、前の日の分はある）
    const yesterday = await ctx.db.get(
      'SELECT 1 AS x FROM kamo_count_seen WHERE date = ? AND name = ? AND player_id = ?',
      daysBefore(date, 1),
      'open',
      playerId,
    );
    // 次の日も来たは、前の日に開いたときの来た元にも足す（D320）
    if (yesterday && (await countOnce(ctx, playerId, date, 'return'))) await countBySource(ctx, playerId, date, 'return', daysBefore(date, 1));
  }
  return { ok: true };
}

/** 管理の集計の1日分: 人数・ひとつ前から残った割合・来た元ごとの数（D320）。 */
export interface CountRow {
  date: string;
  counts: Record<CountEvent, number>;
  rates: Record<string, number | null>;
  bySource: Record<string, SourceFunnel>;
}

/** 1日分の行から、来た元ごとの数（開いた・さわった・卵を割った・2戦目・次の日も来た）をまとめる（D320）。 */
function sourceFunnels(rows: readonly { name: string; n: number }[]): Record<string, SourceFunnel> {
  const out: Record<string, SourceFunnel> = {};
  const at = (src: string) => (out[src] ??= { open: 0, touch: 0, hatch: 0, race2: 0, return: 0 });
  for (const r of rows) {
    const [stage, src] = r.name.split(':');
    if (src !== undefined && (BY_SOURCE as readonly string[]).includes(stage ?? '')) at(src)[stage as keyof SourceFunnel] = Number(r.n);
    else if (r.name.startsWith('via_') || r.name.startsWith('src_')) at(r.name).open = Number(r.n);
  }
  return out;
}

/** 日ごとの人数と、ひとつ前の出来事から残った割合（管理用）。 */
export async function countReport(ctx: GameCtx, today: string, days: number): Promise<CountRow[]> {
  const span = Math.max(1, Math.min(REPORT_DAYS_MAX, Math.floor(days)));
  const from = daysBefore(today, span - 1);
  // 次の日も来た割合は、前の日に開いた人数とくらべるので、1日前から読む
  const rows = await ctx.db.all<{ date: string; name: string; n: number }>(
    'SELECT date, name, n FROM kamo_count WHERE date >= ? ORDER BY date DESC',
    daysBefore(from, 1),
  );
  const openOn = (d: string) => Number(rows.find((r) => r.date === d && r.name === 'open')?.n ?? 0);
  const out: CountRow[] = [];
  for (let k = 0; k < span; k++) {
    const date = daysBefore(today, k);
    const counts = Object.fromEntries(COUNT_EVENTS.map((e) => [e, 0])) as Record<CountEvent, number>;
    for (const r of rows) if (r.date === date && r.name in counts) counts[r.name as CountEvent] = Number(r.n);
    const rate = (a: CountEvent, b: CountEvent) => (counts[a] > 0 ? Math.round((counts[b] / counts[a]) * PERMILLE) / PERMILLE_PER_PERCENT : null);
    out.push({
      date,
      counts,
      bySource: sourceFunnels(rows.filter((r) => r.date === date)),
      rates: {
        '着地→遊ぶ': rate('land', 'land_play'),
        '開いた→さわった': date < TOUCH_FROM ? null : rate('open', 'touch'),
        '開いた→卵': rate('open', 'hatch'),
        '卵→1戦目': rate('hatch', 'race1'),
        '1戦目→2戦目': rate('race1', 'race2'),
        '卵→引退': rate('hatch', 'retire'),
        '引退→シェア': rate('retire', 'share'),
        '開いた→卵の画面': rate('open', 'egg_view'),
        '卵の画面→卵': rate('egg_view', 'hatch'),
        '卵の画面→たたいた': rate('egg_view', 'egg_tap'),
        // 北極星（D270）: 前の日に開いた人のうち、今日も来た人
        次の日も来た: openOn(daysBefore(date, 1)) > 0 ? Math.round((counts.return / openOn(daysBefore(date, 1))) * PERMILLE) / PERMILLE_PER_PERCENT : null,
      },
    });
  }
  return out;
}

/** 運営の端末の番号の頭として受け付ける形（6文字以上。番号は 32文字の 16進）。 */
const STAFF_PREFIX = /^[0-9a-f]{6,32}$/;
/** 一覧に出す端末の番号の頭の長さ（番号そのものは cookie なので、全部は出さない）。 */
const STAFF_SHOW_LEN = 6;
/** だれの端末かのメモの長さの上限（字）。 */
const STAFF_NOTE_MAX = 40;
/** 当てはまる端末を探すときに読む数（2つ見つかれば、あいまいと分かる）。 */
const STAFF_MATCH_LIMIT = 2;

/** 端末の番号の頭を確かめる（形が違えば断る）。 */
function staffPrefix(raw: unknown): string {
  if (typeof raw !== 'string' || !STAFF_PREFIX.test(raw)) throw new GameError('端末の番号の頭を、6文字以上（0-9 と a-f）で入れてください');
  return raw;
}

/**
 * 運営の端末の印をつける（D321。管理用）。端末の番号の頭（6文字以上）で、最近数えた端末か、カモを走らせた端末から1つ探す。
 * 見つからない・2つ以上に当てはまるときは断る。
 */
export async function addStaff(ctx: GameCtx, rawPrefix: unknown, rawNote: unknown): Promise<{ playerId: string; note: string }> {
  const prefix = staffPrefix(rawPrefix);
  const note = typeof rawNote === 'string' ? rawNote.slice(0, STAFF_NOTE_MAX) : '';
  const like = `${prefix}%`;
  const hits = await ctx.db.all<{ player_id: string }>(
    'SELECT player_id FROM kamo_count_seen WHERE player_id LIKE ? UNION SELECT player_id FROM kamo_run WHERE player_id LIKE ? LIMIT ?',
    like,
    like,
    STAFF_MATCH_LIMIT,
  );
  const [hit] = hits;
  if (!hit) throw new GameError('その番号の端末は見つかりません', HTTP.notFound);
  if (hits.length > 1) throw new GameError('2人以上の端末に当てはまります。もっと長く入れてください', HTTP.conflict);
  await ctx.db.run('INSERT OR REPLACE INTO kamo_staff (player_id, note, created_at) VALUES (?, ?, ?)', hit.player_id, note, new Date(ctx.now()).toISOString());
  return { playerId: hit.player_id.slice(0, STAFF_SHOW_LEN), note };
}

/** 運営の端末の一覧（D321。番号は頭の6文字だけ）。 */
export async function listStaff(ctx: GameCtx): Promise<{ playerId: string; note: string }[]> {
  const rows = await ctx.db.all<{ player_id: string; note: string }>('SELECT player_id, note FROM kamo_staff ORDER BY created_at');
  return rows.map((r) => ({ playerId: r.player_id.slice(0, STAFF_SHOW_LEN), note: r.note }));
}

/** 運営の端末の印を外す（D321。番号の頭で）。 */
export async function removeStaff(ctx: GameCtx, rawPrefix: unknown): Promise<{ removed: number }> {
  const res = await ctx.db.run('DELETE FROM kamo_staff WHERE player_id LIKE ?', `${staffPrefix(rawPrefix)}%`);
  return { removed: res.changes };
}
