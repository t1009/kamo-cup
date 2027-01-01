/**
 * 読み当ての画面（D461。answer-view.ts を作りかえた）。お別れ → ここ → 引退カード。
 * 1問ずつ出し、押したらその場で答えを見せる（前は、3つ選ぶ画面と、答え合わせの画面が別だった。「答案返しになっている」）。
 * 手がかりは、一生の記録から数えたもの（src/core/duckclues.ts）を、星と音符の数で見せる。性格は、名前ではなく、見えた場面で言う（「問いの横に、答えが書いてある」）。
 */
import { bestSections, careerAnswer } from '../../core/duckanswer.ts';
import { lifeClues, type LifeClues } from '../../core/duckclues.ts';
import { notFavorites } from '../../core/duckglad.ts';
import { QUIRK_SCENE } from '../../core/duckquirk.ts';
import { QUIRK_LABEL, QUIRK_NAME, SECTIONS, SECTION_LABEL, WEATHER_LABEL, WEATHERS, type Career, type Quirk } from '../../core/duckrace.ts';
import type { QuizAnswer } from '../../core/duckturn.ts';
import { esc, px } from '../ui.ts';
import { readMs } from './ending-view.ts';
import { growthText } from './growth-view.ts';
import { enPunct, lang, t as tr } from './i18n.ts';
import { quizOf } from './quiz-progress.ts';
import { QUIZ_MS } from './timing.ts';
import { singular } from './trx-words.ts';
import { weatherTag } from './weather-tag.ts';

/** 読み当てに渡すもの。choices は性格の選びかた、kept は、前に途中まで答えたもの、duck は、その顔のカモの絵（HTML）。 */
export interface QuizParts {
  c: Career;
  choices: readonly Quirk[];
  kept: readonly string[];
  duck: (face: 'run1' | 'joy' | 'smile' | 'droopy') => string;
  sound: (name: 'reward' | 'sulk') => void;
}

/** 選ぶもの1つ: 名前・手がかりの絵・その数（どれも HTML）・当たりか。 */
interface Row {
  id: string;
  hit: boolean;
  name: string;
  marks: string;
  count: string;
  /** 手がかりから「ちがう」と分かっている（うすく出す。押すことはできる）。 */
  out?: boolean;
}
/** 1つの問い。 */
export interface Question {
  key: 'section' | 'weather' | 'trait';
  /** 答えの欄の名前・問い・手がかりの見方（HTML）。 */
  slot: string;
  ask: string;
  lead: string;
  rows: readonly Row[];
  /** 選ぶものの上に出す、見えた場面（HTML。性格だけ）。 */
  extra: string;
  /** 答え（2つあることもある）と、答えを見せるときの、うらづけ。 */
  answer: readonly string[];
  fact: string;
}

/** 言葉をならべる（「のんびり屋・まいご」）。 */
const joined = (words: readonly string[]): string => words.join(lang === 'en' ? ', ' : '・');

/** そのカモの性格（1つか2つ）。 */
const naturesOf = ({ ability }: Career): Quirk[] => [ability.quirk, ...(ability.quirk2 ? [ability.quirk2] : [])];

/** 性格の説明（名前のうしろのかっこの中）。 */
function traitNote(trait: Quirk): string {
  const label = tr(QUIRK_LABEL[trait]);
  const from = Math.max(label.indexOf('（'), label.indexOf('('));
  return label.slice(from + 1, -1);
}

