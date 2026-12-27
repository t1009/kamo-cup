/**
 * 出走前の作戦の欄の、予想ペースの1行（D327。main.ts から分けた）。
 */
import { isFront, lengthTip, predictPace, FINAL_TIP, PACE_LABEL, PACE_RULES, type Course, type Entrant } from '../../core/duckrace.ts';
import { courseLength, paceLength } from '../../core/duckcourse.ts';
import { paceHint, sprintHold } from '../../core/duckpace.ts';
import { lang, t as tr } from './i18n.ts';

/** 予想ペース（前に行く作戦の数と、どの作戦が有利になりやすいか）と、コースのひとこと（版8から。版7までは空）。 */
export function paceHintHtml(field: readonly Entrant[], rules: number, course: Course): string {
  if (rules < PACE_RULES) return '';
  const paceM = paceLength(course);
  const p = predictPace(
    field.map((duck) => duck.tactic),
    paceM,
  );
  const fronts = field.filter((duck) => isFront(duck.tactic)).length;
  // コースの長さと最後の区間のひとこと（D327。持ち主の「240m だとこのペースになりがち」「最後が空だと逆転しづらい」）
  const tips = [lengthTip(paceM), FINAL_TIP[course.segments.at(-1)!.kind]].filter(Boolean).map((x) => tr(x));
  return `<div class="small pace-line dot" data-pace="${p}">${tr('予想ペース：{p}（前に行くカモ {n}羽）。{h}', { p: tr(PACE_LABEL[p]), n: fronts, h: tr(paceHint(p, sprintHold(rules, courseLength(course)))) })}</div><div class="small muted" data-course-tip>${tips.join(lang === 'en' ? '. ' : '。')}</div>`;
}
