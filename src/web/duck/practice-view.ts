/**
 * 調教の突発の出来事（コツの日・併せ鴨。D388）の見せ方: 出走前の知らせとボタン・調教のあとのひとこと・結果のひとこと。
 * 決まり（いつ起きるか・どれだけ伸びるか）は src/core/duckpractice.ts。
 */
import { LOOK_TOTAL } from '../../core/duckalbum.ts';
import { duckNamesFor } from '../../core/ducknames.ts';
import { runsTrained } from '../../core/duckauto.ts';
import type { Fit } from '../../core/duckmemo.ts';
import { PRACTICE, type Practice } from '../../core/duckpractice.ts';
import { SECTIONS, SECTION_LABEL, TRAINING_LABEL, growPercent, type RaceOption, type Section, type Training } from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** 併せ鴨の先輩のカモの、見た目の番号と名前。 */
interface Mate {
  look: number;
  name: string;
}

/** 併せ鴨の先輩のカモ（併せ鴨でなければ null）。date は卵の日（名前の表を決める）。 */
export function mateOf(p: Practice | null, date: string): Mate | null {
  if (p?.kind !== 'awase') return null;
  const names = duckNamesFor(date);
  return { look: Math.floor(p.pick * LOOK_TOTAL), name: names[Math.floor(p.pick * names.length)] ?? '' };
}

/** 出来事で大きく伸びる調教（コツの日は1つ、併せ鴨は3つ）。 */
const trainingsOf = (p: Practice): readonly Section[] => (p.kind === 'kotsu' ? [p.section] : SECTIONS);

/** 出走前のレースの札と、おまかせが見る、札ごとの合いそうの印。 */
export interface Cards {
  options: readonly RaceOption[];
  marks: readonly (Fit['mark'] | null)[];
}

/** 調教を押すと、その区間があるコースで走ること（D393。どのボタンでも、おまかせがそのコースを選ぶときだけ）。 */
function courseLine(p: Practice, cards: Cards): string {
  if (!trainingsOf(p).every((s) => runsTrained(cards.options, cards.marks, s))) return '';
  const text = p.kind === 'kotsu' ? tr('{s}があるコースで走ります', { s: tr(SECTION_LABEL[p.section]) }) : tr('鍛えた区間があるコースで走ります');
  return `<div class="small center" data-practice-course>${text}</div>`;
}

/** 調教をして、そのまま出走するボタン。 */
function practiceButtons(p: Practice): string {
  const label = (s: Section): string => (p.kind === 'kotsu' ? tr('{t}をして出走', { t: tr(TRAINING_LABEL[s]) }) : tr(TRAINING_LABEL[s]));
  const buttons = trainingsOf(p).map((s) => `<button type="button" class="btn yellow dot" data-practice="${s}">${label(s)}</button>`);
  return `<div class="btns" data-practice-btns>${buttons.join('')}</div>`;
}

/** 出走前の知らせ。buttons は、その調教でそのまま出走するボタンを出すか（かんたんな出走前だけ）。cards はレースの札。 */
export function practiceHtml(p: Practice, duck: { name: string; svg: string }, mate: Mate | null, buttons: boolean, cards: Cards): string {
  const kotsu = p.kind === 'kotsu';
  const title = kotsu ? tr('{s}のコツをつかみそう！', { s: tr(SECTION_LABEL[p.section]) }) : tr('併せ鴨！ 先輩の{name}が来た', { name: esc(mate?.name ?? '') });
  const text = kotsu
    ? tr('{name}は{s}が苦手。でも、いま{t}をすると、{s}の伸びが {x}', {
        name: esc(duck.name),
        s: tr(SECTION_LABEL[p.section]),
        t: tr(TRAINING_LABEL[p.section]),
        x: growPercent(PRACTICE.kotsuGrow),
      })
    : tr('並んで練習すると、どの区間でも伸びが {x}。どこを伸ばす？', { x: growPercent(PRACTICE.awaseGrow) });
  return `<section class="frame practice" data-practice-event="${p.kind}"><span class="tag yellow dot">${tr('チャンス')}</span>
    <div class="practice-row">${duck.svg}<div><b class="dot">${title}</b><div class="small">${text}</div></div></div>
    ${buttons ? practiceButtons(p) + courseLine(p, cards) : ''}</section>`;
}

/** 調教の札の印（コツの日の調教だけ。併せ鴨はどの区間も同じなので、「効く」「あきる」が見えるように印をつけず、「伸」の矢印だけで見せる）。 */
export function practiceTag(p: Practice | null, t: Training): string {
  return p?.kind === 'kotsu' && p.section === t ? tr('コツ') : '';
}

/** 出来事で大きく伸びる調教の、「伸」の矢印の数。 */
const EVENT_MARKS = 3;
/** 調教の札の「伸」の矢印の数（ふつうは1つ）。 */
export const growMarks = (p: Practice | null, t: Training): number => (p && (trainingsOf(p) as readonly Training[]).includes(t) ? EVENT_MARKS : 1);

/** 調教のあとのひとこと（出来事が効いた調教だけ。ほかの調教なら、ふつうのひとこと）。 */
export function practiceFeel(p: Practice | null, s: Section, mate: Mate | null): string {
  if (!p || !trainingsOf(p).includes(s)) return `${tr(SECTION_LABEL[s])}${tr('が少し身についた')}`;
  return p.kind === 'kotsu'
    ? tr('コツをつかんだ！ {s}の伸び {x}', { s: tr(SECTION_LABEL[s]), x: growPercent(PRACTICE.kotsuGrow) })
    : tr('{name}と競り合って、{s}の伸び {x}', { name: esc(mate?.name ?? ''), s: tr(SECTION_LABEL[s]), x: growPercent(PRACTICE.awaseGrow) });
}

/** 結果のひとこと: 会心の調教（D294）・コツの日・併せ鴨。どれでもなければ空。 */
export function growthNews(last: { training: Training; boost?: true; practice?: Practice['kind'] } | undefined): string {
  if (!last?.boost && !last?.practice) return '';
  const t = tr(TRAINING_LABEL[last.training]);
  const s = last.training in SECTION_LABEL ? tr(SECTION_LABEL[last.training as Section]) : '';
  const news: Record<Practice['kind'] | 'boost', [string, string]> = {
    boost: [tr('会心の調教！'), tr('{t}で、いつもよりぐんと伸びた', { t })],
    kotsu: [tr('苦手が一気に上達！'), tr('コツをつかんで、{s}がぐんと伸びた', { s })],
    awase: [tr('併せ鴨の成果！'), tr('先輩と競り合って、{s}がぐんと伸びた', { s })],
  };
  const [title, text] = news[last.practice ?? 'boost'];
  return `<div class="waza-new" data-boost><span class="dot">${title}</span><div class="small">${text}</div></div>`;
}
