/**
 * 出走前の、カモのようすの1行（D363）: やる気・信頼・前の調教・続いているエサ。3枚の札の日は、「これまで」の中にたたむ（D456）。
 * 持ち主の「やる気とかある程度ステータスは見えたほうがいい」。調教のおすすめ（D362）の理由に出てくるものを、たたまずに見せる。
 * 能力（得意の強さ）と調子は、走りから読み当てるものなので出さない。
 */
import { esc, px } from '../ui.ts';
import { arrowHtml } from './arrow.ts';
import { t as tr } from './i18n.ts';
import { TRUST_MAX } from '../../core/duckmemo.ts';
import {
  DAY_OUT_PLACE,
  FOOD_LABEL,
  MOTIVATION_LABEL,
  outStreakNeed,
  outStreakOf,
  retireRisk,
  sulkOdds,
  TRAINING_LABEL,
  type Career,
  type Food,
  type Motivation,
  type Stage,
  type Training,
} from '../../core/duckrace.ts';
import { isForgiven } from '../../core/duckdare.ts';
import { GRADED_WINNER_OUT_PLACE } from '../../core/duckretire.ts';
import { tailRun } from '../../core/streak.ts';

/** やる気の印の倍率と、いちばん低い -2 を1番にする足し算（assets/sprites/yaruki-1〜5.json）。 */
const MOT_SCALE = 2;
const MOT_FIRST = 3;

/** やる気の札（5段階。やる気があるほど、焚き火の火が大きい。前は文字の「↑↑」だった。D420）。 */
export function motivationTag(m: Motivation): string {
  const fire = px(`yaruki-${String(m + MOT_FIRST)}`, MOT_SCALE);
  return `<span class="mot m${m + 2} dot"><span class="mot-fire" aria-hidden="true">${fire}</span>${tr(MOTIVATION_LABEL[m])}</span>`;
}

/** やる気が動いた印（HTML。上がったら UP!、下がったら下向きの矢印。同じなら空）。 */
export function moodMark(before: number, after: number): string {
  const [kind, mark] = after > before ? ['up', 'UP!'] : ['down', arrowHtml(-1)];
  return after === before ? '' : `<span class="mot-change ${kind} dot">${mark}</span>`;
}

/** 走ったあとのやる気と、その動き（HTML）。 */
export function moodChangeHtml(before: number, after: { m: Motivation; note: string | null }): string {
  const note = after.note ? `<div class="small mot-note">${esc(tr(after.note))}</div>` : '';
  return `<div class="mot-row">${tr('やる気')} ${motivationTag(after.m)}${moodMark(before, after.m)}</div>${note}`;
}

/** 信頼の段のハート（TRUST_MAX こ。まだのハートは灰色）。 */
export function trustHearts(trust: number): string {
  return Array.from({ length: TRUST_MAX }, (_, k) => px('heart', 2, { gray: k >= trust })).join('');
}

/** エサの札（同じエサが続いていたら、その数。次も同じだとすねそうなら印）。 */
function foodItem(foods: readonly Food[]): string {
  const food = foods.at(-1);
  if (!food) return '';
  const run = tailRun(foods, food);
  // 次も同じエサだと、すねることがある（D360 の「すねる」の札と同じ見立て）
  const sulky = sulkOdds(run) > 0;
  const attributes = sulky ? ` class="st sulky" title="${esc(tr('次も同じだと、すねるかも'))}"` : ' class="st"';
  const times = run > 1 ? ` ×${String(run)}` : '';
  return `<span${attributes}>${tr('エサ')} <b>${tr(FOOD_LABEL[food])}</b>${times}</span>`;
}

/** 出走前のようす（D363）。 */
export interface StatusState {
  motivation: Motivation;
  trust: number;
  last: Training | null;
  foods: readonly Food[];
}

/** カモのようすの1行（HTML）。やる気の札は [data-mot]、やる気の動きの説明は [data-mot-note] に入れなおせる。 */
export function statusStripHtml(s: StatusState): string {
  const items = [
    `<span class="st">${tr('やる気')} <span data-mot>${motivationTag(s.motivation)}</span></span>`,
    `<span class="st">${tr('信頼')} <span class="hearts" role="img" aria-label="${tr('信頼')} ${s.trust}/${TRUST_MAX}">${trustHearts(s.trust)}</span></span>`,
    s.last ? `<span class="st">${tr('前の調教')} <b>${tr(TRAINING_LABEL[s.last])}</b></span>` : '',
    foodItem(s.foods),
  ];
  return `<div class="status-strip" data-status>${items.join('')}</div><div class="small muted status-note" data-mot-note>${tr('やる気は、好物・休み・勝利で上がる')}</div>`;
}

