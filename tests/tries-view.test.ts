/**
 * G1 に挑めるのは3回まで（決まりの版34。D455）の見せ方のテスト: 帯の「G1 の挑戦 あと2回」・「最後の G1」の札・負けたあとの1行・引退の決まりの文・次の G1 のコース。
 */
import { describe, expect, it } from 'vitest';
import { courseLength, coursesFor } from '../src/core/duckcourse.ts';
import { firstG1Course, nextG1Course } from '../src/core/duckgoal.ts';
import { cardGain, planCards } from '../src/core/duckplan.ts';
import { advance, kamoCupOnly, newCareer, retireRisk, SECTION_LABEL, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { dayBeforeRules, nextDay, rulesFrom, rulesOf, TRIES_RULES } from '../src/core/duckrules.ts';
import { USUAL_POWER, winBars } from '../src/core/duckwinrate.ts';
import { g1Closer } from '../src/web/duck/closer-view.ts';
import { finalAskHtml } from '../src/web/duck/final-view.ts';
import { dayGoalHtml, goalOf, goalStripHtml } from '../src/web/duck/goal-view.ts';
import { howPlan } from '../src/web/duck/how-plan.ts';
import { howGraded, howRetire } from '../src/web/duck/how-rules.ts';
import { planCardsHtml } from '../src/web/duck/plan-view.ts';
import { retireRuleText } from '../src/web/duck/retire-view.ts';
import { riskLine } from '../src/web/duck/status.ts';
import { triesNews } from '../src/web/duck/tries-view.ts';

const DAY = rulesFrom(TRIES_RULES);
const OLD_DAY = dayBeforeRules(TRIES_RULES);
const KEY = 'tries-view';
/** G1 のクラスに上がるまでの戦数。 */
const CLASS_RACES = 4;

/** 1戦の記録。 */
const ran = (stage: RaceRecord['stage'], place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({
  stage,
  place,
  training: 'rest',
  splits: [],
  ...extra,
});
/** 記録の並びを走ったカモ。 */
function duck(day: string, ...races: RaceRecord[]): Career {
  let c = newCareer(day, KEY);
  for (const race of [ran('maiden', 1), ran('yosen', 1), ran('junkessho', 2), ran('junkessho', 1), ...races]) c = advance(c, race, false);
  return c;
}
/** その着順で G1 を走った、G1 のクラスのカモ。 */
const after = (...places: number[]): Career => duck(DAY, ...places.map((place) => ran('kessho', place)));
/** 出走前の帯。 */
const strip = (c: Career, show = true): string => goalStripHtml(goalOf(c, show)!);
/** 3枚の札。 */
const cards = (c: Career): string =>
  planCardsHtml(
    planCards(c, KEY).map((card) => ({ card, gain: cardGain(c, card), head: '', course: '', favorite: '', risk: '' })),
    null,
    goalOf(c),
  );

/** 「G1 に挑む」の札の、勝ちやすさ（力は、G1 のクラスのふつう）。 */
const bars = (c: Career): number =>
  winBars(
    { ...c, ability: { ...c.ability, run: USUAL_POWER.kessho, swim: USUAL_POWER.kessho, fly: USUAL_POWER.kessho } },
    { plan: 'up' },
    { fit: null, told: false },
  );

describe('出走前の帯と札（D455）', () => {
  it('G1 のクラスでは、挑めるのがあと何回かを出す。引退がかかった日も出す', () => {
    expect(strip(after())).toMatch(/挑戦.*data-tries="3".*あと3回/s);
    expect(strip(after(2))).toMatch(/data-tries="2".*あと2回.*data-polish=/s);
    expect(strip(after(2, 3), false)).toMatch(/data-tries="1".*あと1回/s);
    expect(strip(after(2, 3), false)).not.toContain('data-polish=');
  });

  it('G1 のクラスに上がるまでは、最初の G1 のコース。前の日までの卵は、今日の G1 のまま', () => {
    const young = newCareer(DAY, KEY);
    expect(strip(young)).toContain('最初の G1');
    expect(strip(young)).not.toContain('data-tries');
    expect(strip(young, false)).toBe('');
    expect(strip(duck(OLD_DAY, ran('kessho', 2)))).toContain('今日の G1');
    expect(strip(duck(OLD_DAY, ran('kessho', 2)))).not.toContain('data-tries');
  });

  it('3回目の札だけ「最後の G1」', () => {
    expect(cards(after(2))).toContain('G1 に挑む');
    expect(cards(after(2, 3))).toContain('最後の G1');
    expect(cards(after(2, 3))).not.toContain('G1 に挑む');
  });

  it('仕上げが3つそろうと、G1 の勝ちやすさが2つ上がる', () => {
    const start = after();
    const section = nextG1Course(start).segments[0]!.kind;
    const ready = duck(DAY, ...Array.from({ length: 3 }, () => ran('g2', 3, { training: section, plan: 'drill' })), ran('junkessho', 3, { plan: 'win' }));
    expect([bars(start), bars(ready)]).toEqual([1, 3]);
  });
});

describe('負けたあとの1行（D455）', () => {
  it('挑んだあとだけ、あと何回かと、次のコースを言う', () => {
    const [before, now] = [after(), after(2)];
    const sections = new Set(nextG1Course(now).segments.map((g) => SECTION_LABEL[g.kind]));
    const news = triesNews(before, now);
    expect(news).toMatch(/G1 の挑戦.*あと2回/s);
    for (const s of sections) expect(news.split('次のコース').at(-1)).toContain(s);
    expect(triesNews(before, duck(DAY, ran('junkessho', 2)))).toBe('');
  });

  it('あと1回になったら「次が最後の G1」。引退した・最後の1戦だけが残ったあとと、前の日までの卵には出さない', () => {
    expect(triesNews(after(2), after(2, 3))).toContain('次が最後の G1');
    expect(triesNews(after(2, 3), after(2, 3, 2))).toBe('');
    expect(triesNews(after(1, 3), after(1, 3, 2))).toBe('');
    expect(triesNews(duck(OLD_DAY), duck(OLD_DAY, ran('kessho', 2)))).toBe('');
  });
});

describe('決まりの文（D455）', () => {
  it('G1 のクラスの引退の決まりは、挑める回数で言い、4着以下のことは言わない', () => {
    expect(retireRuleText(after(2))).toMatch(/G1 に挑めるのは、あと2回/);
    expect(retireRuleText(after(2))).not.toContain('4着以下');
    expect(retireRuleText(duck(OLD_DAY, ran('kessho', 2)))).not.toContain('挑めるのは');
  });

  it('G1 を勝って出走権があるときは、残りの回数で連勝をねらえると言う。使いきったら、残っているレースの名前を正しく言う', () => {
    expect(finalAskHtml(after(1), false)).toMatch(/G1 にあと2回挑めます/);
    expect(finalAskHtml(after(1, 2, 2), true)).toContain('KAMO DERBY だけが残っています');
  });

  it('遊び方のページは、卵の日の決まりに合う', () => {
    const [now, old] = [rulesOf({ date: DAY }), rulesOf({ date: OLD_DAY })];
    for (const [en, tries, varied] of [
      [false, /3回/, /挑むたびに/],
      [true, /3 times|3 tries/, /after each try/],
    ] as const) {
      expect(howRetire(en, now)).toMatch(tries);
      expect(howRetire(en, now)).not.toEqual(howRetire(en, old));
      expect(howGraded(en, now)).toMatch(varied);
      expect(howGraded(en, old)).not.toMatch(varied);
      expect(howPlan(en, now)).not.toMatch(/今日の G1|today's G1/);
      expect(howPlan(en, old)).toMatch(/今日の G1|today's G1/);
    }
  });

  it('卵の画面と引退のあとは、その卵の最初の G1 のコース', () => {
    expect(dayGoalHtml('today', DAY, 1)).toMatch(/この卵の、最初の G1/);
    expect(dayGoalHtml('today', DAY, 1)).toContain(firstG1Course(DAY, 1).name);
    expect(dayGoalHtml('tomorrow', DAY)).toMatch(/明日の0時の卵の、最初の G1/);
    expect(dayGoalHtml('tomorrow', DAY)).toContain(firstG1Course(nextDay(DAY), 0).name);
    expect(dayGoalHtml('today', OLD_DAY)).toContain('今日の G1');
  });
});

/** G1 のクラスに上がってから G3 を走って n 戦にしたカモで、そのあと places の順に G1 を走る。 */
const veteran = (n: number, ...places: number[]): Career =>
  duck(DAY, ...Array.from({ length: n - CLASS_RACES }, () => ran('junkessho', 3)), ...places.map((place) => ran('kessho', place)));

describe('走れる残りが少ない日（レビューの指摘。D455）', () => {
  it('今日のカモの画面では、あと1回でも「勝てなければ引退」と言わない（G3・G2 も選べる）。G1 の札でだけ言う', () => {
    expect(riskLine(after(2, 3))).toBe('');
    expect(riskLine(after(2, 3), 'kessho')).toContain('勝てなければ');
  });

  it('最後の1戦だけが残ったら、「あと2回」と言わない', () => {
    for (const n of [18, 19]) {
      const [before, now] = [veteran(n), veteran(n, 1)];
      expect(kamoCupOnly(now)).toBe(true);
      expect(triesNews(before, now)).toBe('');
    }
  });

  it('残りの戦数より多い回数は言わない', () => {
    expect(strip(veteran(18))).toContain('data-tries="2"');
    expect(strip(veteran(19))).toContain('data-tries="1"');
    expect(cards(veteran(19))).toContain('最後の G1');
    expect(finalAskHtml(veteran(17, 1), false)).toMatch(/G1 にあと1回挑めます/);
  });

  it('20戦目の前の予告は、これまでどおり「勝てなければ」（G1 を勝てば、最後の1戦がある）', () => {
    expect(retireRisk(veteran(19))).toEqual({ kind: 'lose', from: 2 });
  });

  it('長さのちがう G1 どうしでは、「1着に近づいた」とくらべない', () => {
    const pool = coursesFor(DAY, 'kessho');
    /** 長さ meters の G1 を、1着と margin の差で負けた1戦。 */
    const lost = (meters: number, margin: number): RaceRecord => ran('kessho', 3, { margin, course: pool.find((x) => courseLength(x) === meters)!.id });
    expect(g1Closer(duck(DAY, lost(240, 0.3), lost(120, 0.1)))).toBe('');
    expect(g1Closer(duck(DAY, lost(240, 0.3), lost(240, 0.1)))).toContain('近づいた');
  });
});
