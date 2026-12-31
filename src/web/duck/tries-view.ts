/**
 * G1 に挑めるのは1羽で3回まで（決まりの版34。D455。決まりは src/core/ducktries.ts）の見せ方: 出走前の帯の「あと2回」と、G1 を走ったあとの1行。
 */
import { sectionOrder } from '../../core/duckcourse.ts';
import { nextG1Course } from '../../core/duckgoal.ts';
import { g1Chances, SECTION_LABEL, type Career } from '../../core/duckrace.ts';
import { G1_TRIES, g1TriesLeft } from '../../core/ducktries.ts';
import { t as tr } from './i18n.ts';

/** 残りの回数の目盛りと「あと2回」（HTML）。 */
export function triesHtml(left: number): string {
  const pips = Array.from({ length: G1_TRIES }, (_, k) => `<i${k < left ? ' class="on"' : ''}></i>`).join('');
  return `<span class="gl-tries" data-tries="${String(left)}"><span class="gl-dots" aria-hidden="true">${pips}</span><span class="dot">${tr('あと{n}回', { n: left })}</span></span>`;
}

/** G1 を走ったあとの、残りの回数と次の G1 のコース（HTML。G1 を走っていない・引退した・最後の1戦だけが残ったなら空）。 */
export function triesNews(before: Career, after: Career): string {
  const left = g1Chances(after);
  if (!left || g1TriesLeft(after) === g1TriesLeft(before) || after.stage === 'retired') return '';
  const course = sectionOrder(nextG1Course(after))
    .map((s) => tr(SECTION_LABEL[s]))
    .join(tr('・'));
  const next = left === 1 ? tr('次が最後の G1（{s}）', { s: course }) : tr('次のコースは {s}', { s: course });
  return `<span class="tries-news" data-tries-news>${tr('G1 の挑戦')} ${triesHtml(left)} <span class="nobr">${next}</span></span>`;
}
