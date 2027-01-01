/**
 * 引退カードの画面に出す絵（D460）: スマホの幅では縦のカードを出す。横のカードは、320〜390px に縮めると字がつぶれて読めなかった（辛口レビュー）。
 * 送る・保存する絵は、これまでどおり横（動くカード）と縦の両方。
 */
import type { KamoCardData } from '../../pixel/kamo-card.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** 縦のカードを出す、画面の幅（px まで）。 */
const PHONE_MAX = 480;
/** 絵の大きさ（画素）: 横のカードと、縦のカード。 */
const SIZE = { wide: { width: 1200, height: 630 }, tall: { width: 1080, height: 1920 } } as const;
/** この画面では、縦のカードを出すか。 */
export const showsTall = (): boolean => globalThis.matchMedia(`(width <= ${String(PHONE_MAX)}px)`).matches;

/** 縦のカードの絵（PNG）。 */
export async function tallCard(data: KamoCardData, colors: Record<string, string>): Promise<Blob> {
  const [{ renderKamoCardTall }, { encodePng }] = await Promise.all([import('../../pixel/kamo-card.ts'), import('../../pixel/raster.ts')]);
  return new Blob([await encodePng(renderKamoCardTall(data), colors)], { type: 'image/png' });
}

/** カードの絵（HTML。押すと原寸でひらく）。 */
export function cardHtml(url: string, name: string, isTall: boolean): string {
  const { width, height } = isTall ? SIZE.tall : SIZE.wide;
  const image = `<img class="card-png${isTall ? ' tall' : ''}" data-card-img src="${url}" alt="${esc(name)}${tr('の引退カード')}" width="${String(width)}" height="${String(height)}">`;
  return `<a data-card-link href="${url}" target="_blank" rel="noopener" title="${tr('原寸で開く')}">${image}</a>`;
}
