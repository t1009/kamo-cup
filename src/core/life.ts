/**
 * 「競走ガモに生まれたら」（D430）: 名前から、KAMO CUP と同じレースの計算で、カモの一生を1つ走らせる。
 * 同じ名前と回（もう一度生まれた回数）なら、いつも同じ一生。画面（映像とカード）とサーバー（シェアの絵）が、同じ計算を使う。
 */
import { planCards, planChoices } from './duckplan.ts';
import { hashSeed, hasKamoCupTicket, newCareer, rng, type Career, type Happening, type RaceRecord } from './duckrace.ts';
import { playTurn, type TurnChoice, type TurnOutcome } from './duckturn.ts';

/**
 * どのカモもこの日に生まれる。日付で決まりの版が決まるので、日を固定しておけば、これから版が増えても、シェアしたリンクの一生は変わらない。
 * 2羽目からの卵として生むので、コースと相手は一羽ずつちがう。
 */
export const LIFE_DATE = '2026-12-28';
const LIFE_EGG_NO = 1;

/** 札を選ぶ割合（この数までは「勝ちにいく」、次の数までは「きたえる」、残りは「格上に挑む」）。 */
const PLAN_MIX = { win: 0.45, drill: 0.75 } as const;
/** KAMO CUP の出走権があるとき、その1戦で出る割合。 */
const CUP_CHANCE = 0.5;
/** 作戦（でたらめに選ぶ）。 */
const TACTICS = ['nige', 'jizai', 'sashi'] as const;

/** 一生の種（名前と、もう一度生まれた回数。1回目が 0）。 */
export interface LifeSeed {
  name: string;
  round: number;
}

/** 走らせ終わった一生。 */
export interface Life extends LifeSeed {
  career: Career;
  key: string;
  /** レースごとの、自分に起きたこと（居眠り・パン・転ぶなど）。 */
  happenings: string[][];
  /** レースごとの、走る前のカモと選んだ手順（映像のために走らせ直す）。 */
  steps: { before: Career; choice: TurnChoice }[];
}

/** 0〜1 の数から、方針（勝ちにいく・きたえる・格上に挑む）を選ぶ。 */
function planAt(roll: number): TurnChoice['plan'] {
  if (roll < PLAN_MIX.win) return 'win';
  return roll < PLAN_MIX.drill ? 'drill' : 'up';
}

/** 次の1戦の手順を、でたらめに選ぶ。 */
function pickChoice(career: Career, key: string, random: () => number): TurnChoice {
  const cup = hasKamoCupTicket(career) && random() < CUP_CHANCE;
  const cards = planChoices(career, planCards(career, key, cup));
  const plan = planAt(random());
  const wanted = cards.filter((x) => x.plan === plan);
  const pool = wanted.length > 0 ? wanted : cards;
  const card = pool[Math.floor(random() * pool.length)]!;
  const tactic = TACTICS[Math.floor(random() * TACTICS.length)]!;
  return { plan: card.plan, option: card.option, training: card.training, food: card.food, ...(career.races.length > 0 ? { tactic } : {}) };
}

/** 名前と回から、引退までを走らせる。 */
export function liveOut(name: string, round: number): Life {
  const key = `life:${name}:${String(round)}`;
  const random = rng(hashSeed(key));
  let career: Career = { ...newCareer(LIFE_DATE, key, LIFE_EGG_NO), name };
  const steps: Life['steps'] = [];
  const happenings: string[][] = [];
  while (career.stage !== 'retired') {
    const choice = pickChoice(career, key, random);
    steps.push({ before: career, choice });
    const turn = playTurn(career, key, choice);
    happenings.push(turn.result.effects.filter((x) => x.i === turn.me).map((x) => x.kind));
    career = turn.career;
  }
  return { name, round, career, key, happenings, steps };
}

/** at 番目（0 から）のレースを、位置の記録つきで走らせ直す（映像に描くため）。 */
export function replay(life: Life, at: number): TurnOutcome {
  const { before, choice } = life.steps[at]!;
  return playTurn(before, life.key, choice, true);
}

/** レースの格（見せ場を選ぶときの順。未勝利・L・G3・G2・G1・最後の1戦）。 */
const GRADE_RANK: Record<RaceRecord['stage'], number> = { maiden: 0, yosen: 1, junkessho: 2, g2: 3, kessho: 4, retired: 0 };
const CUP_RANK = 5;
/** 1戦の格。 */
const gradeOf = (race: RaceRecord): number => (race.cup === undefined ? GRADE_RANK[race.stage] : CUP_RANK);

/** 見せ場のほうが上か（勝ちが先・次に、勝ちどうしは格、負けどうしは着順。同じなら後のレース）。 */
function outshines(a: RaceRecord, b: RaceRecord): boolean {
  if ((a.place === 1) !== (b.place === 1)) return a.place === 1;
  return a.place === 1 ? gradeOf(a) >= gradeOf(b) : a.place <= b.place;
}

/** 一生でいちばんの見せ場のレース（0 から）。初戦は別に見せるので、2戦目から選ぶ。 */
export function bigRaceOf(life: Life): number {
  const { races } = life.career;
  let best = Math.min(1, races.length - 1);
  for (let k = best + 1; k < races.length; k++) if (outshines(races[k]!, races[best]!)) best = k;
  return best;
}

/** 起きたことの、ひとこと（あいだのレースの語りに使う。上にあるものを先に）。 */
const TROUBLE = {
  awake: '覚醒する',
  pan: 'パンに見とれる',
  zzz: 'スタートで寝ている',
  maigo: '道をまちがえる',
  trip: 'ころぶ',
  slip: 'すべる',
  gust: '突風にあう',
} as const satisfies Partial<Record<Happening, string>>;

/** そのレースで自分に起きたことの、ひとこと（なければ undefined）。 */
export function troubleOf(life: Life, at: number): string | undefined {
  const kinds = life.happenings[at] ?? [];
  return Object.entries(TROUBLE).find(([kind]) => kinds.includes(kind))?.[1];
}
