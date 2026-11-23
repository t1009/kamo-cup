/**
 * KAMO CUP の「どこでやめているか」を日ごとに数える（D099。宣伝のプラン P1）。
 * 画面が決まった名前の出来事を送り、サーバーは「その日にその出来事をした人の数」だけを足す（1人1日1回）。
 * 何を選んだか・どの画面を何秒見たかなどは残さない。1人1日1回を見分けるための端末の番号は、3日たったら消す。
 */
import type { GameCtx } from './ctx.ts';
import { GameError } from './ctx.ts';
import { ISO_DATE_LEN } from './time.ts';
import { PERMILLE, PERMILLE_PER_PERCENT } from './numbers.ts';
import { SOURCE_KINDS } from '../core/duckcount.ts';

export { SOURCE_KINDS, sourceOf } from '../core/duckcount.ts';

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
  ...SOURCE_KINDS, // 開いたときの来た元（5つの分け方だけ）
] as const;
/** 画面からは送れない出来事（サーバーが数える）。 */
const SERVER_ONLY: readonly CountEvent[] = ['return'];
export type CountEvent = (typeof COUNT_EVENTS)[number];

/** 1人1日1回を見分ける記録を残す日数。 */
const SEEN_KEEP_DAYS = 3;
/** 管理の集計で一度に見られる日数の上限 */
const REPORT_DAYS_MAX = 60;

/** 日付（YYYY-MM-DD）から n 日前。 */
function daysBefore(date: string, n: number): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - n);
  return t.toISOString().slice(0, ISO_DATE_LEN);
}

/** 出来事を1回だけ数える（同じ人の同じ日の2回目からは数えない）。数えたら true。 */
async function countOnce(ctx: GameCtx, playerId: string, date: string, name: CountEvent): Promise<boolean> {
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

/** 出来事を1つ数える（同じ人の同じ日の2回目からは数えない）。データセンターの回線からは数えない（D283）。 */
export async function countEvent(ctx: GameCtx, playerId: string, date: string, raw: unknown, network = ''): Promise<{ ok: true }> {
  const name = raw && typeof raw === 'object' ? (raw as { name?: unknown }).name : undefined;
  if (typeof name !== 'string' || !(COUNT_EVENTS as readonly string[]).includes(name) || SERVER_ONLY.includes(name as CountEvent))
    throw new GameError('数えられない出来事です');
  if (fromHosting(network)) return { ok: true };
  const first = await countOnce(ctx, playerId, date, name as CountEvent);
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
    if (yesterday) await countOnce(ctx, playerId, date, 'return');
  }
  return { ok: true };
}

/** 日ごとの人数と、ひとつ前の出来事から残った割合（管理用）。 */
export async function countReport(
  ctx: GameCtx,
  today: string,
  days: number,
): Promise<{ date: string; counts: Record<CountEvent, number>; rates: Record<string, number | null> }[]> {
  const span = Math.max(1, Math.min(REPORT_DAYS_MAX, Math.floor(days)));
  const from = daysBefore(today, span - 1);
  // 次の日も来た割合は、前の日に開いた人数とくらべるので、1日前から読む
  const rows = await ctx.db.all<{ date: string; name: string; n: number }>(
    'SELECT date, name, n FROM kamo_count WHERE date >= ? ORDER BY date DESC',
    daysBefore(from, 1),
  );
  const openOn = (d: string) => Number(rows.find((r) => r.date === d && r.name === 'open')?.n ?? 0);
  const out: { date: string; counts: Record<CountEvent, number>; rates: Record<string, number | null> }[] = [];
  for (let k = 0; k < span; k++) {
    const date = daysBefore(today, k);
    const counts = Object.fromEntries(COUNT_EVENTS.map((e) => [e, 0])) as Record<CountEvent, number>;
    for (const r of rows) if (r.date === date && r.name in counts) counts[r.name as CountEvent] = Number(r.n);
    const rate = (a: CountEvent, b: CountEvent) => (counts[a] > 0 ? Math.round((counts[b] / counts[a]) * PERMILLE) / PERMILLE_PER_PERCENT : null);
    out.push({
      date,
      counts,
      rates: {
        '着地→遊ぶ': rate('land', 'land_play'),
        '開いた→卵': rate('open', 'hatch'),
        '卵→1戦目': rate('hatch', 'race1'),
        '1戦目→2戦目': rate('race1', 'race2'),
        '卵→引退': rate('hatch', 'retire'),
        '引退→シェア': rate('retire', 'share'),
        '開いた→卵の画面': rate('open', 'egg_view'),
        '卵の画面→卵': rate('egg_view', 'hatch'),
        // 北極星（D270）: 前の日に開いた人のうち、今日も来た人
        次の日も来た: openOn(daysBefore(date, 1)) > 0 ? Math.round((counts.return / openOn(daysBefore(date, 1))) * PERMILLE) / PERMILLE_PER_PERCENT : null,
      },
    });
  }
  return out;
}
