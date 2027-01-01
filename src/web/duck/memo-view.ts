/**
 * 読みメモ（分かったものだけをマスで見せる）と、信頼のひとこと（main.ts から分けた。D397）。
 */
import { RANKS_SHOWN, SURE_RACES, TRUST_FOR, TRUST_MAX, type Grade, type Memo } from '../../core/duckmemo.ts';
import {
  careerV2,
  pastPeak,
  QUIRK_NAME,
  SECTIONS,
  SECTION_LABEL,
  STATS,
  STAT_ENDS,
  STAT_NAME,
  WEATHER_LABEL,
  WEATHERS,
  type Career,
} from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { trustHearts } from './status.ts';
import { singular } from './trx-words.ts';
import { remember } from './store.ts';
import { trx } from './trx.ts';

/** 印（◎・○・△）の札の色分けの番号（CSS の f1〜f3・g1〜g3・m1〜m3）。 */
export const MARK_CLASS = { '◎': 1, '○': 2, '△': 3 } as const;

/** 印の言葉（まだ分からないものは「？」）。 */
const GRADE_WORD: Record<Grade, string> = { '◎': '得意', '○': 'ふつう', '△': '苦手', '？': '？' };
/** 印の言葉（画面の言葉で）。 */
const word = (g: Grade): string => (g === '？' ? g : tr(GRADE_WORD[g]));

/**
 * 区間の印。「得意」「ふつう」は、手がかりがたまるまで言わない（D453）: はじめの7戦の「得意かも」が本当にいちばん得意なのは34%で、
 * 3つの区間からでたらめに選ぶのと同じだった。「苦手」は少ない手がかりでも8〜9割当たるので、すぐに言う。
 */
const sectionMark = ({ grade, sure }: Memo['sections']['run']): Grade => (sure || grade === '△' ? grade : '？');
/** 区間の印の言葉。まだ言えない区間は、最近の順位（「5・4・5位」）をそのまま見せる（D453）。 */
function sectionWord(x: Memo['sections']['run']): string {
  const said = sectionMark(x);
  return said === '？' && x.grade !== '？' && x.ranks.length > 0 ? tr('{r}位', { r: x.ranks.join(lang === 'en' ? '-' : '・') }) : word(said);
}

/** 名前と印のマス1つ。 */
const cell = (name: string, body: string): string => `<span class="memo-cell"><span class="dot">${name}</span>${body}</span>`;
/** 名前と、読みメモの判定の札のマス。 */
const gradeCell = (name: string, g: Grade, said = word(g)): string =>
  cell(name, `<span class="grade g${String(g === '？' ? 0 : MARK_CLASS[g])} dot">${said}</span>`);
/** 気質のどちら側か（言葉）。 */
const statEnd = (memo: Memo, s: keyof Memo['stats']): string => tr(STAT_ENDS[s][memo.stats[s] < 0 ? 0 : 1]);

/** 信頼の段ごとに、読めるようになるもの（D196）。 */
const TRUST_UNLOCK: { at: number; what: string }[] = [
  { at: TRUST_FOR.sections, what: '区間の得意・苦手' },
  { at: TRUST_FOR.weather, what: '天気の得意・苦手' },
  { at: TRUST_FOR.traits, what: '性格と気質' },
];

/** ふれあったあとのひとこと（上がった信頼のハートと、読めるようになったもの。HTML）。trust は、ふれあう前の信頼。 */
export function trustUpText(trust: number): string {
  if (trust >= TRUST_MAX) return `<span class="small">${tr('信頼はもういちばん上。いっしょにいるだけで、うれしそう')}</span>`;
  const now = trust + 1;
  const got = TRUST_UNLOCK.find((u) => u.at === now);
  const unlocked = got ? `<br><span class="small">${tr('読みメモで「')}${tr(got.what)}${tr('」が読めるように')}</span>` : '';
  return `<span class="spark dot trust-up">${tr('信頼が上がった')}<span class="hearts">${trustHearts(now)}</span></span>${unlocked}`;
}

/** 信頼で次に読めるようになるもの（「ふれあう」の札の説明。D196・D226）。 */
export function trustNextText(trust: number): string {
  const next = TRUST_UNLOCK.find((u) => u.at > trust);
  return next ? `${tr('信頼（ふれあうで上がる）：次は「')}${tr(next.what)}${tr('」が読める')}` : tr('信頼はいちばん上。メモが全部読める');
}

