/**
 * 読み当ての答え合わせの画面（D459。ending-view.ts から分けた）。お別れ → 読み当て → ここ → 引退カード。
 * 問いごとの〇×・当たった数・成長の型を、1つずつ出す。カモの絵もいっしょに出す（「カモもいない紺色の画面に、〇と×だけ」）。
 */
import { careerAnswer } from '../../core/duckanswer.ts';
import { quizMarks } from '../../core/duckending.ts';
import { QUIRK_LABEL, QUIRK_NAME, SECTIONS, SECTION_LABEL, WEATHER_LABEL, WEATHERS, type Career, type Weather } from '../../core/duckrace.ts';
import type { QuizAnswer } from '../../core/duckturn.ts';
import { esc } from '../ui.ts';
import { growthText } from './growth-view.ts';
import { lang, t as tr } from './i18n.ts';
import { playSteps, stepsDock, type Step } from './scene-steps.ts';
import { ENDING_MS } from './timing.ts';
import { singular } from './trx-words.ts';

/** 答え合わせに渡すもの。duck は、その顔のカモの絵（HTML）。 */
export interface AnswerParts {
  c: Career;
  quiz: QuizAnswer;
  duck: (face: 'run1' | 'joy' | 'smile' | 'droopy') => string;
  sound: (name: 'reward' | 'sulk') => void;
}

/** 性格の説明（名前のうしろのかっこの中）。 */
function traitNote(c: Career): string {
  const label = tr(QUIRK_LABEL[c.ability.quirk]);
  const from = Math.max(label.indexOf('（'), label.indexOf('('));
  return label.slice(from + 1, -1);
}

/** 平均の着順がいちばんよかった天気（走っていなければ undefined）。 */
function bestWeather({ races }: Career): Weather | undefined {
  const average = (w: Weather): number => {
    const places = races.filter((race) => race.weather === w).map(({ place }) => place);
    return places.length > 0 ? places.reduce((sum, place) => sum + place, 0) / places.length : Infinity;
  };
  return WEATHERS.toSorted((a, b) => average(a) - average(b))[0];
}

/** 天気の成績に足す、手がかりの話: 楽しそうだった日があれば、それを。なければ、着順が答えと逆を向いていたカモだけ、そう言う（D460。「メモを信じたのに外れて、しらけた」）。 */
function weatherHint(isHappy: boolean, isSeen: boolean): string {
  if (isHappy) return tr('。走りながら、楽しそうだった');
  return isSeen ? '' : tr('。着順だけでは、読みにくかった');
}

