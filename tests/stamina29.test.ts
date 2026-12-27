/**
 * 育てるとスタミナもつく決まり（決まりの版29。D428）のテスト。
 * 持ち主の「その形で作って」（スタミナも育つように）と「格上に挑むでもスタミナがつくように入れてください」。
 */
import { describe, expect, it } from 'vitest';
import { cpuSumsFor } from '../src/core/duckcpusum.ts';
import { favoriteForm, favoriteSum } from '../src/core/duckfavorite.ts';
import { cardGain, planCards } from '../src/core/duckplan.ts';
import { simOdds } from '../src/core/duckodds.ts';
import type { Plan } from '../src/core/duckplanrules.ts';
import { advance, coursesFor, newCareer, nextField, raceOptions, type Career, type Entrant, type RaceRecord, type RaceResult } from '../src/core/duckrace.ts';
import { placeReason } from '../src/core/duckreason.ts';
import { dayBeforeRules, rulesFor, rulesFrom, STAMINA_RULES } from '../src/core/duckrules.ts';
import { staminaAfter } from '../src/core/duckstamina.ts';
import { howPlan } from '../src/web/duck/how-plan.ts';
import { planCardsHtml, staminaNews } from '../src/web/duck/plan-view.ts';
import { placeRowsHtml } from '../src/web/duck/reason-view.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

const DAY = rulesFrom(STAMINA_RULES);
const OLD_DAY = dayBeforeRules(STAMINA_RULES);
const BEFORE = STAMINA_RULES - 1;
const KEY = 'stamina-key';

/** G1 のクラスで3戦を走ったカモ。 */
const duck = (day = DAY): Career => ({
  ...newCareer(day, KEY),
  stage: 'kessho',
  races: [1, 1, 1].map((place): RaceRecord => ({ stage: 'junkessho', place, training: 'run', splits: [] })),
});
/** その札で、place 着に走ったあとの、スタミナの伸び。 */
function gained(plan: Plan, place: number, day = DAY): number {
  const before = duck(day);
  return advance(before, { stage: 'g2', place, training: 'run', splits: [], plan }, false).ability.stamina - before.ability.stamina;
}

describe('スタミナの伸び（版29）', () => {
  it('2026-12-28 の卵から', () => {
    expect(rulesFor('2026-12-27')).toBeLessThan(STAMINA_RULES);
    expect(rulesFor('2026-12-28')).toBe(STAMINA_RULES);
  });
  it('「きたえる」と「格上に挑む」でつく。着順では変わらない。「勝ちにいく」ではつかない', () => {
    expect(gained('drill', 8)).toBeCloseTo(0.3);
    expect(gained('up', 8)).toBeCloseTo(0.2);
    expect(gained('up', 1)).toBeCloseTo(0.2);
    expect(gained('win', 1)).toBe(0);
  });
  it('前の決まりの卵では、つかない', () => {
    for (const plan of ['drill', 'up', 'win'] as const) expect(gained(plan, 1, OLD_DAY)).toBe(0);
    expect(staminaAfter(BEFORE, 6, 'drill')).toBe(6);
  });
  it('上限（9.5）で止まる。生まれつき上限より高ければ、下がらない', () => {
    expect(staminaAfter(STAMINA_RULES, 9.4, 'drill')).toBe(9.5);
    expect(staminaAfter(STAMINA_RULES, 10, 'drill')).toBe(10);
  });
});

