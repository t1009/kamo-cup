/**
 * 出走表のカモの印と持ち主・今日の本命（決まりの版20。D399）の見せ方。
 */
import type { FieldMarks } from '../../core/duckfavorite.ts';
import type { DuckRecord, Entrant } from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';

/** 名前の横の札1つ（on でなければ空）。 */
const tag = (on: boolean | undefined, color: string, data: string, label: string): string => (on ? `<span class="tag ${color}" ${data}>${label}</span>` : '');

/** 勝ち負けの1行。 */
const newsLine = (won: boolean, text: string): string => `<div class="dot nemesis-${won ? 'win' : 'lose'}">${text}</div>`;

/** カモの名前を並べる。 */
const nameList = (list: readonly Entrant[]): string => esc(list.map((x) => x.name).join('・'));

/** カモの名前の横の札（本命・宿敵・リスナー・配信者）。 */
export const markTags = (x: FieldMarks): string =>
  tag(x.favorite, 'red', 'data-favorite', tr('本命')) +
  tag(x.nemesis, 'red', '', tr('宿敵')) +
  tag(x.listener, 'yellow', 'data-listener', tr('リスナー')) +
  tag(x.streamer, 'yellow', 'data-streamer', tr('配信者'));

/** 持ち主の1行。 */
export function ownerText(x: FieldMarks & { isPlayer?: boolean; owner?: string }): string {
  if (x.isPlayer) return tr('あなたのカモ');
  if (x.own) return tr('あなたが育てたカモ');
  return x.owner ? `${esc(x.owner)}${tr('さんのカモ')}` : tr('CPU のカモ');
}

/** サーバーから届いた、今日の本命（卵の日と名前）。札を描きなおしても残す。 */
let known: { date: string; names: string[] } = { date: '', names: [] };

/** 札に出す文（名前がまだ分からない・G1 を勝ったカモがまだいない日は、名前なし）。 */
const favoriteText = (date: string): string =>
  known.date === date && known.names.length > 0 ? tr('今日の本命：{names}', { names: known.names.join('・') }) : tr('今日の本命が出る');

/** 札に出す「今日の本命」の1行（G1 の札だけ）。 */
export const favoriteSlot = (date: string): string => `<span class="pc-fav" data-favorites>${esc(favoriteText(date))}</span>`;

/** 今日の本命を聞いて、札に名前を入れる（つながらなければ、名前なしのまま）。 */
export async function showFavorites(box: ParentNode, date: string, load: () => Promise<{ date: string; names: string[] }>): Promise<void> {
  try {
    if (known.date !== date) known = await load();
  } catch {
    return;
  }
  const slot = box.querySelector('[data-favorites]');
  if (slot) slot.textContent = favoriteText(date);
}

/** のちの G1 級（D406）がいたレースのあとに、明かす1行（いなければ空）。 */
function starNews(stars: readonly Entrant[], behind: ReadonlySet<Entrant>): string {
  const beaten = stars.filter((x) => behind.has(x));
  if (beaten.length > 0) return newsLine(true, tr('{names} に先着！ のちに G1 を勝つ器だった', { names: nameList(beaten) }));
  return stars.length > 0 ? `<div class="small" data-star>${tr('{names}は、のちに G1 を勝つ器だった', { names: nameList(stars) })}</div>` : '';
}

/** 走ったあとの、宿敵・今日の本命との勝ち負け（いなければ空）。won は、そのどれか（のちの G1 級もふくむ）に勝ったか。today は「今日の本命」がいるレースか（KAMO DERBY の強い CPU は、ただの「本命」。D402）。 */
export function fieldNews(field: readonly Entrant[], order: readonly number[], me: number, today = true): { html: string; won: boolean } {
  if (me === -1) return { html: '', won: false };
  // 自分よりあとにゴールしたカモ
  const behind = new Set(order.slice(order.indexOf(me) + 1).map((k) => field[k]!));
  const nemesis = field.find((x) => x.nemesis);
  const favorites = field.filter((x) => x.favorite);
  const beaten = favorites.filter((x) => behind.has(x));
  const wonNemesis = nemesis !== undefined && behind.has(nemesis);
  let html = '';
  if (nemesis) html += newsLine(wonNemesis, wonNemesis ? tr('宿敵に勝った！') : tr('宿敵に負けた…'));
  if (beaten.length > 0) html += newsLine(true, tr(today ? '今日の本命 {names} に先着！' : '本命 {names} に先着！', { names: nameList(beaten) }));
  else if (favorites.length > 0)
    html += `<div class="small">${tr(today ? '今日の本命 {names} には、とどかなかった' : '本命 {names} には、とどかなかった', { names: nameList(favorites) })}</div>`;
  const stars = field.filter((x) => x.star);
  html += starNews(stars, behind);
  return { html, won: wonNemesis || [...favorites, ...stars].some((x) => behind.has(x)) };
}

/** 出走表の戦績の短い形（D240。「3戦1勝」。英語は「1W 3R」＝勝ち・戦数）。まだ走っていなければ「初出走」（D405）。 */
export function recShort(r: DuckRecord): string {
  if (r.runs === 0) return tr('初出走');
  return lang === 'en' ? `${r.wins}W ${r.runs}R` : `${r.runs}戦${r.wins}勝`;
}

/** 名前の下の戦績の札（出走表と、相手が見つかる場面。戦績のないカモは空）。 */
export function recTag({ record }: { record?: DuckRecord }): string {
  return record ? `<span class="rec dot" data-rec>${recShort(record)}</span>` : '';
}
