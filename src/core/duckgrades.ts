/**
 * 3枚の札のレースの格（決まりの版19。D397）と、G1 に出られる決まり（版24。D410。持ち主の「G1に毎回挑めちゃうとG3,G2の価値がない」）。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import type { Course } from './duckcourse.ts';
import { g1CourseOf } from './duckgoal.ts';
import type { Plan } from './duckplanrules.ts';
import { G1_LINE } from './duckprize.ts';
import { AIM_RULES, QUALIFY_RULES, rulesFor, YOUNG_RULES } from './duckrules.ts';
import { YOUNG_RACES } from './duckyoung.ts';

/** 札のレースの格。 */
type Grade = 'yosen' | 'junkessho' | 'g2' | 'kessho';
/** 格を決めるレース（duckrace.ts の RaceOption）。 */
interface Graded {
  course: Course;
  grade?: Grade;
  up?: true;
}

/** G1 に出られるカモの3枚の札（版24）: 「勝ちにいく」が G2・「きたえる」が G3・「G1 に挑む」が G1。 */
export const TRIO_GRADES: readonly (readonly [Plan, Grade])[] = [
  ['win', 'g2'],
  ['drill', 'junkessho'],
  ['up', 'kessho'],
];
/** G1 に出られるようになる、いちばん下の着順（版24。G3 は1着・G2 は2着まで）。 */
const QUALIFY_PLACE: Partial<Record<string, number>> = { junkessho: 1, g2: 2, kessho: 1 };
/** 未勝利戦と L の、格上のレースの格。 */
const UP_GRADE: Partial<Record<string, Grade>> = { maiden: 'yosen', yosen: 'junkessho' };

/** 札が、いつも G2・G3・G1 の3枚になるカモか（版24の、G1 のクラスのカモ）。 */
export const hasTrio = (rules: number, stage: string): boolean => rules >= QUALIFY_RULES && stage === 'kessho';

/** 重賞のクラスの、格上の札の格（版22・23の8戦目までは G1）。 */
const gradedUp = (rules: number, raced: number): Grade => (rules >= YOUNG_RULES && rules < QUALIFY_RULES && raced < YOUNG_RACES ? 'kessho' : 'g2');

/**
 * 重賞のカモが、このレースで G1 のクラスへ上がるか。版23までは、収得賞金（earn）がたまるか、格上の G1 を勝ったとき。
 * @param earn このレースの分も入れた収得賞金
 */
export function reachesG1(rules: number, earn: number, grade: string, place: number): boolean {
  if (rules >= QUALIFY_RULES) return place <= (QUALIFY_PLACE[grade] ?? 0);
  return earn >= G1_LINE || (grade === 'kessho' && place === 1);
}

/** 今日の G1 のコースにする（版25。D415）。ほかの札が同じコースなら、もとの G1 のコースと入れかえる。 */
function setTodaysG1(out: Graded[], date: string): void {
  const g1 = out.find((o) => o.grade === 'kessho');
  if (!g1) return;
  const today = g1CourseOf(date);
  const same = out.find((o) => o !== g1 && o.course.id === today.id);
  if (same) same.course = g1.course;
  g1.course = today;
}

/**
 * 3枚の札のレースの格を決める。2つがいまのクラス、3つ目が格上（版23までの G1 のクラスは上がないので、ひとつ下の G3）。
 * @param date 卵の日
 * @param raced そこまでに走った数
 */
export function setPlannedGrades(stage: string, out: Graded[], date: string, raced: number): void {
  const rules = rulesFor(date);
  if (hasTrio(rules, stage)) {
    for (const [k, [, grade]] of TRIO_GRADES.entries()) out[k]!.grade = grade;
    if (rules >= AIM_RULES) setTodaysG1(out, date);
    return;
  }
  if (stage === 'junkessho' || stage === 'kessho') for (const o of out) o.grade = stage;
  const last = out.at(-1)!;
  if (stage === 'kessho') last.grade = 'junkessho';
  else {
    last.up = true;
    last.grade = UP_GRADE[stage] ?? gradedUp(rules, raced);
  }
}
