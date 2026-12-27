/**
 * 上がる・下がるの矢印のドット絵（D420。文字の「↑」「↓」のかわり。assets/sprites/ya-ue.json・ya-shita.json）。
 */
import { SPRITES } from '../../generated/art.ts';
import { spriteToSvg } from '../../pixel/svg.ts';
import { t as tr } from './i18n.ts';

/** 矢印を、まわりの字の色で描く（パレットの色のかわり）。 */
const TEXT_COLOR = { ink: 'currentColor' };

/** 矢印の倍率（12px の字の高さにそろう）。 */
const SCALE = 2;

/** 矢印（HTML）。steps の数だけ並べる（マイナスは下向き）。読み上げは「上がる」「下がる」を1回だけ。 */
export function arrowHtml(steps: number): string {
  const [id, label] = steps > 0 ? ['ya-ue', tr('上がる')] : ['ya-shita', tr('下がる')];
  const sprite = SPRITES[id];
  if (!sprite || steps === 0) return '';
  return `<span class="ya" role="img" aria-label="${label}">${spriteToSvg(sprite, TEXT_COLOR, SCALE).repeat(Math.abs(steps))}</span>`;
}
