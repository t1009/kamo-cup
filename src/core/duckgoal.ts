/**
 * 今日の G1 のコースと「G1 の仕上げ」（決まりの版25。D415。持ち主の「育成方針が一辺倒になっちゃう」）。
 * その日の G1 はどれも同じコースで、2戦目から（はじめての1羽は4戦目から。D417）見える。そこに出る区間を「きたえる」と仕上げがたまり、G1 でだけ速くなる。
 * 区間を選べるだけだと「いつも苦手をきたえる」がいちばんよいままだった（G1 に出るころには、どの育て方でも能力が上限の近くにそろうため）。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { coursesFor, type Course } from './duckcourse.ts';
import { AIM_RULES, DAY_MS, rulesOf } from './duckrules.ts';

/** コースを選ぶときの歩幅。コースの数（15。版31からは27）と互いに素なので、ひとめぐりするまで同じコースが出ない。 */
const COURSE_STEP = 7;

/** その日（卵の日）の G1 のコース。 */
export function g1CourseOf(date: string): Course {
  const pool = coursesFor(date, 'kessho');
  return pool[((Date.parse(date) / DAY_MS) * COURSE_STEP) % pool.length]!;
}

/** そのコースに出る区間か。 */
export const runsIn = (course: Course, section: string): boolean => course.segments.some((g) => g.kind === section);

/** 仕上げの数の上限と、1つごとに G1 で足す調子（速さの割合。きたえた疲れは -0.1。版33からは、疲れの数で -0.04〜-0.16）。シミュレーションで決めた。 */
export const POLISH = { max: 3, cond: 0.055 } as const;

/** 仕上げを数えるのに見るもの（Career）。 */
interface Trained {
  date: string;
  races: readonly { plan?: string; training: string }[];
}

/** いまの仕上げの数（版24までは、いつも 0）。 */
export function polishOf(c: Trained): number {
  if (rulesOf(c) < AIM_RULES) return 0;
  const course = g1CourseOf(c.date);
  return Math.min(POLISH.max, c.races.filter((x) => x.plan === 'drill' && runsIn(course, x.training)).length);
}

/** 仕上げで、このレースに足す調子（G1 だけ。最後の1戦の KAMO DERBY・KAMO CUP には足さない）。 */
export const polishCond = (c: Trained, race: { grade?: string; cup?: number }): number =>
  race.grade === 'kessho' && race.cup === undefined ? polishOf(c) * POLISH.cond : 0;
