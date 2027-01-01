/**
 * 人気薄で G1 を勝ったこと（D453。辛口レビューの「16.0倍で勝ったのに、結果も引退カードも触れない」）。
 * 予想オッズは画面のほうで計算していて（1回に数百ミリ秒かかるので、サーバーでは計算しない）、記録には残らない。
 * 引退の画面でも言えるように、この端末に1羽分だけ覚えておく。覚えていなければ、これまでどおりの言い方にする。
 */
import type { Career, RaceRecord } from '../../core/duckrace.ts';
import type { KamoCardData } from '../../pixel/kamo-card.ts';
import { t as tr } from './i18n.ts';
import { recall, remember } from './store.ts';

/** 端末に覚えるときの鍵。 */
const UPSET_KEY = 'kamo_upset';
/** 人気薄と言う、予想オッズの下限（倍。10羽の G1 では 16.0倍がいちばん上で、10倍は、勝つ見こみが6%ほど）。 */
const OUTSIDER_ODDS = 10;
/** G1 の名前（最後の1戦は、KAMO DERBY・KAMO CUP の名前で言う）。 */
const G1 = 'G1';

/** 人気薄での勝ち。 */
export interface Upset {
  /** 予想オッズ（倍）。 */
  odds: number;
  /** レースの呼び名（「G1」「KAMO CUP」）。 */
  race: string;
}
/** どのカモか。 */
type DuckId = Pick<Career, 'date' | 'eggNo'>;

/** そのレースが、人気薄での G1 の勝ちか（final は、最後の1戦なら、その名前）。ちがえば null。 */
export const upsetOf = ({ stage, place }: Pick<RaceRecord, 'stage' | 'place'>, odds: number | null, final: string | null): Upset | null =>
  stage === 'kessho' && place === 1 && odds !== null && odds >= OUTSIDER_ODDS ? { odds, race: final ?? G1 } : null;

/** 「16.0倍の人気薄で G1 を勝った！」。 */
export const upsetText = ({ odds, race }: Upset): string => tr('{n}倍の人気薄で {r} を勝った！', { n: odds.toFixed(1), r: race });

/** 引退カードの成績の札の字（「16.0倍で G1 優勝」）。成績 head（日本語）が、その勝ちでなければ null。 */
export const upsetHead = (upset: Upset | null, head: string): string | null =>
  upset && head === `${upset.race} 優勝` ? tr('{n}倍で {r} 優勝', { n: upset.odds.toFixed(1), r: upset.race }) : null;

/** 「16.0倍の人気薄で G1 を勝った！」。race があれば、そのレースの勝ちのときだけ（ちがえば null）。 */
export const upsetWhen = (upset: Upset | null, race?: string): string | null =>
  upset && (race === undefined || race === upset.race) ? upsetText(upset) : null;

/** 結果の画面の知らせ（HTML）。 */
const upsetHtml = (upset: Upset): string =>
  `<div class="waza-new" data-upset><span class="dot">${tr('大金星！')}</span><div class="small"><b>${upsetText(upset)}</b></div></div>`;

/** カモの見分け。 */
const idOf = ({ date, eggNo }: DuckId): string => `${date}:${String(eggNo)}`;

/** 覚えた文 saved から、そのカモの人気薄での勝ちを読む（ほかのカモの分・こわれた記録は null）。 */
export function parseUpset(saved: string | null, duck: DuckId): Upset | null {
  try {
    const { duck: id, odds, race } = JSON.parse(saved ?? '{}') as Record<string, unknown>;
    return id === idOf(duck) && typeof odds === 'number' && typeof race === 'string' ? { odds, race } : null;
  } catch {
    return null;
  }
}

/** 端末に覚える文: 前に覚えた分 saved とくらべて、最後の1戦の勝ち、同じなら倍率の高いほうを残す。 */
export function keepUpset(duck: DuckId, upset: Upset, saved: string | null): string {
  const before = parseUpset(saved, duck);
  const better = before === null || (upset.race === before.race ? upset.odds > before.odds : before.race === G1);
  return JSON.stringify({ duck: idOf(duck), ...(better ? upset : before) });
}

/** 走り終わったレース rec が人気薄での G1 の勝ちなら、端末に覚えて、結果の画面の知らせ（HTML）を返す（ちがえば空）。title は、そのレースの名前。 */
export function noteUpset(duck: DuckId, rec: RaceRecord | null | undefined, odds: number | null | undefined, title: string): string {
  if (!rec) return '';
  const upset = upsetOf(rec, odds ?? null, rec.cup === undefined ? null : title);
  if (!upset) return '';
  remember(UPSET_KEY, keepUpset(duck, upset, recall(UPSET_KEY)));
  return upsetHtml(upset);
}

/** そのカモの、この端末に覚えている人気薄での勝ち（なければ null）。 */
export const recalled = (duck: DuckId): Upset | null => parseUpset(recall(UPSET_KEY), duck);

/** そのカモが人気薄で勝っていれば、その文（この端末で走らせたときだけ。race があれば、そのレースの勝ちだけ。なければ null）。 */
export const upsetSaid = (duck: DuckId, race?: string): string | null => upsetWhen(recalled(duck), race);

/** 引退カードに渡す、成績の札の字（倍率をつけるときだけ）。 */
export function upsetPlaque(duck: DuckId, head: string): Pick<KamoCardData, 'plaque'> {
  const plaque = upsetHead(recalled(duck), head);
  return plaque ? { plaque } : {};
}