/** 答えの、うらづけ（D460）: 3つの区間の力・その天気の成績・見えた場面になかった性格の説明。 */
export function answerFacts(c: Career): { section: string; weather: string; trait: string } {
  const { weather } = c.ability;
  const days = c.races.filter((race) => race.weather === weather);
  const said = { w: tr(WEATHER_LABEL[weather]), n: days.length, k: days.filter(({ place }) => place === 1).length };
  const powers = joined(SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${String(Math.round(c.ability[s]))}`));
  const seen = new Set(lifeClues(c.races).traits.map(({ trait }) => trait));
  const unseen = naturesOf(c).filter((trait) => !seen.has(trait));
  return {
    section: tr('{x}（10まで）', { x: powers }),
    weather: days.length > 0 ? singular(tr('{w}の日は、{n}戦{k}勝だった', said)) : tr('{w}の日は、1度も走らなかった', said),
    trait: unseen.length === 1 ? unseen.map((trait) => tr('{t}：{x}', { t: tr(QUIRK_NAME[trait]), x: traitNote(trait) })).join('') : '',
  };
}

/** 手がかりの絵を、数だけならべる（うすい絵は、走ったけれど、そうではなかった日）。数は字でも出すので、読み上げには出さない。 */
function marksHtml(icon: string, lit: number, dim = 0): string {
  const faint = dim > 0 ? `<span class="faint">${px(icon, 1, { gray: true }).repeat(dim)}</span>` : '';
  return `<span class="quiz-marks" aria-hidden="true">${px(icon, 1).repeat(lit)}${faint}</span>`;
}

/** 天気の手がかりの数（走っていなければ「0戦」だけ）。 */
const weatherCount = ({ runs, happy }: LifeClues['weather']['ame']): string =>
  runs > 0 ? tr('{n}戦で{k}回', { n: runs, k: happy }) : tr('{n}戦', { n: runs });

/** 天気の問いの、手がかりの見方。楽しそうな日がなく、ちがう天気が分かっていれば、そのわけ（D462）。 */
function weatherLead(isHappy: boolean, isNarrowed: boolean): string {
  if (isHappy) return `${px('icon-ongaku', 1)}<span>${tr('は、走りながら楽しそうだった日')}</span>`;
  return isNarrowed ? tr('好きな天気の3戦めまでに、必ず楽しそうにする') : tr('楽しそうな日は、見られなかった');
}

/** 見えた場面の1行（性格の名前は、答えのあとで入れかえる）。 */
const sceneHtml = ({ trait, count }: LifeClues['traits'][number]): string =>
  `<li><span>${tr(QUIRK_SCENE[trait])}</span><b class="dot" data-scene="${trait}">${tr('{n}回', { n: count })}</b></li>`;

/** 3つの問い（区間・天気・性格）。当たりの決まりは quizHits（duckturn.ts）と同じ。 */
export function quizQuestions(c: Career, choices: readonly Quirk[]): Question[] {
  const clues = lifeClues(c.races);
  const facts = answerFacts(c);
  const answer = careerAnswer(c);
  const best = bestSections(c.ability);
  const isHappy = WEATHERS.some((w) => clues.weather[w].happy > 0);
  // 楽しそうな日があれば、音符を見れば分かるので、「ちがう」は言わない
  const wrong = isHappy ? [] : notFavorites(c);
  const hasScenes = clues.traits.length > 0;
  return [
    {
      key: 'section',
      slot: tr('区間'),
      ask: tr('いちばん得意だったのは？'),
      lead: `${px('star', 1)}<span>${tr('は、練習かレースで、いい走りをした日')}</span>`,
      rows: SECTIONS.map((s) => ({
        id: s,
        hit: best.includes(s),
        name: tr(SECTION_LABEL[s]),
        marks: marksHtml('star', clues.shone[s]),
        count: tr('{k}日', { k: clues.shone[s] }),
      })),
      extra: '',
      answer: answer.sections.map((x) => tr(x)),
      fact: facts.section,
    },
    {
      key: 'weather',
      slot: tr('天気'),
      ask: tr('好きだった天気は？'),
      lead: weatherLead(isHappy, wrong.length > 0),
      rows: WEATHERS.map((w) => ({
        id: w,
        hit: w === c.ability.weather,
        name: weatherTag(w),
        marks: marksHtml('icon-ongaku', clues.weather[w].happy, clues.weather[w].runs - clues.weather[w].happy),
        count: wrong.includes(w) ? tr('{n}戦で0回 → ちがう', { n: clues.weather[w].runs }) : weatherCount(clues.weather[w]),
        out: wrong.includes(w),
      })),
      extra: '',
      answer: [tr(answer.weather)],
      fact: facts.weather,
    },
    {
      key: 'trait',
      slot: tr('性格'),
      ask: tr('どんな性格だった？'),
      lead: hasScenes ? tr('いっしょに走って、見えた場面') : tr('性格の出る場面は、見られなかった'),
      rows: choices.map((q) => ({ id: q, hit: naturesOf(c).includes(q), name: tr(QUIRK_NAME[q]), marks: '', count: '' })),
      extra: hasScenes ? `<ul class="quiz-scenes">${clues.traits.map((seen) => sceneHtml(seen)).join('')}</ul>` : '',
      answer: answer.nature.map((x) => tr(x)),
      fact: facts.trait,
    },
  ];
}

/** 選んだものが当たりか。 */
const isHit = ({ rows }: Question, id: string): boolean => rows.some((row) => row.id === id && row.hit);
/** 押したときの、カモのそばの言葉。 */
export const sayText = (question: Question, id: string): string =>
  isHit(question, id) ? tr('読めた！') : tr('ほんとうは、{x}', { x: joined(question.answer) });

/** 答えを見せておく長さ（ミリ秒）。字の数で決め、QUIZ_MS より短くしない。 */
export const answerMs = (question: Question, id: string): number =>
  Math.max(isHit(question, id) ? QUIZ_MS.hit : QUIZ_MS.miss, readMs(sayText(question, id) + question.fact));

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

/** 答えの欄（3つ。まだのものは「？」、now 番目の、いまの問いは枠を黄色く）。 */
function slotsHtml(questions: readonly Question[], picked: readonly string[], now: number): string {
  const slots = questions.map((question, at) => {
    const id = picked[at];
    const frame = at === now ? ' now' : '';
    if (id === undefined) return `<div class="quiz-slot${frame}"><span class="small">${question.slot}</span><b class="dot">？</b></div>`;
    const ok = isHit(question, id);
    const words = question.answer.map((x) => `<span>${esc(x)}</span>`).join('');
    return `<div class="quiz-slot${ok ? ' ok' : ''}${frame}"><span class="small">${question.slot} ${ok ? '〇' : '×'}</span><b class="dot">${words}</b></div>`;
  });
  return `<div class="quiz-slots" data-quiz-slots>${slots.join('')}</div>`;
}

/** 選ぶものの、ボタンのしるし（撮影とテストが、問いを見分ける）。 */
const ROW_MARK = { section: 'qs', weather: 'qw', trait: 'qt' } as const;
/** 1つの問いの画面（HTML）。 */
function questionHtml(question: Question, duck: string, slots: string): string {
  const { key, ask, lead, extra, rows } = question;
  const buttons = rows.map(({ id, name, marks, count, out }) => {
    const body = key === 'trait' ? '' : `${marks}<span class="small">${count}</span>`;
    return `<button class="quiz-row${out ? ' out' : ''}" data-row="${id}" data-${ROW_MARK[key]}="${id}"><span class="dot">${name}</span>${body}</button>`;
  });
  return `<div class="quiz-duck" data-e-duck>${duck}</div>${slots}
    <h2 class="quiz-ask dot" tabindex="-1">${ask}</h2><div class="quiz-lead small">${lead}</div>${extra}
    <div class="quiz-rows${key === 'trait' ? ' two' : ''}">${buttons.join('')}</div>
    <div class="quiz-answer" role="status" data-quiz-say></div>`;
}

/** 読み当ての画面（HTML）。中身は playQuiz が入れる。 */
export const quizHtml = ({ c }: QuizParts): string => `<section class="quiz" data-quiz-play>
      <div role="heading" aria-level="1" class="res-head dot">${esc(c.name)}${tr('のこと、読めた？')}</div>
      <div data-quiz-board></div>
    </section>`;

/** 3つとも答えたあとの、まとめ（HTML）。 */
function endHtml({ c, duck }: QuizParts, slots: string, { hits, all }: { hits: number; all: number }): string {
  return `<div class="quiz-duck${hits > 1 ? ' hop' : ''}" data-e-duck>${duck(HITS_FACE[hits] ?? 'joy')}</div>${slots}
    <div class="center" data-answers><div class="end-hits dot">${tr('{n}問中 {h}問 当たり', { n: all, h: hits })}</div>
    <div class="end-say">${esc(hitsLine(hits, c.name))}</div>
    <div class="small end-grow">${tr('成長')}${lang === 'en' ? ':' : '：'} <b>${growthText(c)}</b></div></div>
    <div class="go-dock"><button class="go dot" data-end-next>${tr('引退カードへ')}</button></div>`;
}

/** 答えたあとの、いまの問いの見た目: 当たりの行に枠・場面に性格の名前・カモが喜ぶか、しょんぼり。 */
function showAnswer(root: HTMLElement, question: Question, { id, duck, slots }: { id: string; duck: string; slots: string }): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-row]')) {
    button.disabled = true;
    const row = question.rows.find((x) => x.id === button.dataset.row);
    if (row?.hit) button.classList.add('ok');
    else button.classList.add(row?.id === id ? 'ng' : 'off');
  }
  for (const scene of root.querySelectorAll<HTMLElement>('[data-scene]')) {
    scene.textContent = tr(QUIRK_NAME[scene.dataset.scene as Quirk]);
  }
  const face = root.querySelector('[data-e-duck]')!;
  face.innerHTML = duck;
  face.classList.toggle('hop', isHit(question, id));
  root.querySelector('[data-quiz-slots]')!.outerHTML = enPunct(slots);
  const fact = question.fact === '' ? '' : `<span class="small">${esc(question.fact)}</span>`;
  root.querySelector('[data-quiz-say]')!.innerHTML = enPunct(
    `<button class="quiz-say" data-quiz-next><b class="dot">${esc(sayText(question, id))}<i aria-hidden="true"> ▶</i></b>${fact}</button>`,
  );
}

/** 読み当ての途中で呼ぶもの。 */
interface QuizCalls {
  keep: (picked: readonly string[]) => void;
  answered: (quiz: QuizAnswer) => void;
  done: () => void;
}

/**
 * 読み当てを始める（画面は quizHtml で出しておく）。前に途中まで答えていれば、次の問いから。keep は、答えるたび（端末に覚える）、answered は、3つとも答えたとき（記録を送りはじめる）、done は「引退カードへ」を押したとき。返すのは、止める関数。
 * 答えは少し見せてから、ひとりでに次の問いへ進む（答えの言葉を押しても進む）。
 */
export function playQuiz(root: HTMLElement, parts: QuizParts, { keep, answered, done }: QuizCalls): () => void {
  const { c, choices, kept, duck, sound } = parts;
  const questions = quizQuestions(c, choices);
  const picked: string[] = [...kept];
  const board = root.querySelector<HTMLElement>('[data-quiz-board]')!;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** 3つとも答えたあとの、まとめ。 */
  const finish = (): void => {
    const hits = questions.filter((question, at) => isHit(question, picked[at] ?? '')).length;
    board.innerHTML = enPunct(endHtml(parts, slotsHtml(questions, picked, questions.length), { hits, all: questions.length }));
    board.querySelector('[data-end-next]')!.addEventListener('click', done, { once: true });
  };
  /** 次の問いか、まとめへ。 */
  const next = (): void => {
    clearTimeout(timer);
    // 答えの言葉まで送った画面を、上にもどす
    window.scrollTo({ top: 0 });
    const question = questions[picked.length];
    if (question) ask(question);
    else finish();
  };
  /** ひとりでに次へ。進んだすぐあとは、少しのあいだ押せない。 */
  const slip = (): void => {
    next();
    const rows = board.querySelector<HTMLElement>('.quiz-rows');
    if (!rows) return;
    rows.inert = true;
    timer = setTimeout(() => {
      rows.inert = false;
    }, QUIZ_MS.guard);
  };
  const pick = (question: Question, id: string): void => {
    const ok = isHit(question, id);
    picked.push(id);
    keep(picked);
    sound(ok ? 'reward' : 'sulk');
    showAnswer(board, question, { id, duck: duck(ok ? 'joy' : 'droopy'), slots: slotsHtml(questions, picked, picked.length - 1) });
    const say = board.querySelector<HTMLElement>('[data-quiz-next]')!;
    say.addEventListener('click', next, { once: true });
    say.focus({ preventScroll: true });
    say.scrollIntoView({ block: 'nearest' });
    timer = setTimeout(slip, answerMs(question, id));
    const quiz = quizOf(picked);
    if (quiz) answered(quiz);
  };
  const ask = (question: Question): void => {
    board.innerHTML = enPunct(questionHtml(question, duck('run1'), slotsHtml(questions, picked, picked.length)));
    for (const button of board.querySelectorAll<HTMLButtonElement>('[data-row]')) {
      button.addEventListener('click', () => pick(question, button.dataset.row ?? ''), { once: true });
    }
    // 2つ目からは、キーボードの場所を、新しい問いへ移す
    if (picked.length > 0) board.querySelector<HTMLElement>('.quiz-ask')!.focus({ preventScroll: true });
  };
  next();
  return () => {
    clearTimeout(timer);
  };
}
