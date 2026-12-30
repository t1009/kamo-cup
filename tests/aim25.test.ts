/**
 * きたえる区間を自分で選ぶ・今日の G1 のコース・G1 の仕上げ（決まりの版25。D415。持ち主の「育成方針が一辺倒になっちゃう」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { SECTIONS, type Section } from '../src/core/duckcourse.ts';
import { g1CourseOf, polishCond, polishOf, POLISH } from '../src/core/duckgoal.ts';
import { memoOf, planCards, planChoices, type PlanCard } from '../src/core/duckplan.ts';
import { advance, FOOD_LABEL, newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { planGrow } from '../src/core/duckplanrules.ts';
import { AIM_RULES, dayBeforeRules, nextDay, rulesFrom } from '../src/core/duckrules.ts';
import { playTurn, prepareTurn, validChoice, type TurnChoice } from '../src/core/duckturn.ts';
import { weakest } from '../src/core/ducknest.ts';
import { replayTurns } from '../src/server/kamo.ts';
import { tipsFor } from '../src/web/duck/ads.ts';
import { aimButtonsHtml, dayGoalHtml, goalNoteHtml, goalOf, goalStripHtml, polishNews, type Goal } from '../src/web/duck/goal-view.ts';
import { eggTips, pageHtml } from '../src/web/duck/pages.ts';
import { planFeel } from '../src/web/duck/plan-view.ts';

const DAY = rulesFrom(AIM_RULES);
const OLD_DAY = dayBeforeRules(AIM_RULES);
const KEY = 'aim-key';
/** G1 のコースの種類（2区間が12・1区間が3）。 */
const G1_COURSES = 15;
/** 試す鍵の数。 */
const KEYS = 60;

/** day から n 日あとの日付。 */
function later(day: string, n: number): string {
  let d = day;
  for (let k = 0; k < n; k++) d = nextDay(d);
  return d;
}
/** 1戦の記録。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [], plan: 'win', ...more });
/** そのクラスにいるカモ。 */
const at = (stage: Stage, races: RaceRecord[] = [rec('maiden', 3)], day = DAY): Career => ({ ...newCareer(day, KEY), stage, races });
/** その札。 */
const card = (c: Career, plan: PlanCard['plan'], key = KEY): PlanCard => planCards(c, key).find((x) => x.plan === plan)!;
/** 札の手順。 */
const choice = (d: PlanCard): TurnChoice => ({ plan: d.plan, option: d.option, training: d.training, food: d.food });
/** その日の G1 に出る区間と、出ない区間。 */
const goals = (day: string): { on: Section[]; off: Section[] } => {
  const kinds = new Set(g1CourseOf(day).segments.map((g) => g.kind));
  return { on: SECTIONS.filter((s) => kinds.has(s)), off: SECTIONS.filter((s) => !kinds.has(s)) };
};
/** 「きたえる」を、その区間で n 回走った記録。 */
const drilled = (training: Section, n: number): RaceRecord[] => Array.from({ length: n }, () => rec('yosen', 3, { plan: 'drill', training }));

/** その札の伸びの倍率が、前の決まりの何倍か。 */
const ratio = (plan: PlanCard['plan'], chance: boolean): number => planGrow(plan, chance, AIM_RULES) / planGrow(plan, chance, AIM_RULES - 1);
/** その区間のボタン（HTML）。 */
const button = (html: string, s: Section): string => html.split('<button').find((x) => x.includes(`data-aim="${s}"`))!;
/** 今日の G1 に出る区間を n 回きたえたカモの「今日の G1」。 */
function polished(n: number): Goal {
  const c = at('yosen', drilled(goals(DAY).on[0]!, n));
  return goalOf(c, memoOf(c))!;
}
/** 「今日の G1」の帯（HTML）。 */
const strip = (n: number): string => goalStripHtml(polished(n));
/** 札の下に出す、仕上げの説明（HTML）。 */
const note = (n: number): string => goalNoteHtml(polished(n));

describe('今日の G1 のコース（版25）', () => {
  it('その日の G1 の札は、だれの何戦目でも同じコース', () => {
    for (let k = 0; k < KEYS; k++) {
      const c = at('kessho', drilled('run', 2 + (k % 9)));
      expect(card(c, 'up', `g1-${String(k)}`).race.course.id).toBe(g1CourseOf(DAY).id);
    }
  });

  it('前の決まりの卵は、G1 のコースが戦ごとに変わる（再現が変わらない）', () => {
    const ids = Array.from({ length: 9 }, (_, k) => card(at('kessho', drilled('run', 2 + k), OLD_DAY), 'up').race.course.id);
    expect(new Set(ids).size).toBeGreaterThan(1);
  });

  it('3枚の札のコースは重ならない', () => {
    for (let n = 1; n < 18; n++)
      for (const eggNo of [0, 1, 2]) expect(new Set(planCards({ ...at('kessho', drilled('run', n)), eggNo }, KEY).map((d) => d.race.course.id)).size).toBe(3);
  });

  it('次の日は、月や年をまたいでも正しい', () => {
    expect([OLD_DAY, '2026-12-31', '2028-02-28'].map((d) => nextDay(d))).toEqual([DAY, '2027-01-01', '2028-02-29']);
  });

  it('日ごとに変わり、ひとめぐりするまで同じコースが出ない', () => {
    expect(new Set(Array.from({ length: G1_COURSES }, (_, k) => g1CourseOf(later(DAY, k)).id)).size).toBe(G1_COURSES);
  });
});

