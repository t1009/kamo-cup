/**
 * 今日の G1 の見せ方（決まりの版25。D415。決まりは src/core/duckgoal.ts）: 出走前の「今日の G1」の帯・「きたえる」の札の区間のボタン・
 * 仕上げがたまった知らせ・卵の画面と引退のあとの、今日と明日の G1。
 */
import { SECTIONS, type Course, type Section } from '../../core/duckcourse.ts';
import { g1CourseOf, POLISH, polishOf, runsIn } from '../../core/duckgoal.ts';
import type { Memo } from '../../core/duckmemo.ts';
import type { Plan } from '../../core/duckplanrules.ts';
import type { Practice } from '../../core/duckpractice.ts';
import { SECTION_LABEL, type Career } from '../../core/duckrace.ts';
import { AIM_RULES, nextDay, rulesFor, rulesOf } from '../../core/duckrules.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** コースの区間の帯（長さの割合で、陸・水・空を色分け）。marker は、レース中のいまの位置。 */
export function courseBar(c: Course, marker = false): string {
  const sections = c.segments.map((s) => `<span class="sec ${s.kind} dot" style="flex:${String(s.len)}">${tr(SECTION_LABEL[s.kind])}</span>`).join('');
  return `<div class="secbar">${sections}${marker ? '<i class="marker" data-marker></i>' : ''}</div>`;
}

/** 「伸びる」の矢印の数（出来事の日のきたえるは、さらに大きい）。 */
export const GROW_ARROWS = { usual: 1, drill: 3, chance: 5 } as const;

/** 出走前の「今日の G1」に出すもの。 */
export interface Goal {
  course: Course;
  /** 仕上げの数。 */
  polish: number;
  memo: Memo;
}
/** そのカモの「今日の G1」（版24までの卵は null）。 */
export const goalOf = (c: Career, memo: Memo): Goal | null => (rulesOf(c) < AIM_RULES ? null : { course: g1CourseOf(c.date), polish: polishOf(c), memo });

/** 突発の出来事（コツの日・併せ鴨）が、その区間の「きたえる」に効くか。 */
export const chanceAt = (event: Practice | null, s: Section): boolean => event !== null && (event.kind === 'awase' || event.section === s);

/** 帯の頭（G1 の札と見出し）。 */
const headHtml = (label: string, more: string): string =>
  `<div class="gl-head"><span class="tag grade kessho">G1</span><b class="dot">${label}</b>${more}</div>`;

/** 出走前の「今日の G1」の帯。 */
export function goalStripHtml({ course, polish }: Goal): string {
  const dots = Array.from({ length: POLISH.max }, (_, k) => `<i${k < polish ? ' class="on"' : ''}></i>`).join('');
  const count = `<span class="gl-polish"><span class="small">${tr('仕上げ')}</span><span class="gl-dots" role="img" aria-label="${String(polish)}/${String(POLISH.max)}" data-polish="${String(polish)}">${dots}</span></span>`;
  const sections = SECTIONS.filter((s) => runsIn(course, s)).map((s) => tr(SECTION_LABEL[s]));
  const note =
    polish < POLISH.max
      ? tr('{s}をきたえるたびに、G1 で速くなる（{n}回まで）', { s: sections.join(tr('か')), n: POLISH.max })
      : tr('仕上げはじゅうぶん。あとは、最後の1戦のために苦手を');
  return `<div class="goal-strip" data-goal>${headHtml(tr('今日の G1'), count)}${courseBar(course)}<span class="small">${note}</span></div>`;
}

/** 「きたえる」の札の、陸・水・空のボタン（押すと決まり）。読みメモの印・伸びの大きさ・チャンス・G1 の仕上げになるか。 */
export function aimButtonsHtml({ course, polish, memo }: Goal, event: Practice | null): string {
  const button = (s: Section): string => {
    const chance = chanceAt(event, s);
    const arrows = chance ? GROW_ARROWS.chance : GROW_ARROWS.drill;
    const tag = chance ? `<span class="tag yellow dot" data-chance="${event?.kind ?? ''}">${tr('チャンス')}</span>` : '';
    const goal = polish < POLISH.max ? `<span class="aim-g1 dot">${tr('G1 仕上げ')}</span>` : `<span class="small">${tr('仕上げずみ')}</span>`;
    return `<button type="button" class="aim" data-aim="${s}"><span class="aim-name"><b class="dot">${tr(SECTION_LABEL[s])}</b><span class="dot">${memo.sections[s].grade}</span></span><span class="dot arrows" data-grow="${String(arrows)}">${'↑'.repeat(arrows)}</span>${tag}${runsIn(course, s) ? goal : ''}</button>`;
  };
  return `<span class="small">${tr('どこをきたえる？（押すと決まり）')}</span><span class="aims">${SECTIONS.map((s) => button(s)).join('')}</span>`;
}
/** 練習のあとの「G1 の仕上げ 2/3」（この練習でたまらなければ空）。 */
export function polishNews(c: Career, plan: Plan | undefined, s: Section): string {
  const had = polishOf(c);
  const now = polishOf({ date: c.date, races: [...c.races, { plan: plan ?? 'win', training: s }] });
  const count = `${String(now)}/${String(POLISH.max)}`;
  return now > had ? `<br><span class="spark dot" data-polish-news>${tr('G1 の仕上げ {n}', { n: count })}</span>` : '';
}

/** 卵の画面の「今日の G1」と、引退のあとの「明日の G1」（today は、いまの卵の日。その日の卵が版24までなら空）。 */
export function dayGoalHtml(which: 'today' | 'tomorrow', today: string): string {
  const day = which === 'today' ? today : nextDay(today);
  if (rulesFor(day) < AIM_RULES) return '';
  const course = g1CourseOf(day);
  const name = `<span class="small">${esc(tr(course.name))}</span>`;
  return `<div class="goal-strip" data-goal-day="${which}">${headHtml(which === 'today' ? tr('今日の G1') : tr('明日の G1'), name)}${courseBar(course)}</div>`;
}