describe('相手の強さ（版29）', () => {
  it('L から上の相手と、KAMO DERBY の相手が、少し強い。未勝利戦は前のまま', () => {
    const [now, old] = [cpuSumsFor(STAMINA_RULES)!, cpuSumsFor(BEFORE)!];
    expect(now.maiden).toBe(old.maiden);
    for (const grade of ['yosen', 'junkessho', 'g2', 'kessho'] as const) expect(now[grade], grade).toBeGreaterThan(old[grade]);
    expect(cpuSumsFor(STAMINA_RULES, true)!.kessho).toBeGreaterThan(cpuSumsFor(BEFORE, true)!.kessho);
  });
  it('クラスが上がるほど強く、今日の強敵は G1 の相手の平均より強い', () => {
    const now = cpuSumsFor(STAMINA_RULES)!;
    const sums = [now.maiden, now.yosen, now.junkessho, now.g2, now.kessho, favoriteSum(STAMINA_RULES)];
    expect(sums).toEqual(sums.toSorted((a, b) => a - b));
    expect(new Set(sums).size).toBe(sums.length);
    expect(favoriteSum(BEFORE)).toBe(26);
  });
});

/** 区間の能力の合計。 */
const total = (entrant: { ability: { run: number; swim: number; fly: number } }): number => entrant.ability.run + entrant.ability.swim + entrant.ability.fly;
/** 数の平均。 */
const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
/** その格のレースの、相手の出走表（種を変えて60回分）。 */
function rivalsOf(c: Career, grade: string): Entrant[] {
  const fields = Array.from({ length: 60 }, (_, k) => {
    const option = raceOptions(c, KEY).find((x) => (x.grade ?? c.stage) === grade)!;
    return nextField(c, KEY, 'run', { ...option, seed: option.seed + k }).field;
  });
  return fields.flat().filter((x) => !x.isPlayer);
}
/** KAMO CUP の出走権を、12戦目でとったカモ（早くとると KAMO DERBY になる）。 */
const finalist = (day: string): Career => ({
  ...duck(day),
  races: Array.from({ length: 12 }, (_, k): RaceRecord => ({ stage: 'kessho', place: k === 11 ? 1 : 2, training: 'run', splits: [] })),
});

describe('相手の強さが、出走表にも入る（版29）', () => {
  it('G1: 今日の強敵は 28、ほかの相手は平均 27 ほど', () => {
    const rivals = rivalsOf(duck(), 'kessho');
    for (const x of rivals.filter((entrant) => entrant.favorite)) expect(total(x)).toBeGreaterThanOrEqual(favoriteSum(STAMINA_RULES) - 0.01);
    expect(rivals.some((x) => x.favorite)).toBe(true);
    expect(mean(rivals.filter((x) => !x.favorite).map((x) => total(x)))).toBeGreaterThan(26);
  });
  it('KAMO CUP の名物のカモも、前の決まりより強い（G1 の相手より弱くしない）', () => {
    const [now, old] = [DAY, OLD_DAY].map((day) => mean(rivalsOf(finalist(day), 'kessho').map((x) => total(x))));
    expect(raceOptions(finalist(DAY), KEY)[0]!.cup).toBe(0);
    expect(old!).toBeLessThan(25);
    expect(now!).toBeGreaterThan(26);
  });
  it('前に G1 を勝った、人のカモの強敵も 28', () => {
    expect(total({ ability: favoriteForm({ run: 6, swim: 6, fly: 6, stamina: 6 }, undefined, favoriteSum(STAMINA_RULES)) })).toBeCloseTo(28);
  });
  it('予想オッズは、育ててついたスタミナも見る（前の決まりでは、いつも卵の平均で見る）', () => {
    const option = raceOptions(duck(), KEY)[0]!;
    const field = nextField(duck(), KEY, 'run', option).field;
    const oddsWith = (stamina: number, rules: number): number => {
      const view = field.map((x) => (x.isPlayer ? { ...x, ability: { ...x.ability, run: 9, swim: 9, fly: 9, stamina } } : x));
      return simOdds(view, option.course, option.weather, 'ryo', rules, option.seed)[view.findIndex((x) => x.isPlayer)]!;
    };
    expect(oddsWith(9.5, STAMINA_RULES)).toBeLessThan(oddsWith(5, STAMINA_RULES));
    expect(oddsWith(9.5, BEFORE)).toBe(oddsWith(5, BEFORE));
  });
});

