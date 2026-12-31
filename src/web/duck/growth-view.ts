/**
 * 成長の型（早熟・ふつう・晩成）の見せ方（D400。持ち主の「成長タイプが1回しか出ない」）。
 * 3戦走ると読めて（D452。前は6戦で、早熟のいちばん強い1戦が終わっていた）、結果の画面で戦い方といっしょに知らせる。
 * そのあとは、出走前・今日のカモ・引退の画面にいつも出す。
 */
import { polishOf } from '../../core/duckgoal.ts';
import { growthSpec, type GrowthType } from '../../core/duckgrowth.ts';
import { careerV2, GROWTH_LABEL, growthOf, maidenLimit, type Career } from '../../core/duckrace.ts';
import { GROWTH_PEAK_RULES, rulesOf } from '../../core/duckrules.ts';
import { t as tr } from './i18n.ts';

/** 成長の型が読める戦数。早熟のいちばん強い6戦目までに、2戦は戦い方を変えられる。1戦目からは出さない（D269・D452）。 */
const KNOWN_RACES = 3;
/** 読めたとき（3戦目）までにできる仕上げの、いちばん多い数（1戦目は札を選ばないので2つ）。 */
const POLISHED = 2;
/**
 * 型ごとの戦い方のひとこと（yet は仕上げがまだのとき、ready はもう2つあるとき）。どの型も、急ぐより、仕上げを2〜3つにしてからのほうが
 * G1 を勝てる（版33で測った G1 を勝つ割合。仕上げ0・2・3で、早熟 9・14・16%、ふつう 6・15・16%、晩成 4・12・19%。D452）。
 */
const GROWTH_ADVICE: Record<GrowthType, { yet: string; ready: string }> = {
  soujuku: { yet: '仕上げが2つになったら、強いうちに G1 へ', ready: '仕上げは、もう2つ。強いうちに G1 へ' },
  futsu: { yet: '仕上げを2〜3つにしてから G1 へ', ready: '仕上げは、もう2つ。勝って G1 へ' },
  bansei: { yet: 'はじめは負けやすい。仕上げを3つにしてから G1 へ', ready: '仕上げは、もう2つ。あと1つでそろう' },
};

/** 読めているか（引退したら、いつも見せる。読み当ての問題は、区間・天気・性格だけ）。 */
const known = (c: Career): boolean => careerV2(c) && (c.stage === 'retired' || c.races.length >= KNOWN_RACES);

/** いちばん強い戦目（型の山が決まった版17から。前の決まりの卵は null）。 */
function peakRace(c: Career): number | null {
  const rules = rulesOf(c);
  // peak 戦を走り終えると衰えはじめるので、いちばん強いのは、その次の1戦
  return rules >= GROWTH_PEAK_RULES ? growthSpec(rules, growthOf(c)).peak + 1 : null;
}

/** いちばん強い1戦まで、あと何戦か（1 なら次の1戦。0 より小さいのは過ぎたあと。前の決まりの卵は null）。 */
function racesToPeak(c: Career): number | null {
  const peak = peakRace(c);
  return peak === null ? null : peak - c.races.length;
}

/** 型の名前と、いちばん強い戦目までの残り（「早熟（いちばん強いのは6戦目。あと3戦）」。前の決まりの卵は名前だけ）。 */
export function growthText(c: Career): string {
  const g = tr(GROWTH_LABEL[growthOf(c)]);
  const n = peakRace(c);
  const left = racesToPeak(c);
  if (n === null || left === null) return g;
  if (c.stage === 'retired') return tr('{g}（いちばん強いのは{n}戦目ごろ）', { g, n });
  if (left === 1) return tr('{g}（次が、いちばん強い1戦）', { g });
  if (left <= 0) return tr('{g}（いちばん強い時期は過ぎた）', { g });
  const m = maidenLimit(c);
  // 未勝利のままだと、強い時期の前に引退する型がある
  if (c.stage === 'maiden' && m < n) return tr('{g}（いちばん強いのは{n}戦目。その前に、{m}戦目までに1勝）', { g, n, m });
  return tr('{g}（いちばん強いのは{n}戦目。あと{k}戦）', { g, n, k: left });
}

/** いつも見せる1行（HTML。まだ読めなければ空）。 */
export const growthLine = (c: Career): string => (known(c) ? `<div class="small growth-line" data-growth>${tr('成長')}：<b>${growthText(c)}</b></div>` : '');

/**
 * 今日のカモの画面の、未勝利戦の決まりの文。戦数（早熟7・ふつう8・晩成9）を出すと、1戦目から成長の型が分かってしまうので、
 * 型が読めるまでは「7〜9戦」とぼかす（D269・D452）。
 */
export function maidenRule(c: Career): string {
  if (careerV2(c) && !known(c)) return tr('未勝利戦は1着で L へ。7〜9戦（成長の型で変わる）で勝てなければ引退。');
  const m = maidenLimit(c);
  return tr('未勝利戦は1着で L へ。{m}戦で勝てなければ引退（あと{n}戦）。', { m, n: Math.max(0, m - c.races.length) });
}

/** 次の1戦が、いちばん強い1戦か（型が読めているときだけ）。 */
export const atPeak = (c: Career): boolean => known(c) && racesToPeak(c) === 1;

/** 出走前の、カモのひとこと（いちばん強い1戦の前だけ。ほかの日は空）。 */
export const growthSay = (c: Career): string => (atPeak(c) ? 'いま、最高に強い！' : '');

/** 戦い方のひとこと（仕上げの数で変わる）。 */
function adviceOf(c: Career): string {
  const advice = GROWTH_ADVICE[growthOf(c)];
  return tr(polishOf(c) < POLISHED ? advice.yet : advice.ready);
}

/** このレースで読めるようになったときの、結果の画面の知らせ（HTML。ほかのときは空）。 */
export const growthNewsHtml = (before: Career, after: Career): string =>
  !known(before) && known(after) && after.stage !== 'retired'
    ? `<div class="waza-new" data-growth-news><span class="dot">${tr('成長の型が読めた！')}</span><div class="small"><b>${growthText(after)}</b></div><div class="small">${adviceOf(after)}</div></div>`
    : '';
