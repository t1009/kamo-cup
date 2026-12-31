/**
 * 疲れ（決まりの版33。D447）のテスト: きたえるとたまり、勝ちにいくと全部、格上に挑むと少し抜ける。疲れているほど遅い。重賞を勝ったあとの3枚の札は、G3・G2・G1。
 */
import { describe, expect, it } from 'vitest';
import { cardGain, planCards, type PlanCard } from '../src/core/duckplan.ts';
import { PLAN_EFFECT, type Plan } from '../src/core/duckplanrules.ts';
import { advance, newCareer, raceOptions, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { isWorn, TIRED_MAX, tiredCause, tiredCond, tiredEnd, tiredNow, tiredRan, tiredStep, tiredToday } from '../src/core/ducktired.ts';
import { planTurnCond } from '../src/core/duckturn.ts';

const DAY = rulesFrom(TIRED_RULES);
const OLD_DAY = dayBeforeRules(TIRED_RULES);
const KEY = 'tired-key';
/** 練習がうまくいく日も、いかない日も出る、カモの数。 */
const DUCKS = 60;

/** 札 plan で走った1戦の記録。 */
const ran = (plan: Plan, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage: 'yosen', place: 4, training: 'run', splits: [], plan, ...extra });
/** 1戦目のあと、plans の順に走ったカモ。 */
const after = (plans: readonly Plan[], day = DAY, stage: Career['stage'] = 'yosen'): Career => ({
  ...newCareer(day, KEY),
  stage,
  races: [ran('win'), ...plans.map((plan) => ran(plan))],
});
/** その順に走ったあとの疲れ。 */
const level = (...plans: Plan[]): number => tiredNow(after(plans));

describe('疲れのたまり方と抜け方（D447）', () => {
  it('きたえると2つたまる。4つまで', () => {
    expect([level(), level('drill'), level('drill', 'drill'), level('drill', 'drill', 'drill')]).toEqual([0, 2, TIRED_MAX, TIRED_MAX]);
  });

  it('勝ちにいくと全部、格上に挑むと1つだけ抜ける', () => {
    expect(level('drill', 'drill', 'win')).toBe(0);
    expect(level('drill', 'drill', 'up')).toBe(TIRED_MAX - 1);
    expect(level('drill', 'up', 'up', 'up')).toBe(0);
  });

  it('練習がうまくいった日（コツの日・併せ鴨・隠れたチャンス・大化け）は、たまらない', () => {
    const lucky: Partial<RaceRecord>[] = [{ practice: 'kotsu' }, { practice: 'awase' }, { lucky: 'hidden' }, { bake: true }];
    for (const extra of lucky) expect(tiredNow({ ...after([]), races: [ran('win'), ran('drill', extra)] })).toBe(0);
  });

  it('前の日までの卵には、疲れはたまらない', () => {
    expect(tiredNow(after(['drill', 'drill'], OLD_DAY))).toBe(0);
    expect(tiredCond(after(['drill', 'drill'], OLD_DAY), 'drill')).toBe(PLAN_EFFECT.drill.cond);
    expect(tiredCond(after(['drill', 'drill'], OLD_DAY), 'win')).toBe(0);
  });
});

describe('疲れと、その日の速さ（D447）', () => {
  it('疲れているほど、どの札でも遅い。きたえる日は、いつもさらに遅い', () => {
    const steps: Plan[][] = [[], ['drill', 'up'], ['drill'], ['drill', 'drill', 'up'], ['drill', 'drill']];
    for (const plan of ['win', 'drill', 'up'] as const) {
      const speeds = steps.map((plans) => tiredCond(after(plans), plan));
      expect(speeds).toEqual(speeds.toSorted((a, b) => b - a));
      expect(new Set(speeds).size).toBe(steps.length);
    }
    for (const plans of steps) expect(tiredCond(after(plans), 'drill')).toBeLessThan(tiredCond(after(plans), 'win'));
  });

  it('元気な日は、勝ちにいっても遅くならない。きたえる日の遅れも、前の決まりより軽い', () => {
    expect(tiredCond(after([]), 'win')).toBe(0);
    expect(tiredCond(after([]), 'drill')).toBeGreaterThan(PLAN_EFFECT.drill.cond);
    expect(tiredCond(after(['drill', 'drill']), 'drill')).toBeLessThan(PLAN_EFFECT.drill.cond);
  });

  it('練習がうまくいった日は、前から残っていた疲れの分だけを、負けたわけにする', () => {
    expect(tiredCause(after([]), ran('drill', { practice: 'kotsu' }))).toBe(0);
    expect(tiredCause(after(['drill']), ran('drill', { lucky: 'hidden' }))).toBe(tiredCond(after(['drill']), 'win'));
    expect(tiredCause(after([]), ran('drill'))).toBe(tiredCond(after([]), 'drill'));
    expect(tiredCause(after([], OLD_DAY), ran('drill', { practice: 'kotsu' }))).toBe(PLAN_EFFECT.drill.cond);
  });

  it('レースの計算に入っている', () => {
    const [fresh, worn] = [after([]), after(['drill', 'drill'])];
    const option = raceOptions(worn, KEY)[0]!;
    const race = { training: 'run' as const, plan: 'win' as const };
    // 出来事と G1 の仕上げは、戦数でちがうので、記録の並びだけを変えて比べる
    const rested: Career = { ...worn, races: [ran('win'), ran('drill'), ran('win')] };
    expect(tiredNow(fresh)).toBe(0);
    expect(planTurnCond(worn, option, race) - planTurnCond(rested, option, race)).toBeCloseTo(tiredCond(worn, 'win'));
  });
});

