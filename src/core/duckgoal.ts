/**
 * G1 のコースと「G1 の仕上げ」（決まりの版25。D415。持ち主の「育成方針が一辺倒になっちゃう」）。
 * その日の G1 はどれも同じコースで、2戦目から（はじめての1羽は4戦目から。D417）見える。そこに出る区間を「きたえる」と仕上げがたまり、G1 でだけ速くなる。
 * 区間を選べるだけだと「いつも苦手をきたえる」がいちばんよいままだった（G1 に出るころには、どの育て方でも能力が上限の近くにそろうため）。
 * 版34（D455）からは、その日で1つではなく、卵ごと・挑むたびに変わる（挑むまでは変わらないので、準備ができる）。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { coursesFor, type Course } from './duckcourse.ts';
import { AIM_RULES, DAY_MS, rulesOf, TRIES_RULES } from './duckrules.ts';
import { g1Tried } from './ducktries.ts';

/** コースを選ぶときの歩幅。コースの数（15。版31からは27）と互いに素なので、ひとめぐりするまで同じコースが出ない。 */
const COURSE_STEP = 7;
/** 次の卵・次の挑戦で、コースを進める歩幅（版34。D455）。どちらもコースの数（27）と互いに素。挑戦のほうは、出る区間がいちばん入れかわる数にした。 */
const EGG_STEP = 11;
const TRY_STEP = 5;

/** その日（卵の日）の G1 のコース（版33まで。版34からは、その日の1羽目の、はじめの G1）。 */
export function g1CourseOf(date: string, shift = 0): Course {
  const pool = coursesFor(date, 'kessho');
  return pool[((Date.parse(date) / DAY_MS) * COURSE_STEP + shift) % pool.length]!;
}

/** その日の、eggNo 番目（0から）の卵の、はじめの G1 のコース。 */
export const firstG1Course = (date: string, eggNo: number): Course => g1CourseOf(date, rulesOf({ date }) < TRIES_RULES ? 0 : eggNo * EGG_STEP);

/** そのカモが次に挑む G1 のコース（版33までは、その日はどれも同じ）。 */
export const nextG1Course = (c: Pick<Trained, 'date' | 'eggNo' | 'races'>): Course =>
  rulesOf(c) < TRIES_RULES ? g1CourseOf(c.date) : g1CourseOf(c.date, c.eggNo * EGG_STEP + g1Tried(c.races) * TRY_STEP);

/** そのコースに出る区間か。 */
export const runsIn = (course: Course, section: string): boolean => course.segments.some((g) => g.kind === section);

/** 仕上げの数の上限と、1つごとに G1 で足す調子（速さの割合。きたえた疲れは -0.1。版33からは、疲れの数で -0.04〜-0.16）。シミュレーションで決めた。tries は、G1 に3回しか挑めない版34から（D455）。 */
export const POLISH = { max: 3, cond: 0.055, tries: 0.075 } as const;

/** 仕上げを数えるのに見るもの（Career）。 */
interface Trained {
  date: string;
  eggNo: number;
  races: readonly { stage: string; cup?: number; plan?: string; training: string }[];
}

/** いまの仕上げの数（版24までは、いつも 0）。 */
export function polishOf(c: Trained): number {
  if (rulesOf(c) < AIM_RULES) return 0;
  const course = nextG1Course(c);
  return Math.min(POLISH.max, c.races.filter((x) => x.plan === 'drill' && runsIn(course, x.training)).length);
}

/** その決まりの、仕上げ1つの強さ。 */
const polishStep = (rules: number): number => (rules < TRIES_RULES ? POLISH.cond : POLISH.tries);

/** 仕上げで、このレースに足す調子（G1 だけ。最後の1戦の KAMO DERBY・KAMO CUP には足さない）。 */
export const polishCond = (c: Trained, race: { grade?: string; cup?: number }): number =>
  race.grade === 'kessho' && race.cup === undefined ? polishOf(c) * polishStep(rulesOf(c)) : 0;
