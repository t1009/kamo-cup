/**
 * 今日の G1 の見せ方（決まりの版25。D415。決まりは src/core/duckgoal.ts）: 出走前の「今日の G1」の帯・「きたえる」の札の区間のボタン・
 * 仕上げがたまった知らせ・卵の画面と引退のあとの、今日と明日の G1。
 */
import { SECTIONS, type Course, type Section } from '../../core/duckcourse.ts';
import { firstG1Course, nextG1Course, POLISH, polishOf, runsIn } from '../../core/duckgoal.ts';
import { planGrow, type Plan } from '../../core/duckplanrules.ts';
import type { Practice } from '../../core/duckpractice.ts';
import { g1Chances, GROW_PER_TRAINING, SECTION_LABEL, type Career } from '../../core/duckrace.ts';
import { AIM_RULES, nextDay, rulesFor, rulesOf, TRIES_RULES } from '../../core/duckrules.ts';
import { esc, px } from '../ui.ts';
import { t as tr } from './i18n.ts';
import { triesHtml } from './tries-view.ts';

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

/** 出走前の「今日の G1」（版34からは「最初の G1」と「G1 の挑戦」。D455）に出すもの。 */
export interface Goal {
  course: Course;
  /** 仕上げの数。 */
  polish: number;
  /** 帯と仕上げを見せるか（はじめての1羽は、4戦目から。D417）。 */
  show: boolean;
  /** G1 のコースが、その日で1つに決まっているか（版33まで）。 */
  daily: boolean;
  /** G1 に挑めるのは、あと何回か（G1 のクラスのカモだけ。回数の決まりがなければ null）。 */
  tries: number | null;
}
/** そのカモの「今日の G1」（版24までの卵は null）。 */
export function goalOf(c: Career, show = true): Goal | null {
  const rules = rulesOf(c);
  if (rules < AIM_RULES) return null;
  return { course: nextG1Course(c), polish: polishOf(c), show, daily: rules < TRIES_RULES, tries: c.stage === 'kessho' ? g1Chances(c) : null };
}

/** 突発の出来事（コツの日・併せ鴨）が、その区間の「きたえる」に効くか。 */
export const chanceAt = (event: Practice | null, s: Section): boolean => event !== null && (event.kind === 'awase' || event.section === s);

/** 帯の頭（G1 の札と見出し）。 */
const headHtml = (label: string, more: string): string =>
  `<div class="gl-head"><span class="tag grade kessho">G1</span><b class="dot">${label}</b>${more}</div>`;

/** 出走前の帯の箱。 */
const boxHtml = (label: string, more: string): string => `<div class="goal-strip goal-now" data-goal>${headHtml(label, more)}</div>`;

/** 出走前の帯（1行）。G1 のクラスに上がったら、コース（札にもある）のかわりに、挑めるのがあと何回かを出す（G1 の札が左にあるので、見出しは「挑戦」だけ。320px に収める）。引退がかかった日（show でない）も、回数だけは出す（D455）。 */
export function goalStripHtml({ course, polish, show, daily, tries }: Goal): string {
  const dots = Array.from({ length: POLISH.max }, (_, k) => `<i${k < polish ? ' class="on"' : ''}></i>`).join('');
  const count = `<span class="gl-polish"><span class="small">${tr('仕上げ')}</span><span class="gl-dots" role="img" aria-label="${String(polish)}/${String(POLISH.max)}" data-polish="${String(polish)}">${dots}</span></span>`;
  if (tries !== null) return boxHtml(tr('挑戦'), triesHtml(tries) + (show ? count : ''));
  const label = daily ? tr('今日の G1') : tr('最初の G1');
  return show ? boxHtml(label, courseBar(course) + count) : '';
}

