/**
 * 今日の G1 の見せ方（決まりの版25。D415。決まりは src/core/duckgoal.ts）: 出走前の「今日の G1」の帯・「きたえる」の札の区間のボタン・
 * 仕上げがたまった知らせ・卵の画面と引退のあとの、今日と明日の G1。
 */
import { SECTIONS, type Course, type Section } from '../../core/duckcourse.ts';
import { g1CourseOf, POLISH, polishOf, runsIn } from '../../core/duckgoal.ts';
import type { Memo } from '../../core/duckmemo.ts';
import { planGrow, type Plan } from '../../core/duckplanrules.ts';
import type { Practice } from '../../core/duckpractice.ts';
import { GROW_PER_TRAINING, SECTION_LABEL, type Career } from '../../core/duckrace.ts';
import { AIM_RULES, nextDay, rulesFor, rulesOf } from '../../core/duckrules.ts';
import { esc, px } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** コースの区間の帯（長さの割合で、陸・水・空を色分け）。marker は、レース中のいまの位置。 */
export function courseBar(c: Course, marker = false): string {
  const sections = c.segments.map((s) => `<span class="sec ${s.kind} dot" style="flex:${String(s.len)}">${tr(SECTION_LABEL[s.kind])}</span>`).join('');
  return `<div class="secbar">${sections}${marker ? '<i class="marker" data-marker></i>' : ''}</div>`;
}

/** 伸びのメーターの段の数。 */
const GROW_BARS = 5;
/** 札の伸びの大きさ（メーターの段）。実際の倍率を丸める（前は、版25で小さくなった「きたえる」も3段のままで、実際より差が大きく見えた。D429）。 */
export const growLevel = (plan: Plan, chance: boolean, rules: number): number => Math.min(GROW_BARS, Math.round(planGrow(plan, chance, rules)));
/** 能力が amount だけ伸びたときの、メーターの段（ふつうの練習の1回ぶんが1段。伸びていなければ 0）。 */
export const levelOfGrowth = (amount: number): number => Math.max(0, Math.min(GROW_BARS, Math.round(amount / GROW_PER_TRAINING)));
/** 伸びのメーター（assets/sprites/nobi-〇.json。前は文字の「↑」を並べていた。D417）。 */
export const growMeter = (level: number, scale: number): string => px(`nobi-${String(level)}`, scale, { title: tr('伸びの大きさ {n}/5', { n: level }) });
/** 区間のボタンのメーターの倍率。 */
const AIM_SCALE = 2;

/** 出走前の「今日の G1」に出すもの。 */
export interface Goal {
  course: Course;
  /** 仕上げの数。 */
  polish: number;
  memo: Memo;
  /** 帯と仕上げを見せるか（はじめての1羽は、4戦目から。D417）。 */
  show: boolean;
}
/** そのカモの「今日の G1」（版24までの卵は null）。 */
export const goalOf = (c: Career, memo: Memo, show = true): Goal | null =>
  rulesOf(c) < AIM_RULES ? null : { course: g1CourseOf(c.date), polish: polishOf(c), memo, show };

/** 突発の出来事（コツの日・併せ鴨）が、その区間の「きたえる」に効くか。 */
export const chanceAt = (event: Practice | null, s: Section): boolean => event !== null && (event.kind === 'awase' || event.section === s);

/** 帯の頭（G1 の札と見出し）。 */
const headHtml = (label: string, more: string): string =>
  `<div class="gl-head"><span class="tag grade kessho">G1</span><b class="dot">${label}</b>${more}</div>`;

/** 出走前の「今日の G1」の帯（1行）。 */
export function goalStripHtml({ course, polish, show }: Goal): string {
  if (!show) return '';
  const dots = Array.from({ length: POLISH.max }, (_, k) => `<i${k < polish ? ' class="on"' : ''}></i>`).join('');
  const count = `<span class="gl-polish"><span class="small">${tr('仕上げ')}</span><span class="gl-dots" role="img" aria-label="${String(polish)}/${String(POLISH.max)}" data-polish="${String(polish)}">${dots}</span></span>`;
  return `<div class="goal-strip goal-now" data-goal>${headHtml(tr('今日の G1'), courseBar(course) + count)}</div>`;
}

/** 仕上げの説明の1行。札が画面に収まるように、札の下に出す（D441）。仕上げを始めたら、しまう（D440）。 */
export function goalNoteHtml({ course, polish, show }: Goal): string {
  if (!show || (polish > 0 && polish < POLISH.max)) return '';
  const sections = SECTIONS.filter((s) => runsIn(course, s)).map((s) => tr(SECTION_LABEL[s]));
  const note =
    polish < POLISH.max
      ? tr('{s}をきたえるたびに、G1 で速くなる（{n}回まで）', { s: sections.join(tr('か')), n: POLISH.max })
      : tr('仕上げはじゅうぶん。あとは、最後の1戦のために苦手を');
  return `<p class="small goal-note" data-goal-note>${note}</p>`;
}

/** 区間のボタンの、読みメモの印（言い切れない◎には「かも」。まだ読めない区間には何も出さない。D417）。 */
function markHtml({ grade, sure }: Memo['sections']['run']): string {
  if (grade === '？') return '';
  const maybe = grade === '◎' && !sure ? `<span class="small">${tr('かも')}</span>` : '';
  return `<span class="dot">${grade}${maybe}</span>`;
}

/** 「きたえる」の札の、陸・水・空のボタン（押すと決まり）。読みメモの印・伸びの大きさ・チャンス・G1 の仕上げになるか。 */
export function aimButtonsHtml({ course, polish, memo, show }: Goal, event: Practice | null): string {
  const button = (s: Section): string => {
    const chance = chanceAt(event, s);
    const level = growLevel('drill', chance, AIM_RULES);
    // 先輩と練習の日は3つとも同じなので、札の頭に1つだけ出す（plan-view.ts。D417）
    const tag = event?.kind === 'kotsu' && chance ? `<span class="tag yellow dot" data-chance="kotsu">${tr('チャンス')}</span>` : '';
    // 3つたまったら、上の帯の印で分かるので、ボタンには何も書かない
    const goal = show && polish < POLISH.max && runsIn(course, s) ? `<span class="aim-g1 dot">${tr('＋仕上げ')}</span>` : '';
    const mark = markHtml(memo.sections[s]);
    return `<button type="button" class="aim ${s}" data-aim="${s}"><span class="aim-name"><b class="dot">${tr(SECTION_LABEL[s])}</b>${mark}<span data-grow="${String(level)}">${growMeter(level, AIM_SCALE)}</span>${tag}${goal}</span></button>`;
  };
  return `<span class="aims" role="group" aria-label="${tr('どこをきたえる？（押すと決まり）')}">${SECTIONS.map((s) => button(s)).join('')}</span>`;
}
/** 練習のあとの「G1 の仕上げ 2/3」（この練習でたまらないか、まだ見せていなければ空）。 */
export function polishNews(goal: Goal | null, c: Career, plan: Plan | undefined, s: Section): string {
  if (!goal?.show) return '';
  const had = goal.polish;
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
