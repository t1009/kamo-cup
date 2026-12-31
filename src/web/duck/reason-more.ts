/**
 * 着順のわけ（src/core/duckreason.ts）に渡す、走ったあとのカモから分かること（D453）:
 * 次も G1 のクラスか・仕上げになる区間・読みメモの「得意」・いちばん強い1戦だったか。
 */
import { g1CourseOf, POLISH, polishOf, runsIn } from '../../core/duckgoal.ts';
import { memoOf } from '../../core/duckplan.ts';
import { SECTIONS, type Career, type retireRisk } from '../../core/duckrace.ts';
import type { ReasonMore } from '../../core/duckreason.ts';
import { atPeak } from './growth-view.ts';

/** 「これは運。選び方のせいではない」を、もう言わない、それまでに走った数。 */
const SEASONED_RACES = 5;

/** before は走る前、after は走ったあとのカモ。risk は、次のレースの引退の予告。 */
export function afterRace(
  before: Career,
  after: Career,
  risk: ReturnType<typeof retireRisk>,
): Pick<ReasonMore, 'debut' | 'seasoned' | 'g1' | 'good' | 'peak' | 'risk'> {
  const { sections } = memoOf(after);
  const course = g1CourseOf(after.date);
  const polish = polishOf(after) < POLISH.max ? SECTIONS.filter((s) => runsIn(course, s)) : [];
  return {
    debut: before.races.length === 0,
    seasoned: before.races.length >= SEASONED_RACES,
    peak: atPeak(before),
    risk: risk?.kind ?? null,
    good: SECTIONS.filter((s) => sections[s].grade === '◎' && sections[s].sure),
    ...(after.stage === 'kessho' ? { g1: { polish } } : {}),
  };
}
