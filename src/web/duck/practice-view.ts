/**
 * 調教の突発の出来事（コツの日・併せ鴨。D388）の見せ方: 結果のひとこと。併せ鴨の先輩は mate.ts、出走前の札のひとことは plan-view.ts（D397）。
 * 決まり（いつ起きるか・どれだけ伸びるか）は src/core/duckpractice.ts。
 */
import type { Practice } from '../../core/duckpractice.ts';
import { SIDE_RULES } from '../../core/duckrules.ts';
import { SECTION_LABEL, TRAINING_LABEL, type RaceRecord, type Section } from '../../core/duckrace.ts';
import { t as tr } from './i18n.ts';
import { luckNews } from './luck-view.ts';
import { wonderNews } from './wonder-view.ts';

/** 結果のひとこと: 会心の調教（D294）・大化け・覚醒（D418）・コツの日・併せ鴨。どれでもなければ空。retired は、このレースで引退したか、grown は、この1戦で区間ごとに上がった分。 */
export function growthNews(
  last: Pick<RaceRecord, 'awake' | 'bake' | 'lucky' | 'training' | 'boost' | 'practice' | 'place' | 'firstRank'> | undefined,
  retired: boolean,
  rules: number,
  grown: Record<Section, number>,
): string {
  if (!last) return '';
  const wonder = rules >= SIDE_RULES ? wonderNews({ ...last, bake: undefined }, retired, grown) + luckNews(last, retired) : wonderNews(last, retired, grown);
  if (!last.boost && !last.practice) return wonder;
  const t = tr(TRAINING_LABEL[last.training]);
  const s = last.training in SECTION_LABEL ? tr(SECTION_LABEL[last.training as Section]) : '';
  const news: Record<Practice['kind'] | 'boost', [string, string]> = {
    boost: [tr('会心の調教！'), tr('{t}で、いつもよりぐんと伸びた', { t })],
    kotsu: [tr('苦手が一気に上達！'), tr('コツをつかんで、{s}がぐんと伸びた', { s })],
    awase: [tr('併せ鴨の成果！'), tr('先輩と競り合って、{s}がぐんと伸びた', { s })],
  };
  const [title, text] = news[last.practice ?? 'boost'];
  return `${wonder}<div class="waza-new" data-boost><span class="dot">${title}</span><div class="small">${text}</div></div>`;
}
