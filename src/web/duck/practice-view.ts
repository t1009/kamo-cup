/**
 * 調教の突発の出来事（コツの日・併せ鴨。D388）の見せ方: 併せ鴨の先輩と、結果のひとこと。出走前の札のひとことは plan-view.ts（D397）。
 * 決まり（いつ起きるか・どれだけ伸びるか）は src/core/duckpractice.ts。
 */
import { LOOK_COUNT } from '../../core/ducklooks.ts';
import { duckNamesFor } from '../../core/ducknames.ts';
import type { Practice } from '../../core/duckpractice.ts';
import { SECTION_LABEL, TRAINING_LABEL, type Section, type Training } from '../../core/duckrace.ts';
import type { WonderMarks } from '../../core/duckwonder.ts';
import { t as tr } from './i18n.ts';
import { wonderNews } from './wonder-view.ts';

/** 併せ鴨の先輩のカモの、見た目の番号と名前。 */
export interface Mate {
  look: number;
  name: string;
}

/** 併せ鴨の先輩のカモ（併せ鴨でなければ null）。date は卵の日（名前の表を決める）。 */
export function mateOf(p: Practice | null, date: string): Mate | null {
  if (p?.kind !== 'awase') return null;
  const names = duckNamesFor(date);
  return { look: Math.floor(p.pick * LOOK_COUNT), name: names[Math.floor(p.pick * names.length)] ?? '' };
}

/** 結果のひとこと: 会心の調教（D294）・大化け・覚醒（D418）・コツの日・併せ鴨。どれでもなければ空。retired は、このレースで引退したか。 */
export function growthNews(last: (WonderMarks & { training: Training; boost?: true; practice?: Practice['kind'] }) | undefined, retired: boolean): string {
  if (!last) return '';
  const wonder = wonderNews(last, retired);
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