describe('きたえる区間を選ぶ（版25）', () => {
  it('陸・水・空のどれでも選べて、エサもその区間に合わせて変わる', () => {
    const c = at('maiden');
    const drills = planChoices(c, planCards(c, KEY)).filter((d) => d.plan === 'drill');
    expect(drills.map((d) => d.training)).toEqual([...SECTIONS]);
    expect(new Set(drills.map((d) => d.food)).size).toBeGreaterThan(1);
    for (const d of drills) expect(validChoice(c, KEY, choice(d))).toBe(true);
  });

  it('ほかの札の区間は選べない。エサだけ変えることもできない', () => {
    const c = at('maiden');
    const win = card(c, 'win');
    for (const training of SECTIONS.filter((s) => s !== win.training)) expect(validChoice(c, KEY, { ...choice(win), training })).toBe(false);
    const drill = choice(card(c, 'drill'));
    for (const food of Object.keys(FOOD_LABEL).filter((f) => f !== drill.food)) expect(validChoice(c, KEY, { ...drill, food })).toBe(false);
  });

  it('前の決まりの卵は、いちばん苦手な区間だけ', () => {
    const c = at('maiden', undefined, OLD_DAY);
    const drill = card(c, 'drill');
    expect(planChoices(c, [drill])).toEqual([drill]);
    const other = SECTIONS.find((s) => s !== weakest(c.ability))!;
    expect(validChoice(c, KEY, { ...choice(drill), training: other })).toBe(false);
  });

  it('選んだ区間だけが大きく伸びる。「きたえる」の伸びは前の決まりの7割で、ほかの札は同じ', () => {
    const c = at('yosen');
    for (const s of SECTIONS) {
      const { ability } = advance(c, rec('yosen', 3, { plan: 'drill', training: s }));
      expect(SECTIONS.filter((x) => ability[x] > c.ability[x])).toEqual([s]);
    }
    expect([ratio('drill', false), ratio('drill', true), ratio('win', false), ratio('up', false)].map((x) => x.toFixed(2))).toEqual([
      '0.70',
      '0.70',
      '1.00',
      '1.00',
    ]);
  });
});

