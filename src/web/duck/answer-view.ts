/**
 * 読み当ての答え合わせの画面（D459。ending-view.ts から分けた）。お別れ → 読み当て → ここ → 引退カード。
 * 問いごとの〇×・当たった数・成長の型を、1つずつ出す。カモの絵もいっしょに出す（「カモもいない紺色の画面に、〇と×だけ」）。
 */
import { careerAnswer } from '../../core/duckanswer.ts';
import { quizMarks } from '../../core/duckending.ts';
import { QUIRK_NAME, SECTION_LABEL, WEATHER_LABEL, type Career } from '../../core/duckrace.ts';
import type { QuizAnswer } from '../../core/duckturn.ts';
import { esc } from '../ui.ts';
import { growthText } from './growth-view.ts';
import { lang, t as tr } from './i18n.ts';
import { playSteps, stepsDock, type Step } from './scene-steps.ts';
import { ENDING_MS } from './timing.ts';

/** 答え合わせに渡すもの。duck は、カモの絵（HTML）。 */
export interface AnswerParts {
  c: Career;
  quiz: QuizAnswer;
  duck: string;
  sound: (name: 'reward' | 'sulk') => void;
}

/** 答え合わせの1行: 問い・答え・〇×と、はずれなら、選んだもの。 */
function answerRow(label: string, answer: string, picked: string, hit: boolean): string {
  const mine = hit ? '' : `<span class="small end-pick">${tr('{x}と答えた', { x: picked })}</span>`;
  return `<div class="end-row pop"><span class="dot">${label}</span><b class="dot">${esc(answer)}${mine}</b><span class="end-mark dot ${hit ? 'ok' : 'ng'}">${hit ? '〇' : '×'}</span></div>`;
}

/** 答え合わせの行と、当たったか（答えは、引退カードと同じ求め方。D355）。 */
function answerRows(c: Career, quiz: QuizAnswer): { html: string; hit: boolean }[] {
  const marks = quizMarks(c, quiz);
  const answer = careerAnswer(c);
  const join = (words: readonly string[]): string => words.map((w) => tr(w)).join(lang === 'en' ? ', ' : '・');
  return [
    { hit: marks.section, html: answerRow(tr('得意な区間'), join(answer.sections), tr(SECTION_LABEL[quiz.section]), marks.section) },
    { hit: marks.weather, html: answerRow(tr('得意な天気'), tr(answer.weather), tr(WEATHER_LABEL[quiz.weather]), marks.weather) },
    { hit: marks.trait, html: answerRow(tr('性格'), join(answer.nature), tr(QUIRK_NAME[quiz.trait]), marks.trait) },
  ];
}

/** 答え合わせの画面（HTML）。 */
export const answersHtml = ({ c, duck }: AnswerParts): string => `<section class="ending" data-answers>
      <div role="heading" aria-level="1" class="res-head dot">${esc(c.name)}${tr('の答え合わせ')}</div>
      <div class="intro">${duck}</div>
      <div class="end-ans" data-e-ans></div>
    </section>
    ${stepsDock(tr('引退カードへ'))}`;

/** 答え合わせを始める（画面は answersHtml で出しておく）。返すのは、止める関数。 */
export function playAnswers(root: HTMLElement, { c, quiz, sound }: AnswerParts, done: () => void): () => void {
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
        add(`<div class="end-hits dot pop">${tr('{n}問中 {h}問 当たり', { n: rows.length, h: hits })}</div>`);
        add(`<div class="small pop end-grow">${tr('成長')}${lang === 'en' ? ':' : '：'} <b>${growthText(c)}</b></div>`);
      },
    ],
  ];
  const quiet = (): void => {
    loud = false;
  };
  return playSteps(root, { steps, done, quiet });
}