/**
 * 読みメモの成長の行（版2。D204）: 衰えはじめたら「体が重そう」（いつでも見える手がかり）。成長の型は、たたまずに見せる（growth-view.ts。D400）。
 */
export const growthNote = (c: Career): string =>
  careerV2(c) && pastPeak(c, c.races.length) ? `<div class="small memo-growth">${tr('このごろ、体が重そう（衰えが見えてきた）')}</div>` : '';

/**
 * 読みメモ。分かったものだけマスで見せ、まだ分からないものは1行にまとめる（最初から10マス並べない）。
 * trust（信頼）で、印や性格が見えるようになる（D196）。信頼は、ふれあった数で上がる。3枚の札（版19。planned）からは、走った数で上がる。
 */
export function memoHtml(memo: Memo, trust: number, growth: string, planned: boolean): string {
  const traits = memo.traits.map((t) => `<span class="tag yellow">${tr(QUIRK_NAME[t.trait])}${t.count > 1 ? ' ×' + String(t.count) : ''}</span>`).join('');
  const traitsRow = traits && `<div class="memo-traits"><span class="dot">${tr('性格')}</span>${traits}</div>`;
  // 気質は、手がかりが2つそろってからマスに出す（1つだけのものは、くわしく見るの中に）
  const knownStats = STATS.filter((s) => Math.abs(memo.stats[s]) >= 2);
  const faintStats = STATS.filter((s) => memo.stats[s] !== 0 && Math.abs(memo.stats[s]) < 2);
  const statCells = knownStats.map((s) => cell(tr(STAT_NAME[s]), `<span class="grade g2 dot">${statEnd(memo, s)}</span>`)).join('');
  const statsRow = statCells && `<div class="memo-stats">${statCells}</div>`;
  const notes = [
    ...SECTIONS.flatMap((s) => memo.sections[s].notes.map((n) => trx(n))),
    ...WEATHERS.filter((w) => memo.weather[w].places.length > 0).map((w) => `${tr(WEATHER_LABEL[w])}${tr('の日の着順：')}${memo.weather[w].places.join('・')}`),
    ...WEATHERS.filter((w) => memo.happy[w] > 0).map((w) => `${tr('楽しそうだった日')}${tr('：')}${tr(WEATHER_LABEL[w])}${times(memo.happy[w])}`),
    ...faintStats.map((s) => `${tr(STAT_NAME[s])}${tr('：')}${statEnd(memo, s)}${tr('の手がかりが1つ（もう1つで確か）')}`),
  ];
  // 天気は着順だけから読むので、いちばんよい1つを「着順がいい」と、見えたことだけ言う（D450 は「得意かも」。半分は外れるので、読みはプレイヤーにまかせる。D460）。ほかの天気を「ふつう」とは言わない:
  // 1つに決まらない日の「ふつう」は、32%が本当の得意で、3つからでたらめに選ぶのと同じだった（D454）
  const knownW = WEATHERS.filter((w) => memo.weather[w].grade !== '？' && memo.likelyWeather === w);
  const unknown = [
    ...(knownW.length > 0 ? [] : WEATHERS.map((w) => tr(WEATHER_LABEL[w]))),
    ...STATS.filter((s) => !knownStats.includes(s)).map((s) => tr(STAT_NAME[s])),
    ...(traits ? [] : [tr('性格')]),
  ];
  // たたんだときの1行（区間と、分かった天気の印だけ）。レースの「合いそう」にも同じ読みが出ているので、はじめはたたんでおく（D138）
  // 信頼が足りなくて区間が「？」のままのときは、たたんでいても理由を出す（D262。レビューの「何戦しても？のまま」）
  const between = lang === 'en' ? ', ' : '・';
  const mini = [
    ...SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${sectionWord(memo.sections[s])}`),
    ...knownW.map((w) => `${tr(WEATHER_LABEL[w])} ${tr('着順がいい')}`),
  ]
    .map((x) => `<span>${esc(x)}</span>`)
    .join('');
  const trustHint = planned ? tr('いっしょに走るほど信頼が上がり、得意・苦手が読めます') : tr('区間の得意・苦手は、調教の「ふれあう」で信頼を上げると読めます');
  const unknownHint = planned ? tr('（走るほど見えてきます）') : tr('（走って、ふれあうと見えてきます）');
  const cells = [
    ...SECTIONS.map((s) => gradeCell(tr(SECTION_LABEL[s]), sectionMark(memo.sections[s]), sectionWord(memo.sections[s]))),
    ...knownW.map((w) => gradeCell(tr(WEATHER_LABEL[w]), '○', tr('着順がいい'))),
  ].join('');
  const noteItems = notes.map((n) => `<li>${esc(n)}</li>`).join('');
  const hint = trust < TRUST_FOR.sections ? `<div class="small memo-hint">${trustHint}</div>` : '';
  const rest = `<div class="small memo-unknown">${tr('まだ分からない：')}${unknown.join(between)}${unknownHint}</div>`;
  const more = `<details class="memo-more"><summary class="small">${tr('手がかりをくわしく見る')}</summary><ul class="memo-notes">${noteItems}</ul></details>`;
  return `<details class="frame memo memo-fold" data-memo ${memoOpen() ? 'open' : ''}><summary><h2>${tr('読みメモ')}<span class="fold-mark dot" aria-hidden="true"></span></h2><div class="small memo-mini">${mini}</div>${hint}</summary>
    <div class="small muted memo-lead">${tr('数字は、最近{k}戦の区間の順位。{n}戦分たまると、得意かどうかを書きます', { k: RANKS_SHOWN, n: SURE_RACES })}</div>
    ${growth}
    <div class="memo-row">${cells}</div>
    ${statsRow}${traitsRow}
    ${unknown.length > 0 ? rest : ''}
    ${notes.length > 0 ? more : ''}</details>`;
}

/** 見えた回数（1回のときは書かない）。 */
const times = (count: number): string => (count > 1 ? ` ×${String(count)}` : '');
/** 平均の着順（小数1けた）。 */
const averagePlace = (places: readonly number[]): string => (places.reduce((sum, place) => sum + place, 0) / places.length).toFixed(1);
/** 数をならべて書く（「4・6着」。英語は「4-6」）。 */
const rowOf = (numbers: readonly number[], unit: string): string => tr(unit, { r: numbers.join(lang === 'en' ? '-' : '・') });
/** 読み当ての問いの横の、手がかりの1行（HTML）。 */
function clueLine(title: string, words: readonly string[]): string {
  const spans = words.map((x) => `<span>${esc(x)}</span>`).join('');
  return `<div class="quiz-clue small" data-clue><b>${title}</b>${spans}</div>`;
}
/** 読み当ての3つの問いの横に出す、集めた手がかり（HTML。D460）: 区間の順位・天気ごとの着順・見えた性格。答え（「得意」）ではなく、手がかりを見せて、自分で読んでもらう（「問いの横に、答えが書いてある」）。 */
export function quizClues(memo: Memo): { section: string; weather: string; trait: string } {
  const sections = SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${memo.sections[s].ranks.length > 0 ? rowOf(memo.sections[s].ranks, '{r}位') : '？'}`);
  const weather = WEATHERS.map((w) => {
    const { places } = memo.weather[w];
    const said = places.length > 0 ? singular(tr('{p}着（{n}戦）', { p: averagePlace(places), n: places.length })) : tr('まだ');
    return `${tr(WEATHER_LABEL[w])} ${said}`;
  });
  const happy = WEATHERS.filter((w) => memo.happy[w] > 0).map((w) => tr(WEATHER_LABEL[w]) + times(memo.happy[w]));
  const traits = memo.traits.map(({ trait, count }) => tr(QUIRK_NAME[trait]) + times(count));
  return {
    section: clueLine(tr('最近{k}戦の、区間の順位', { k: RANKS_SHOWN }), sections),
    weather: clueLine(tr('平均の着順'), weather) + (happy.length > 0 ? clueLine(tr('楽しそうだった日'), happy) : ''),
    trait: clueLine(tr('見えた性格'), traits.length > 0 ? traits : [tr('まだ見ていない')]),
  };
}

/** 読みメモをひらいておくか（一度ひらいた人は、次からもひらいたまま。はじめはたたむ。D138）。 */
function memoOpen(): boolean {
  try {
    return localStorage.getItem('kamo_memo_open') === '1';
  } catch {
    return false;
  }
}
/** 読みメモを開いておくかを端末に覚える。 */
export function setMemoOpen(open: boolean): void {
  remember('kamo_memo_open', open ? '1' : '0');
}