describe('G1 の仕上げ（版25）', () => {
  const { on, off } = goals(DAY);
  it('今日の G1 に出る区間を「きたえる」と1つたまり、3つまで', () => {
    expect([0, 1, 2, 3, 5].map((n) => polishOf(at('yosen', drilled(on[0]!, n))))).toEqual([0, 1, 2, POLISH.max, POLISH.max]);
    expect(polishOf(at('yosen', drilled(off[0]!, 3)))).toBe(0);
    expect(polishOf(at('yosen', [rec('yosen', 3, { training: on[0]! })]))).toBe(0);
    expect(polishOf(at('yosen', drilled(on[0]!, 3), OLD_DAY))).toBe(0);
  });

  it('G1 でだけ、その分だけ速くなる（G2・G3・KAMO CUP では変わらない）', () => {
    /** 仕上げのあるカモの、その札のレースの調子の足し分。 */
    const gain = (plan: PlanCard['plan']): number => {
      const done = at('kessho', drilled(on[0]!, 2));
      const plain = { ...done, races: drilled(off[0]!, 2) };
      const d = choice(card(done, plan));
      const cond = (c: Career): number => prepareTurn(c, KEY, d).field.find((x) => x.isPlayer)!.cond;
      return cond(done) - cond(plain);
    };
    expect(gain('up')).toBeCloseTo(2 * POLISH.cond);
    expect(gain('win')).toBeCloseTo(0);
    const g1 = card(at('kessho'), 'up').race;
    expect(polishCond(at('kessho', drilled(on[0]!, 2)), { ...g1, cup: 0 })).toBe(0);
  });

  it('サーバーの再現は画面と同じ。人の相手として残す記録には、その日だけの仕上げを入れない', () => {
    let found = 0;
    for (let k = 0; k < KEYS * 5 && found < 3; k++) {
      const key = `ghost-${String(k)}`;
      let c: Career = { ...newCareer(DAY, key), name: 'テスト' };
      const turns: TurnChoice[] = [];
      while (c.stage !== 'retired' && !c.races.some((r) => r.stage === 'kessho')) {
        const cards = planChoices(c, planCards(c, key));
        const pick =
          cards.find((d) => d.race.grade === 'kessho') ??
          (c.races.length < 4 ? cards.find((d) => d.plan === 'drill' && d.training === on[0]) : undefined) ??
          cards[0]!;
        const turn = choice(pick);
        if (pick.race.grade === 'kessho' && polishOf(c) > 0) {
          const before = c;
          const mine = prepareTurn(before, key, turn).field.find((x) => x.isPlayer)!.cond;
          const { career, ghosts } = replayTurns(key, { date: DAY, eggNo: 0, name: 'テスト', turns: [...turns, turn] }, []);
          expect(career).toEqual(playTurn(before, key, turn).career);
          expect(mine - ghosts.at(-1)!.rival.cond).toBeCloseTo(polishOf(before) * POLISH.cond);
          found++;
        }
        turns.push(turn);
        c = playTurn(c, key, turn).career;
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('画面（版25）', () => {
  const { on, off } = goals(DAY);
  it('区間のボタンに、チャンスと「＋仕上げ」が正しく付く', () => {
    const c = at('yosen');
    const goal = goalOf(c, memoOf(c))!;
    const plain = aimButtonsHtml(goal, null);
    for (const s of on) expect(button(plain, s)).toContain('＋仕上げ');
    for (const s of off) expect(button(plain, s)).not.toContain('仕上げ');
    const kotsu = aimButtonsHtml(goal, { kind: 'kotsu', section: 'swim' });
    expect(SECTIONS.filter((s) => button(kotsu, s).includes('data-chance'))).toEqual(['swim']);
    const awase = aimButtonsHtml(goal, { kind: 'awase', pick: 0 });
    // 3つとも同じチャンスの日は、ボタンではなく札に1つ（D417）。伸びのメーターは3つとも4段
    expect(SECTIONS.filter((s) => button(awase, s).includes('data-chance'))).toEqual([]);
    for (const s of SECTIONS) expect(button(awase, s)).toContain('data-grow="4"');
  });

  it('帯はいつも1行。何をすればよいかは札の下に出し、始めたらしまう。3つたまったら、KAMO CUP のほうをすすめる', () => {
    for (const n of [0, 1, 3]) expect(strip(n)).toContain(`data-polish="${String(n)}"`);
    expect(strip(0)).not.toContain('G1 で速くなる');
    expect(note(0)).toContain('G1 で速くなる');
    expect(note(1)).toBe('');
    expect(note(3)).toMatch(/仕上げはじゅうぶん/);
  });

  it('前の決まりの卵には、帯もボタンも出さない。今日・明日の G1 も、版25の日だけ', () => {
    const old = at('yosen', undefined, OLD_DAY);
    expect(goalOf(old, memoOf(old))).toBeNull();
    expect(dayGoalHtml('today', OLD_DAY)).toBe('');
    expect(dayGoalHtml('tomorrow', OLD_DAY)).toContain(g1CourseOf(DAY).name);
    expect(dayGoalHtml('today', DAY)).toContain(g1CourseOf(DAY).name);
  });

  it('コツの日に、コツとちがう区間をきたえたら「コツをつかんだ」と言わない', () => {
    const event = { kind: 'kotsu', section: 'swim' } as const;
    expect(planFeel('drill', 'swim', event, null)).toContain('コツをつかんだ');
    expect(planFeel('drill', 'run', event, null)).not.toContain('コツ');
  });

  it('仕上げがたまった知らせは、たまったときだけ', () => {
    const c = at('yosen', drilled(on[0]!, 1));
    const full = at('yosen', drilled(on[0]!, 3));
    const old = at('yosen', [], OLD_DAY);
    expect(polishNews(goalOf(c, memoOf(c)), c, 'drill', on[0]!)).toContain('2/3');
    expect(polishNews(goalOf(c, memoOf(c)), c, 'drill', off[0]!)).toBe('');
    expect(polishNews(goalOf(c, memoOf(c)), c, 'win', on[0]!)).toBe('');
    expect(polishNews(goalOf(full, memoOf(full)), full, 'drill', on[0]!)).toBe('');
    expect(polishNews(goalOf(old, memoOf(old)), old, 'drill', on[0]!)).toBe('');
  });

  it('遊び方とコツは、卵の日の決まりに合う', () => {
    for (const en of [false, true]) {
      const page = (day: string): string => pageHtml('how', '', '', en, day);
      const said = en ? /today's G1/ : /今日の G1/;
      expect(page(DAY)).toMatch(said);
      expect(page(OLD_DAY)).not.toMatch(said);
      expect(page(DAY)).not.toMatch(/@[A-Z]+@/);
      expect(page(OLD_DAY)).not.toMatch(/@[A-Z]+@/);
    }
    expect(tipsFor(DAY).join('')).toContain('今日の G1');
    expect(tipsFor(OLD_DAY).join('')).not.toContain('今日の G1');
    expect(eggTips(DAY)).toContain('陸・水・空から選んだ区間');
    expect(eggTips(DAY)).not.toContain('苦手な区間が大きく伸びる');
    expect(eggTips(OLD_DAY)).toContain('苦手な区間が大きく伸びる');
  });
});
