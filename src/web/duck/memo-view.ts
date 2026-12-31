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
  type Career,
  type Weather,
} from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { trustHearts } from './status.ts';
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

/** 天気の印。着順だけから読むので、いちばんよい1つを「得意かも」と言うだけにする。生まれつき苦手な天気はないので、苦手とも言わない（D450）。 */
const weatherMark = (memo: Memo, w: Weather): Grade => {
  if (memo.weather[w].grade === '？') return '？';
  return memo.likelyWeather === w ? '◎' : '○';
};
/** 天気の印の言葉。 */
const weatherWord = (memo: Memo, w: Weather): string => (memo.likelyWeather === w ? tr('得意かも') : word(weatherMark(memo, w)));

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
  const ws = ['hare', 'ame', 'kaze'] as Weather[];
  const traits = memo.traits.map((t) => `<span class="tag yellow">${tr(QUIRK_NAME[t.trait])}${t.count > 1 ? ' ×' + String(t.count) : ''}</span>`).join('');
  const traitsRow = traits && `<div class="memo-traits"><span class="dot">${tr('性格')}</span>${traits}</div>`;
  // 気質は、手がかりが2つそろってからマスに出す（1つだけのものは、くわしく見るの中に）
  const knownStats = STATS.filter((s) => Math.abs(memo.stats[s]) >= 2);
  const faintStats = STATS.filter((s) => memo.stats[s] !== 0 && Math.abs(memo.stats[s]) < 2);
  const statCells = knownStats.map((s) => cell(tr(STAT_NAME[s]), `<span class="grade g2 dot">${statEnd(memo, s)}</span>`)).join('');
  const statsRow = statCells && `<div class="memo-stats">${statCells}</div>`;
  const notes = [
    ...SECTIONS.flatMap((s) => memo.sections[s].notes.map((n) => trx(n))),
    ...ws.filter((w) => memo.weather[w].places.length > 0).map((w) => `${tr(WEATHER_LABEL[w])}${tr('の日の着順：')}${memo.weather[w].places.join('・')}`),
    ...faintStats.map((s) => `${tr(STAT_NAME[s])}${tr('：')}${statEnd(memo, s)}${tr('の手がかりが1つ（もう1つで確か）')}`),
  ];
  const knownW = ws.filter((w) => memo.weather[w].grade !== '？');
  const unknown = [
    ...ws.filter((w) => !knownW.includes(w)).map((w) => tr(WEATHER_LABEL[w])),
    ...STATS.filter((s) => !knownStats.includes(s)).map((s) => tr(STAT_NAME[s])),
    ...(traits ? [] : [tr('性格')]),
  ];
  // たたんだときの1行（区間と、分かった天気の印だけ）。レースの「合いそう」にも同じ読みが出ているので、はじめはたたんでおく（D138）
  // 信頼が足りなくて区間が「？」のままのときは、たたんでいても理由を出す（D262。レビューの「何戦しても？のまま」）
  const between = lang === 'en' ? ', ' : '・';
  const mini = [
    ...SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${sectionWord(memo.sections[s])}`),
    ...knownW.map((w) => `${tr(WEATHER_LABEL[w])} ${weatherWord(memo, w)}`),
  ]
    .map((x) => `<span>${esc(x)}</span>`)
    .join('');
  const trustHint = planned ? tr('いっしょに走るほど信頼が上がり、得意・苦手が読めます') : tr('区間の得意・苦手は、調教の「ふれあう」で信頼を上げると読めます');
  const unknownHint = planned ? tr('（走るほど見えてきます）') : tr('（走って、ふれあうと見えてきます）');
  const cells = [
    ...SECTIONS.map((s) => gradeCell(tr(SECTION_LABEL[s]), sectionMark(memo.sections[s]), sectionWord(memo.sections[s]))),
    ...knownW.map((w) => gradeCell(tr(WEATHER_LABEL[w]), weatherMark(memo, w), weatherWord(memo, w))),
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
