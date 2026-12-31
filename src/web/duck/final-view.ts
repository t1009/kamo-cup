/**
 * G1 を勝ったカモの最後の1戦（KAMO DERBY・KAMO CUP）の見せ方。どちらに出られるかは、そこまでに走った数で決まる（版22。D402）。
 */
import { raceSize } from '../../core/duckfield.ts';
import { finalName, g1Chances, rulesOf, type Career, type RaceRecord } from '../../core/duckrace.ts';
import { g1Run, isG1 } from '../../core/duckg1run.ts';
import { placePrize } from '../../core/duckprize.ts';
import { DERBY_CUP, isDerby, YOUNG_RACES } from '../../core/duckyoung.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';
import { finalLine } from './status.ts';

/** いま出られる最後の1戦が、KAMO DERBY か。 */
const derbyOf = (c: Career): boolean => isDerby(rulesOf(c), c.races.length);
/** いま出られる最後の1戦の名前。 */
export const nextFinal = (c: Career): string => finalName(derbyOf(c) ? DERBY_CUP : 0);
/** 行の途中で折れない、最後の1戦の名前。 */
export const nextFinalNobr = (c: Career): string => nextFinal(c).replace(' ', '&nbsp;');

/** いま出られる最後の1戦が、どんなレースか（優勝の賞金も。D426）。 */
function aboutText(c: Career): string {
  const race = { grade: 'kessho', cup: derbyOf(c) ? DERBY_CUP : 0 } as const;
  const prize = placePrize(rulesOf(c), { ...race, place: 1 });
  return tr('{cup} は最後の1戦（{size}羽立て）。走ったら引退です（優勝の賞金 {n} pt）。', {
    cup: nextFinal(c),
    size: raceSize(rulesOf(c), race),
    n: prize.toLocaleString(),
  });
}

/** 連勝とよぶ、いちばん少ない勝ちの数。 */
const RUN_MIN = 2;
/** カモの画面の「G1 2連勝中」の札（HTML。連勝していなければ空。D411）。 */
export function g1RunTag(c: Career): string {
  const run = g1Run(c.races);
  return run < RUN_MIN || c.stage === 'retired' ? '' : `<div><span class="tag yellow dot" data-g1-run>${tr('G1 {n}連勝中', { n: run })}</span></div>`;
}
/** 勝ったときの見出し。G1 を続けて勝ったら「G1 2連勝！」。 */
export function winShout(races: readonly RaceRecord[]): string {
  const last = races.at(-1);
  const run = last && isG1(last) ? g1Run(races) : 0;
  return run < RUN_MIN ? tr('やったー！') : tr('G1 {n}連勝！', { n: run });
}

/** 「まだ走る」を選んだら、出走権がどうなるか。 */
const laterText = (c: Career): string =>
  derbyOf(c)
    ? tr('「まだ走る」を選んで{n}戦目までに出なければ、KAMO CUP の出走権に変わります。ただし、出る前に引退が決まると、出られません。', { n: YOUNG_RACES + 1 })
    : tr('「まだ走る」を選んでも出走権はなくなりません。次のレースの前にも、また聞きます。ただし、出る前に引退が決まると、出られません。');

/**
 * 出るかを聞くダイアログの中身。
 * @param only 走れるのがあと1戦で、KAMO CUP だけが残っている（D265・D395）
 */
export function finalAskHtml(c: Career, only: boolean): string {
  const cup = nextFinal(c);
  const about = aboutText(c);
  const alone = `<div class="risk-line dot" role="note"><span class="risk-mark" aria-hidden="true">！</span><span>${tr('走れるのは、あと1戦です。{cup} だけが残っています', { cup })}</span></div>`;
  const tries = g1Chances(c);
  const run = tries === null ? tr('「まだ走る」なら、G1 の連勝もねらえます') : tr('「まだ走る」なら、G1 にあと{n}回挑めます（連勝もねらえる）', { n: tries });
  const no = only
    ? `<button class="btn dot" data-cup-retire>${tr('出ずに引退する')}</button>`
    : `<button class="btn dot" data-cup-later>${tr('まだ走る')}</button>`;
  return `<div class="retire-ask" data-cup-ask>${finalLine()}<p>${tr('{name}は G1 を勝ったので、{cup} に出られます。出場しますか？', { name: esc(c.name), cup })}</p>
    <p class="small muted">${only ? about : `${about}${laterText(c)}`}</p>
    ${only ? '' : `<p class="small" data-run-note>${run}</p>${g1RunTag(c)}`}
    ${only ? alone : ''}
    <div class="btns">${no}<button class="btn yellow dot" data-cup-go><span>${tr('{cup} に出る', { cup })}<small class="cup-end">${tr('引退レース')}</small></span></button></div></div>`;
}

/** 今日のカモの画面の、出走権をもっているときの説明。 */
export const ticketText = (c: Career): string =>
  `${tr('{cup} の出走権を獲得しました！ 次のレースの前に、出るかを選べます。', { cup: nextFinal(c) })}${aboutText(c)}${laterText(c)}`;

/** レースの見出しが、最後の1戦（KAMO DERBY・KAMO CUP）のものか。 */
export const isFinalName = (title: string): boolean => title === finalName(DERBY_CUP) || title === finalName(0);
