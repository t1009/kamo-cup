/**
 * 出走表のカモの印と持ち主・今日の強敵（決まりの版20。D399）の見せ方。「本命」の札は、強敵が一番人気のときだけ（D407）。
 * 昨日のカモ（D466）の札と、走ったあとの勝ち負けも。
 */
import { tableGap } from '../../core/duckclock.ts';
import type { FieldMarks } from '../../core/duckfavorite.ts';
import { classIndex, type DuckRecord, type Entrant, type RaceResult, type Stage } from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { shownName } from './name-en.ts';
import { raceOf } from './tomorrow-view.ts';
import { placed } from './trx-words.ts';

/** 名前の横の札1つ（on でなければ空）。 */
const tag = (on: boolean | undefined, color: string, data: string, label: string): string => (on ? `<span class="tag ${color}" ${data}>${label}</span>` : '');

/** 先着したことの1行。 */
const newsLine = (text: string): string => `<div class="dot rival-win">${text}</div>`;

/** カモの名前を並べる。 */
const nameList = (list: readonly Entrant[]): string => esc(list.map((x) => x.name).join('・'));

/** カモの名前の横の札（本命・昨日のカモ・リスナー・配信者）。top は、オッズがいちばん低い（◎）か。オッズの出ていないところでは、本命の札は出さない。 */
export const markTags = (x: FieldMarks, top = false): string =>
  tag(x.favorite && top, 'red', 'data-favorite', tr('本命')) +
  tag(Boolean(x.yesterday), 'yellow', 'data-yesterday-tag', tr('昨日のカモ')) +
  tag(x.listener, 'yellow', 'data-listener', tr('リスナー')) +
  tag(x.streamer, 'yellow', 'data-streamer', tr('配信者'));

/** 持ち主の1行。 */
export function ownerText(x: FieldMarks & { isPlayer?: boolean; owner?: string }): string {
  if (x.isPlayer) return tr('あなたのカモ');
  if (x.own) return tr('あなたが育てたカモ');
  return x.owner ? `${esc(x.owner)}${tr('さんのカモ')}` : tr('CPU のカモ');
}

/** サーバーから届いた、今日の強敵（卵の日と名前）。札を描きなおしても残す。 */
let known: { date: string; names: string[] } = { date: '', names: [] };

/** 札に出す文（名前がまだ分からない・G1 を勝ったカモがまだいない日は、名前なし）。 */
const favoriteText = (date: string): string =>
  known.date === date && known.names.length > 0
    ? tr('強敵：{names}', { names: known.names.map((name) => shownName(name)).join('・') })
    : tr('今日の強敵が出る');

/** 札に出す「今日の強敵」の1行（G1 の札だけ）。 */
export const favoriteSlot = (date: string): string => `<span class="pc-fav" data-favorites>${esc(favoriteText(date))}</span>`;

/** 今日の強敵を聞いて、札に名前を入れる（つながらなければ、名前なしのまま）。 */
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
  if (beaten.length > 0) return newsLine(tr('{names} に先着！ のちに G1 を勝つ器だった', { names: nameList(beaten) }));
  return stars.length > 0 ? `<div class="small" data-star>${tr('{names}は、のちに G1 を勝つ器だった', { names: nameList(stars) })}</div>` : '';
}

/** 走ったあとの、強敵との勝ち負け（いなければ空。昨日のカモが強敵の日は、yesterdayNews が言う）。won は、そのどれか（のちの G1 級もふくむ）に勝ったか。 */
export function fieldNews(field: readonly Entrant[], order: readonly number[], me: number): { html: string; won: boolean } {
  if (me === -1) return { html: '', won: false };
  // 自分よりあとにゴールしたカモ
  const behind = new Set(order.slice(order.indexOf(me) + 1).map((k) => field[k]!));
  const favorites = field.filter((x) => x.favorite && !x.yesterday);
  const beaten = favorites.filter((x) => behind.has(x));
  let html = '';
  if (beaten.length > 0) html += newsLine(tr('強敵 {names} に先着！', { names: nameList(beaten) }));
  else if (favorites.length > 0) {
    // 強敵が1着でない日もあるので、着順もいっしょに言う（D460）
    const told = favorites.map((x) => tr('{name}（{n}着）', { name: x.name, n: placed(order.indexOf(field.indexOf(x)) + 1) }));
    html += `<div class="small">${tr('強敵 {names} には、とどかなかった', { names: esc(told.join('・')) })}</div>`;
  }
  const stars = field.filter((x) => x.star);
  html += starNews(stars, behind);
  return { html, won: [...favorites, ...stars].some((x) => behind.has(x)) };
}

/** 走ったレースのクラスと、走ったあとのクラス（引退したら retired）。 */
interface RaceStage {
  stage: Stage;
  after: Stage;
}

/** 昨日のカモにとどかなかったときの欄。また同じクラスで走るなら、また出てくることも言う。 */
function missedHtml(name: string, gap: number, { stage, after }: RaceStage): string {
  const seconds = gap.toFixed(1);
  const head = seconds === '0.0' ? tr('昨日の {name} と、同じタイムだった', { name }) : tr('昨日の {name} まで、あと {n}秒', { name, n: seconds });
  const again =
    classIndex(after) === classIndex(stage) ? `<div class="small">${tr('次の{race}にも、また出てくる', { race: raceOf(classIndex(stage)) })}</div>` : '';
  return `<div class="waza-new" data-yesterday-news><span class="dot">${head}</span>${again}</div>`;
}

/** 走ったあとの、昨日のカモとの勝ち負け（いないレース・引退したレースでとどかなかったときは空）。 */
function yesterdayNews(field: readonly Entrant[], { order, table }: RaceResult, me: number, race: RaceStage): { html: string; won: boolean } {
  const rival = field.findIndex((x) => x.yesterday);
  if (rival === -1 || me === -1) return { html: '', won: false };
  const name = esc(shownName(field[rival]!.name));
  if (order.indexOf(me) < order.indexOf(rival))
    return { html: `<div class="dot rival-win" data-yesterday-news>${tr('昨日の {name} をこえた！', { name })}</div>`, won: true };
  return { html: race.after === 'retired' ? '' : missedHtml(name, tableGap(table[me]!, table[rival]!), race), won: false };
}

/** 走ったあとの、昨日のカモ（top。いちばん上に出す）と、今日の強敵（html）との勝ち負け。引退したレースでは、勝ったときだけ言う。 */
export function raceNews(field: readonly Entrant[], result: RaceResult, me: number, race: RaceStage): { top: string; html: string; won: boolean } {
  const past = yesterdayNews(field, result, me, race);
  const strong = fieldNews(field, result.order, me);
  return { top: past.html, html: race.after === 'retired' && !strong.won ? '' : strong.html, won: past.won || strong.won };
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