/** 答えの、うらづけ（D460。「答案返しになっている」）: 3つの区間の力・その天気の成績・性格の説明。 */
export function answerFacts(c: Career): { section: string; weather: string; trait: string } {
  const { weather } = c.ability;
  const days = c.races.filter((race) => race.weather === weather);
  const said = { w: tr(WEATHER_LABEL[weather]), n: days.length, k: days.filter(({ place }) => place === 1).length };
  const isSeen = bestWeather(c) === weather;
  const isHappy = days.some(({ clues }) => clues?.happy);
  const record = days.length > 0 ? singular(tr('{w}の日は、{n}戦{k}勝だった', said)) : tr('{w}の日は、1度も走らなかった', said);
  const powers = SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${String(Math.round(c.ability[s]))}`).join(lang === 'en' ? ', ' : '・');
  return {
    section: tr('{x}（10まで）', { x: powers }),
    weather: `${record}${days.length === 0 ? '' : weatherHint(isHappy, isSeen)}`,
    trait: traitNote(c),
  };
}

/** 当たった数ごとの、ひとこと。 */
const HITS_LINE = [
  'ぜんぶ、はずれ。{name}は、最後までひみつのカモだった',
  '1つだけ、読めた。{name}は、なかなかの曲者',
  'あと1つ。{name}のことを、よく見ていた',
  'ぜんぶ、読めた！ {name}のいちばんの理解者',
] as const;
/** 当たった数のひとこと。 */
export const hitsLine = (hits: number, name: string): string => tr(HITS_LINE[hits] ?? HITS_LINE[0], { name });
/** 当たった数ごとの、カモの顔。 */
const HITS_FACE = ['droopy', 'smile', 'joy', 'joy'] as const;

/** 答え合わせの1行: 問い・答え・〇×と、うらづけ。はずれなら、選んだものも。 */
function answerRow(label: string, answer: string, { picked, hit, fact }: { picked: string; hit: boolean; fact: string }): string {
  const mine = hit ? '' : `<span class="small end-pick">${tr('{x}と答えた', { x: picked })}</span>`;
  return `<div class="end-row pop"><span class="dot">${label}</span><b class="dot">${esc(answer)}${mine}<span class="small end-fact">${esc(fact)}</span></b><span class="end-mark dot ${hit ? 'ok' : 'ng'}">${hit ? '〇' : '×'}</span></div>`;
}

/** 答え合わせの行と、当たったか（答えは、引退カードと同じ求め方。D355）。 */
function answerRows(c: Career, quiz: QuizAnswer): { html: string; hit: boolean }[] {
  const marks = quizMarks(c, quiz);
  const answer = careerAnswer(c);
  const facts = answerFacts(c);
  const join = (words: readonly string[]): string => words.map((w) => tr(w)).join(lang === 'en' ? ', ' : '・');
  return [
    {
      hit: marks.section,
      html: answerRow(tr('区間'), join(answer.sections), { picked: tr(SECTION_LABEL[quiz.section]), hit: marks.section, fact: facts.section }),
    },
    {
      hit: marks.weather,
      html: answerRow(tr('天気'), tr(answer.weather), { picked: tr(WEATHER_LABEL[quiz.weather]), hit: marks.weather, fact: facts.weather }),
    },
    { hit: marks.trait, html: answerRow(tr('性格'), join(answer.nature), { picked: tr(QUIRK_NAME[quiz.trait]), hit: marks.trait, fact: facts.trait }) },
  ];
}

/** 答え合わせの画面（HTML）。 */
export const answersHtml = ({ c, duck }: AnswerParts): string => `<section class="ending" data-answers>
      <div role="heading" aria-level="1" class="res-head dot">${esc(c.name)}${tr('の答え合わせ')}</div>
      <div class="intro" data-e-duck>${duck('run1')}</div>
      <div class="end-hits dot" data-e-hits></div>
      <div class="end-ans" data-e-ans></div>
    </section>
    ${stepsDock(tr('引退カードへ'))}`;

/** 答え合わせを始める（画面は answersHtml で出しておく）。返すのは、止める関数。 */
export function playAnswers(root: HTMLElement, { c, quiz, duck, sound }: AnswerParts, done: () => void): () => void {
  let loud = true;
  const rows = answerRows(c, quiz);
  const hits = rows.filter((row) => row.hit).length;
  const add = (html: string): void => {
    root.querySelector('[data-e-ans]')!.insertAdjacentHTML('beforeend', html);
  };
  const steps: Step[] = [
    ...rows.map(({ html, hit }): Step => [
      ENDING_MS.answer,
      () => {
        add(html);
        if (loud) sound(hit ? 'reward' : 'sulk');
      },
    ]),
    [
      ENDING_MS.answer,
      () => {
        // カモが、当たった数で顔を変える（はじめから喜んでいると、答えの前に結果が分かってしまう）
        root.querySelector('[data-e-duck]')!.innerHTML = duck(HITS_FACE[hits] ?? 'joy');
        // 当たった数は、行の上に（D460。小さい画面では、行の下だと、最初の画面に入らなかった）
        root.querySelector('[data-e-hits]')!.innerHTML = `<span class="pop">${tr('{n}問中 {h}問 当たり', { n: rows.length, h: hits })}</span>`;
        add(`<div class="pop end-say">${esc(hitsLine(hits, c.name))}</div>`);
        add(`<div class="small pop end-grow">${tr('成長')}${lang === 'en' ? ':' : '：'} <b>${growthText(c)}</b></div>`);
      },
    ],
  ];
  const quiet = (): void => {
    loud = false;
  };
  return playSteps(root, { steps, done, quiet });
}
