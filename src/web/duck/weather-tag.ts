/**
 * 天気の札（ドット絵のアイコンと名前。main.ts から分けた。D461）。
 */
import { WEATHER_LABEL, type Weather } from '../../core/duckrace.ts';
import { px } from '../ui.ts';
import { t as tr } from './i18n.ts';

const WEATHER_ICON: Record<Weather, string> = { hare: 'taiyou', ame: 'icon-ame', kaze: 'icon-kaze' };
/** 天気の札（HTML）。 */
export const weatherTag = (w: Weather): string => `<span class="wtag ${w} dot">${px(WEATHER_ICON[w], 1)}${tr(WEATHER_LABEL[w])}</span>`;