/** 札3枚の HTML。 */
const cardsHtml = (c: Career): string =>
  planCardsHtml(
    planCards(c, KEY).map((card) => ({ card, gain: cardGain(c, card), head: '', course: '', fit: '', favorite: '', risk: '' })),
    null,
    null,
  );
/** 札 plan の中の文。 */
const cardText = (html: string, plan: Plan): string => html.split('data-plan="').find((x) => x.startsWith(plan)) ?? '';

describe('スタミナの見せ方（版29）', () => {
  it('つく札に「スタミナもつく」。つかない札と、前の決まりの札には出さない', () => {
    const html = cardsHtml(duck());
    expect(cardText(html, 'drill')).toContain('スタミナもつく');
    expect(cardText(html, 'up')).toContain('スタミナもつく');
    expect(cardText(html, 'win')).not.toContain('スタミナ');
    expect(cardsHtml(duck(OLD_DAY))).not.toContain('スタミナ');
  });
  it('練習のあとにも「スタミナもついた」', () => {
    expect(staminaNews(duck(), 'drill')).toContain('スタミナもついた');
    expect(staminaNews(duck(), 'win')).toBe('');
    expect(staminaNews(duck(OLD_DAY), 'drill')).toBe('');
  });
  it('着順のわけの「くわしく」に、スタミナの順番。スタミナの差で負けたら、つけ方も言う', () => {
    const course = coursesFor(DAY, 'kessho').find((x) => x.segments.length === 2)!;
    const field = Array.from({ length: 8 }, (_, i) => ({
      name: `カモ${String(i)}`,
      cond: i === 0 ? 0.1 : 0,
      tactic: 'jizai',
      ability: { run: 7, swim: 7, fly: 7, stamina: i === 0 ? 6 : 9, quirk: 'majime', weather: 'kaze' },
    })) as unknown as Entrant[];
    const table = field.map((_, i) => (i === 0 ? [16, 16, 16] : [15 + i / 100, 15 + i / 100, 15 + i / 100]));
    const result = { order: [1, 2, 3, 4, 5, 6, 7, 0], pace: 'mid', effects: [], events: [], table } as unknown as RaceResult;
    const reason = placeReason(field, result, 0, course, 'hare', null, { rules: STAMINA_RULES });
    expect(reason.staminaRank).toEqual({ rank: 8, level: 'bad' });
    expect(reason.fact).toContain('スタミナの差');
    expect(reason.tip?.text).toBe('スタミナは、「きたえる」か、格上や G1 に挑むとつく');
    expect(placeRowsHtml(reason, course)).toMatch(/スタミナ.*8番目.*「きたえる」か、格上や G1 に挑むとつく/s);
    const old = placeReason(field, result, 0, course, 'hare', null, { rules: BEFORE });
    expect(old.tip?.text).not.toContain('スタミナ');
    expect(placeRowsHtml(old, course)).toMatch(/スタミナ.*8番目/s);
    expect(placeRowsHtml(old, course)).not.toContain('とつく');
  });
  it('遊び方にも書いてある（日本語と英語）。前の決まりの卵には書かない', () => {
    expect(howPlan(false, STAMINA_RULES)).toContain('スタミナもつく');
    expect(howPlan(true, STAMINA_RULES)).toContain('stamina');
    expect(howPlan(false, BEFORE)).not.toContain('スタミナ');
    for (const en of [false, true]) for (const rules of [BEFORE, STAMINA_RULES]) expect(howPlan(en, rules)).not.toContain('@');
  });
  it('英語もある', () => {
    for (const text of [
      'スタミナもつく',
      'スタミナもついた',
      'スタミナは、「きたえる」か、格上や G1 に挑むとつく',
      '終わりまで速さを保つ力',
      '終わりまで速さを保つ力。「きたえる」か、格上や G1 に挑むとつく',
    ])
      expect(toEnglish(text), text).not.toBe(text);
  });
});