describe('絵に出す、その日の疲れ（D447）', () => {
  it('きたえる日は、今日たまる分も入れる。練習がうまくいった日と、版32までの卵では、足さない', () => {
    expect(tiredToday(after([]), 'drill', false)).toBe(2);
    expect(tiredToday(after(['drill']), 'drill', false)).toBe(TIRED_MAX);
    expect(tiredToday(after(['drill']), 'win', false)).toBe(2);
    expect(tiredToday(after([]), 'win', false)).toBe(0);
    expect(tiredToday(after([]), 'drill', true)).toBe(0);
    expect(tiredToday(after([], OLD_DAY), 'drill', false)).toBe(0);
  });

  it('大化けの日は、レースのあいだは疲れて見えて、結果の絵では元気', () => {
    const baked = ran('drill', { bake: true });
    expect([tiredRan(after([]), baked), tiredEnd(after([]), baked)]).toEqual([2, 0]);
    expect(tiredEnd(after([]), ran('drill'))).toBe(2);
  });

  it('札が「くたくた」のときだけ、絵の足どりも重い', () => {
    for (let tired = 0; tired <= TIRED_MAX; tired++) expect(isWorn(tired)).toBe(tiredStep(tired) === 2);
  });
});

/** 札とレースの格。 */
const grades = (day: string): string[] => planCards(after(['win'], day, 'kessho'), KEY).map((card: PlanCard) => `${card.plan}:${card.race.grade ?? ''}`);

describe('重賞を勝ったあとの3枚の札（D447）', () => {
  it('勝ちにいくは G3・きたえるは G2・G1 に挑むは G1', () => {
    expect(grades(DAY)).toEqual(['win:junkessho', 'drill:g2', 'up:kessho']);
    expect(grades(OLD_DAY)).toEqual(['win:g2', 'drill:junkessho', 'up:kessho']);
  });
});

/** きたえるの札の、負けやすさ。 */
const said = (c: Career): string =>
  cardGain(
    c,
    planCards(c, KEY).find((x) => x.plan === 'drill')!,
  ).tired;
/** 未勝利で、plans の順に走ったあとの、負けやすさ。 */
const maiden = (plans: readonly Plan[]): string => said(after(plans, DAY, 'maiden'));

describe('「きたえる」の札の、勝つ見こみのひとこと（D447）', () => {
  it('疲れているほど、負けやすいと言う', () => {
    expect([maiden([]), maiden(['drill']), maiden(['drill', 'drill'])]).toEqual(['little', 'half', 'below']);
  });

  it('本当に走ったあとの記録から、疲れがたまる。練習がうまくいった日だけ、たまらない', () => {
    const seen = { tires: 0, lucky: 0 };
    for (let k = 0; k < DUCKS; k++) {
      const c: Career = { ...newCareer(DAY, `${KEY}${String(k)}`), stage: 'maiden', races: [ran('win'), ran('win')] };
      const next = advance(c, ran('drill', { stage: 'maiden' }));
      const { practice, lucky, bake } = next.races.at(-1)!;
      const kind = practice || lucky || bake ? 'lucky' : 'tires';
      seen[kind]++;
      expect(tiredNow(next)).toBe(kind === 'lucky' ? 0 : 2);
    }
    expect(Math.min(seen.tires, seen.lucky)).toBeGreaterThan(0);
  });
});
