/**
 * みんなの引退したカモの画面（D329・D426）: 新しい順の引退カードと、賞金ランキング。main.ts の retiredScreen が使う。
 */
import { cardImagePath } from '../../core/cardimage.ts';
import { rankWords, type RankFacts } from '../../core/duckrank.ts';
import { COLORS, esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { duckSvg } from './look.ts';
import { trx } from './trx.ts';

/** 並べ方: 新しい順・賞金の多い順。 */
export type RetiredOrder = 'recent' | 'prize';

/** 並べ方ごとの、画面の題。 */
export const RETIRED_TITLE: Record<RetiredOrder, string> = { recent: '最近引退したカモ', prize: '賞金ランキング' };
/** 並べ方ごとの、案内の1行。 */
export const RETIRED_GUIDE: Record<RetiredOrder, string> = {
  recent: 'みんなの引退カード（新しい順）。押すと大きく見られます',
  prize: 'かせいだ賞金の多い順（引退したカモ）。押すと引退カードが見られます',
};
/** 切りかえのボタンの名前。 */
const ORDER_LABEL: Record<RetiredOrder, string> = { recent: '新しい順', prize: '賞金ランキング' };
/** 1羽もいないときの1行。 */
const EMPTY: Record<RetiredOrder, string> = { recent: 'まだ引退カードがありません', prize: 'まだ賞金をかせいだカモがいません' };
/** ランキングのカモの絵の倍率。 */
const DUCK_SCALE = 2;

/** 引退したカモ1羽の、どちらの並びにもあるもの。 */
interface RetiredDuck {
  id: number;
  name: string;
  head: string;
  owner: string;
}
/** 最近引退したカモ（サーバーの /api/kamo/runs/recent）。 */
export interface RecentRun extends RetiredDuck {
  /** 順位の言葉の材料（D342。ゴーストとの比べは rankWords が出さない）。 */
  rank: RankFacts | null;
}
/** 賞金ランキングのカモ（サーバーの /api/kamo/runs/prize）。 */
export interface PrizeRun extends RetiredDuck {
  rank: number;
  look: number;
  prize: number;
  mine: boolean;
}

/** サーバーから届いた値が、引退したカモか（どちらの並びにもあるものの、形だけ確かめる）。 */
function isRetired(x: unknown): x is RetiredDuck & Record<string, unknown> {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return typeof o.id === 'number' && ['name', 'head', 'owner'].every((k) => typeof o[k] === 'string');
}
/** 最近引退したカモの形か。 */
const isRecentRun = (x: unknown): x is RecentRun => isRetired(x) && typeof x.rank === 'object';
/** 賞金ランキングのカモの形か。 */
const isPrizeRun = (x: unknown): x is PrizeRun => isRetired(x) && ['rank', 'look', 'prize'].every((k) => typeof x[k] === 'number');

/** 順位の言葉（「・7人中 2位」。本物のプレイヤーと比べたときだけ。D342）。 */
function rankText({ rank }: RecentRun): string {
  const words = rank ? rankWords(rank, lang === 'en') : null;
  return words ? `・${esc(words.short)}` : '';
}

/** 新しい順の1羽: 引退カードの絵と、名前の行。 */
const recentHtml = (r: RecentRun): string =>
  `<a class="my-card recent-card" href="/k/${String(r.id)}"><img class="card-png" src="${cardImagePath(r.id)}" alt="${esc(r.name)}${tr('の引退カード')}" width="1200" height="630" loading="lazy"><span class="small"><b>${esc(r.name)}</b>　${esc(r.owner)}${tr('さんのカモ')}・${esc(trx(r.head))}${rankText(r)}</span></a>`;

/** 賞金ランキングの1羽: 順位・絵・名前と見出し・賞金。 */
export function prizeHtml(r: PrizeRun): string {
  const owner = r.mine ? tr('あなたのカモ') : esc(r.owner);
  return `<a class="hall-row prize-row${r.mine ? ' mine' : ''}" href="/k/${String(r.id)}"><span class="hall-rank dot r${String(r.rank)}">${String(r.rank)}</span><span class="px">${duckSvg(r.look, 0, r.rank === 1 ? 'joy' : 'run1', COLORS, DUCK_SCALE)}</span><span><b>${esc(r.name)}</b><span class="prize-head">${esc(trx(r.head))}</span><span class="owner">${owner}</span></span><span class="prize-pt dot">${r.prize.toLocaleString()} pt</span></a>`;
}

/** サーバーから、その並びの一覧を読む（つながらなければ空）。 */
async function load(order: RetiredOrder): Promise<unknown[]> {
  try {
    const response = await fetch(`/api/kamo/runs/${order}`, { credentials: 'same-origin' });
    const body = response.ok ? ((await response.json()) as { runs?: unknown }) : {};
    return Array.isArray(body.runs) ? (body.runs as unknown[]) : [];
  } catch {
    return [];
  }
}

/** 切りかえのボタンと、その並びの一覧（HTML）。 */
export async function retiredHtml(order: RetiredOrder): Promise<string> {
  const runs = await load(order);
  const rows = order === 'prize' ? runs.filter(isPrizeRun).map((r) => prizeHtml(r)) : runs.filter(isRecentRun).map((r) => recentHtml(r));
  const list = order === 'prize' ? `<section class="hall prize-list">${rows.join('')}</section>` : rows.join('');
  const buttons = (['recent', 'prize'] as const).map(
    (x) => `<button class="chip" data-order="${x}" aria-pressed="${String(x === order)}">${tr(ORDER_LABEL[x])}</button>`,
  );
  const empty = `<section class="frame small center">${tr(EMPTY[order])}</section>`;
  return `<div class="train order-row">${buttons.join('')}</div>${rows.length > 0 ? list : empty}`;
}