/** 引退の予告の文。 */
function riskText(risk: NonNullable<ReturnType<typeof retireRisk>>): string {
  if (risk.kind === 'last') return tr('このレースが最後（走ったら引退）');
  if (risk.from === 2) return tr('勝てなければ、引退');
  if (risk.graded) return tr('重賞を勝ったカモは、{p}着以下なら、このレースで引退', { p: risk.from });
  return tr('{p}着以下なら、引退', { p: risk.from });
}

/** 結果の絵に重ねる、1着までの差（秒）。画面の 0.1秒の時計で同じなら、「あと 0.0秒」と言わない（D450）。 */
export function behindText(gap: number): string {
  const seconds = gap.toFixed(1);
  return seconds === '0.0' ? tr('1着と同じタイム') : tr('1着まで あと{n}秒', { n: seconds });
}

/** 結果の画面で先に言う、次で引退になりうること（心配がなければ空。D450。レビューの「7着でほめて、次の8着で強制引退」）。 */
export function nextRiskText(risk: ReturnType<typeof retireRisk>): string {
  if (!risk) return '';
  if (risk.kind === 'last') return tr('次が、最後のレース');
  return risk.from === 2 ? tr('次に勝てなければ、引退') : tr('次も{p}着以下なら、引退', { p: risk.from });
}

/** 4着以下を数えはじめたこと（D454。レビューの「4着で数え始めたと言わず、次で急に『次も4着以下なら、引退』」）。数えるのは、いちばん強い時期を過ぎてから。次も4着以下なら引退の日は、別の1行（nextRiskText）が言うので空。6着以下の予告の日は、ならべて言う。 */
export function outCountText(c: Career, risk: ReturnType<typeof retireRisk>): string {
  const need = outStreakNeed(c);
  const told = risk !== null && (risk.kind === 'last' || risk.from <= DAY_OUT_PLACE);
  if (told || need === 0 || outStreakOf(c) !== 1) return '';
  return tr('{p}着以下が、あと{n}回続くと引退', { p: DAY_OUT_PLACE, n: need - 1 });
}

/** 挑んで大敗したあとの1行（D458）: 6着以下の続きに数えていないこと（引退した・未勝利・挑んでいない・前の決まりの日は空）。G1 に挑める回数は減るので、「引退に関係ない」とは言わない。 */
export function daredText(before: Career, after: Career): string {
  const last = after.races.at(-1);
  const counts = before.stage !== 'maiden' && after.stage !== 'retired';
  return last && counts && isForgiven(after, last, GRADED_WINNER_OUT_PLACE) ? tr('挑んだ負けは、6着以下の続きに数えない') : '';
}

/** 結果の画面で言う、引退の数のこと: 挑んだ負けは数えていないこと（D458）・次で引退になりうること・4着以下を数えはじめたこと（空の行もある）。 */
export function outLines(before: Career, after: Career, risk: ReturnType<typeof retireRisk>): string[] {
  const last = after.races.at(-1);
  if (!last || !isForgiven(after, last, DAY_OUT_PLACE)) return [nextRiskText(risk), outCountText(after, risk)];
  // 数えていない負けのあとは、「次も」と言わない。数えはじめたことも、くり返さない
  const next = risk?.kind === 'lose' && risk.from > 2 ? tr('次に{p}着以下なら、引退', { p: risk.from }) : nextRiskText(risk);
  return [daredText(before, after), next];
}

/** 引退の予告の1行の形（HTML）。札のボタンの中にも入るので、span で書く。 */
const markLine = (text: string, name: string): string =>
  `<span class="risk-line dot" data-${name}><span class="risk-mark" aria-hidden="true">！</span><span>${text}</span></span>`;

/** 最後の1戦（KAMO DERBY・KAMO CUP）の1行: 着順にかかわらず引退になる（D444。持ち主の「KAMOCUPに出走＝引退レースとわかるようにして」）。 */
export const finalLine = (): string => markLine(tr('引退レース：勝っても負けても引退'), 'final');

/**
 * 引退の予告の1行（D238。持ち主の「引退イベントが急だよね」）。次のレースで引退になりうるときだけ、ホームと出走前の画面に出す。
 * 「最後になるかも」と分かって走るので、そのレースが見せ場になる。
 * @param stage 走るレースの格（決まっていなければ、書かない）
 */
export function riskLine(c: Career, stage?: Stage): string {
  const risk = retireRisk(c, stage);
  return risk ? markLine(riskText(risk), 'retire-risk') : '';
}
