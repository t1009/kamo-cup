/**
 * 結果の画面の「着順のわけ」の枠（D392）: カモの力・今日の調子・作戦とペースの3行と、まとめの1行。
 */
import {
  PACE_REVIEW,
  SECTION_LABEL,
  sectionOrder,
  TACTIC_LABEL,
  TRAINING_LABEL,
  type Course,
  type Entrant,
  type RaceResult,
  type Training,
  type Weather,
} from '../../core/duckrace.ts';
import { placeReason, type NextStep, type PlaceReason, type ReasonLevel, type ReasonRank, PLAN_TIPS } from '../../core/duckreason.ts';
import { lang, t as tr } from './i18n.ts';
import { TACTIC_PLAIN } from './tactic-words.ts';

/** 作戦がペースに合ったかの言葉。 */
const TACTIC_WORD: Record<ReasonLevel, string> = { good: '合った', mid: 'どちらでもない', bad: '合わなかった' };

/** 1行: 名前・見立て（色つき）・説明。 */
const row = (key: string, name: string, level: ReasonLevel, verdict: string, note: string): string =>
  `<div class="why-row" data-why="${key}"><dt class="dot">${name}</dt><dd><b class="dot why-${level}">${verdict}</b><span class="small">${note}</span></dd></div>`;

/** 上から何番目か。 */
const rankWord = (x: ReasonRank): string => tr('{n}番目', { n: x.rank });

/** 次の一手の文（区間・調教の名前を入れる）。planned は、3枚の札の日か（D397）。 */
const stepText = (x: NextStep, planned: boolean): string => {
  const text = (planned ? PLAN_TIPS[x.text] : undefined) ?? x.text;
  return x.section ? tr(text, { s: tr(SECTION_LABEL[x.section]), t: tr(TRAINING_LABEL[x.section]), n: x.rank ?? '' }) : tr(text);
};

/** 着順のわけの枠（HTML）。place は「4着」。引退したカモには、次のレースへのひとことを出さない。 */
export function placeReasonHtml(r: PlaceReason, course: Course, view: { place: string; retired: boolean; planned?: boolean }): string {
  const stop = lang === 'en' ? '. ' : '。';
  const sections = sectionOrder(course)
    .map((s) => tr(SECTION_LABEL[s]))
    .join(lang === 'en' ? ' + ' : '・');
  const tactic = [tr('{t}（{w}）で走った', { t: tr(TACTIC_LABEL[r.ran]), w: tr(TACTIC_PLAIN[r.ran]) }), tr(PACE_REVIEW[r.pace]), r.stamina && tr(r.stamina)];
  const tip = r.tip && !view.retired ? `<div class="why-tip" data-why-tip>${stepText(r.tip, view.planned ?? false)}</div>` : '';
  return `<section class="frame why" data-reason><h2>${tr('{p}のわけ', { p: view.place })} <span class="small muted">${tr('{n}羽の中で', { n: r.size })}</span></h2>
    <dl>${row('power', tr('カモの力'), r.power.level, rankWord(r.power), tr('このコース（{s}）での速さ', { s: sections }))}
    ${row('form', tr('今日の調子'), r.form.level, rankWord(r.form), tr('やる気・エサ・天気と、毎回変わる運'))}
    ${row('tactic', tr('作戦とペース'), r.tactic, tr(TACTIC_WORD[r.tactic]), tactic.filter(Boolean).join(stop))}</dl>
    <div class="why-sum" data-why-sum>${tr(r.fact)}${tip}</div></section>`;
}

/** 走ったレースの、着順のわけの枠（HTML）。ペースのないレース（版7まで）は空。 */
export function reasonBox(
  field: readonly Entrant[],
  result: RaceResult,
  me: number,
  course: Course,
  weather: Weather,
  training: Training | null,
  view: { place: string; retired: boolean; planned?: boolean },
): string {
  if (!result.pace) return '';
  return placeReasonHtml(placeReason(field, result, me, course, weather, training), course, view);
}
