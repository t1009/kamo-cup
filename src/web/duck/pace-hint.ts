/**
 * 出走前の作戦の欄の、予想ペースの1行（D327。main.ts から分けた）と、大逃げが残る条件の○×（D390）。
 */
import { isFront, lengthTip, predictPace, FINAL_TIP, PACE_HINT, PACE_LABEL, PACE_RULES, type Course, type Entrant } from '../../core/duckrace.ts';
import { paceLength } from '../../core/duckcourse.ts';
import { oonigeChecks } from '../../core/duckoonige.ts';
import { px } from '../ui.ts';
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
  return `<div class="small pace-line dot" data-pace="${p}">${tr('予想ペース：{p}（前に行くカモ {n}羽）。{h}', { p: tr(PACE_LABEL[p]), n: fronts, h: tr(PACE_HINT[p]) })}</div><div class="small muted" data-course-tip>${tips.join(lang === 'en' ? '. ' : '。')}</div>`;
}

/** 大逃げを選んだときの、残る条件の○×（D390。ほかの作戦のときは空）。 */
export function oonigeCheckHtml(field: readonly Entrant[], course: Course): string {
  if (field.find((duck) => duck.isPlayer)?.tactic !== 'oonige') return '';
  const rivals = field.filter((duck) => !duck.isPlayer).map((duck) => duck.tactic);
  const rows = oonigeChecks(rivals, course).map(({ ok, text, values }) => {
    const mark = px(ok ? 'mark-taiko' : 'mark-batsu', 2, { title: ok ? '○' : '×' });
    return `<li data-ok="${ok ? '1' : '0'}">${mark}<span>${tr(text, { ...values, ...(values.s ? { s: tr(values.s) } : {}) })}</span></li>`;
  });
  return `<div class="oonige-check small" data-oonige><b>${tr('大逃げが残る条件（○が多いほど残りやすい）')}</b><ul>${rows.join('')}</ul></div>`;
}