/** 仕上げの説明の1行。札が画面に収まるように、札の下に出す（D441）。仕上げを始めたら、しまう（D440）。そろったあとも出さない（D454）。 */
export function goalNoteHtml({ course, polish, show }: Goal): string {
  if (!show || polish > 0) return '';
  const sections = SECTIONS.filter((s) => runsIn(course, s)).map((s) => tr(SECTION_LABEL[s]));
  const note = tr('{s}をきたえるたびに、G1 で速くなる（仕上げは{n}つまで）', { s: sections.join(tr('か')), n: POLISH.max });
  return `<p class="small goal-note" data-goal-note>${note}</p>`;
}

/** 「きたえる」の札の、陸・水・空のボタン（押すと決まり）。伸びの大きさとチャンスと、G1 の仕上げになる区間の「＋仕上げ」（伸びは3つとも同じなので、これがないと、どれも同じに見えた。D453）。得意・苦手は読みメモで分かる（D451）。 */
export function aimButtonsHtml(event: Practice | null, goal: Goal | null): string {
  const polishes = (s: Section): boolean => goal !== null && goal.show && goal.polish < POLISH.max && runsIn(goal.course, s);
  const polish = (s: Section): string => (polishes(s) ? `<span class="aim-polish" data-polish-aim="${s}">${tr('＋仕上げ')}</span>` : '');
  const button = (s: Section): string => {
    const chance = chanceAt(event, s);
    const level = growLevel('drill', chance, AIM_RULES);
    // 先輩と練習の日は3つとも同じなので、札の頭に1つだけ出す（plan-view.ts。D417）
    const tag = event?.kind === 'kotsu' && chance ? `<span class="tag yellow dot" data-chance="kotsu">${tr('チャンス')}</span>` : '';
    return `<button type="button" class="aim ${s}" data-aim="${s}"><span class="aim-name"><b class="dot">${tr(SECTION_LABEL[s])}</b><span data-grow="${String(level)}">${growMeter(level, AIM_SCALE)}</span>${tag}</span>${polish(s)}</button>`;
  };
  return `<span class="aims" role="group" aria-label="${tr('どこをきたえる？（押すと決まり）')}">${SECTIONS.map((s) => button(s)).join('')}</span>`;
}
/** 練習のあとの「G1 の仕上げ 2/3」（この練習でたまらないか、まだ見せていなければ空）。 */
export function polishNews(goal: Goal | null, c: Career, plan: Plan | undefined, s: Section): string {
  if (!goal?.show) return '';
  const had = goal.polish;
  const now = polishOf({ ...c, races: [...c.races, { stage: 'g2', plan: plan ?? 'win', training: s }] });
  const count = `${String(now)}/${String(POLISH.max)}`;
  return now > had ? `<br><span class="spark dot" data-polish-news>${tr('G1 の仕上げ {n}', { n: count })}</span>` : '';
}

/** 卵の画面と引退のあとの、帯の見出し（版33までは、その日の G1 がどれも同じコース）。 */
const DAY_GOAL = {
  today: { daily: '今日の G1', first: 'この卵の、最初の G1' },
  tomorrow: { daily: '明日の G1', first: '明日の0時の卵の、最初の G1' },
} as const;
/** 卵の画面の「今日の G1」と、引退のあとの「明日の G1」（today は、いまの卵の日。その日の卵が版24までなら空）。版34からは、その卵（today は eggNo 番目・tomorrow は1羽目）の最初の G1（D455）。 */
export function dayGoalHtml(which: 'today' | 'tomorrow', today: string, eggNo = 0): string {
  const day = which === 'today' ? today : nextDay(today);
  const rules = rulesFor(day);
  if (rules < AIM_RULES) return '';
  const course = firstG1Course(day, which === 'today' ? eggNo : 0);
  const name = `<span class="small">${esc(tr(course.name))}</span>`;
  return `<div class="goal-strip" data-goal-day="${which}">${headHtml(tr(DAY_GOAL[which][rules < TRIES_RULES ? 'daily' : 'first']), name)}${courseBar(course)}</div>`;
}
