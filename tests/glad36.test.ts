/**
 * 好きな天気で走ると、3戦めまでに必ず1度は楽しそうにする（決まりの版36。D462。持ち主の「はい、その形で作って」）のテスト。
 * 前は1戦ごとに3割の運まかせで、4羽に1羽が、楽しそうな日を一度も見せないまま引退していた。
 */
import { describe, expect, it } from 'vitest';
import { lifeClues } from '../src/core/duckclues.ts';
import { notFavorites, owesGlad } from '../src/core/duckglad.ts';
import { planCards, planChoices } from '../src/core/duckplan.ts';
import { newCareer, nextField, raceOptions, simulateRace, type Career, type RaceRecord, type Weather } from '../src/core/duckrace.ts';
import { dayBeforeRules, GLAD_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { isHappyLine } from '../src/core/ducktalk.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { tipsFor } from '../src/web/duck/ads.ts';
import { quizQuestions } from '../src/web/duck/quiz-view.ts';

const DAY = rulesFrom(GLAD_RULES);
const OLD_DAY = dayBeforeRules(GLAD_RULES);

/** その天気の1戦（happy は、楽しそうだったか）。 */
const run = (weather: Weather, happy = false): RaceRecord => ({
  stage: 'maiden',
  place: 3,
  weather,
  training: 'run',
  splits: [],
  clues: { weather, ...(happy && { happy: true as const }) },
});
/** 雨が好きなカモ。 */
function rainLover(races: RaceRecord[], day = DAY): Career {
  const c = newCareer(day, 'glad');
  return { ...c, races, ability: { ...c.ability, weather: 'ame' } };
}
/** 一生を走らせたカモ（札を順に選ぶ）。 */
function life(key: string, day: string): Career {
  let c: Career = { ...newCareer(day, key), name: 'モナカ' };
  while (c.stage !== 'retired') {
    const cards = planCards(c, key);
    const first = cards[c.races.length % cards.length]!;
    const { plan, option, training, food } = first.plan === 'drill' ? planChoices(c, [first])[c.races.length % 2]! : first;
    c = playTurn(c, key, { plan, option, training, food, ...(c.races.length > 0 ? { tactic: 'jizai' as const } : {}) }, true).career;
  }
  return c;
}

/** 好きな天気で3戦以上走ったのに、楽しそうな日がなかったカモの数。 */
const silent = (day: string): number =>
  Array.from({ length: 80 }, (_, k) => life(`glad${String(k)}`, day)).filter(({ ability, races }) => {
    const { runs, happy } = lifeClues(races).weather[ability.weather];
    return runs >= 3 && happy === 0;
  }).length;
/** 読み当ての、天気の問い。 */
const ask = (c: Career) => quizQuestions(c, ['majime'])[1]!;
/** デビュー戦の出走表を、自分の好きな天気の日にして、しるしのありなしで走らせる。 */
function debut(key: string) {
  const c = newCareer(DAY, key);
  const option = raceOptions(c, key)[0]!;
  const { field } = nextField(c, key, 'run', option);
  const me = field.findIndex(({ isPlayer }) => isPlayer);
  const mine = { ...field[me]!, ability: { ...field[me]!.ability, weather: option.weather } };
  const [plain, sure] = [mine, { ...mine, glad: true }].map((duck) =>
    simulateRace(field.with(me, duck), option.seed, option.course, option.weather, true, 'ryo', GLAD_RULES),
  );
  return { plain: plain!, sure: sure!, names: field.map(({ lane, name }) => `${String(lane)}番 ${name}`), me };
}

describe('必ず楽しそうにする日', () => {
  it('好きな天気の3戦めで、まだ1度も楽しそうにしていない日', () => {
    const c = rainLover([run('ame'), run('hare'), run('ame')]);
    expect(owesGlad(c, 'ame')).toBe(true);
    expect(owesGlad(c, 'hare')).toBe(false);
    expect(owesGlad(rainLover([run('ame'), run('hare')]), 'ame')).toBe(false);
  });
  it('もう楽しそうにしていれば、前のまま（運まかせ）', () => {
    expect(owesGlad(rainLover([run('ame', true), run('ame'), run('ame')]), 'ame')).toBe(false);
  });
  it('前の日の卵は、変わらない', () => {
    expect(owesGlad(rainLover([run('ame'), run('ame')], OLD_DAY), 'ame')).toBe(false);
  });
});

describe('レース', () => {
  it('しるしをつけると、自分のカモが楽しそうにする。着順・タイム・ほかの出来事は変わらない', () => {
    for (let k = 0; k < 60; k++) {
      const { plain, sure, names, me } = debut(`glad${String(k)}`);
      expect(sure.events.filter(({ text }) => isHappyLine(text, names[me]!))).toHaveLength(1);
      expect([sure.order, sure.finish, sure.track, sure.effects]).toEqual([plain.order, plain.finish, plain.track, plain.effects]);
      const [before, after] = [plain, sure].map(({ events }) => events.filter(({ text }) => !names.some((name) => isHappyLine(text, name))));
      expect(after).toEqual(before);
    }
  });
  it('一生を走らせると、好きな天気で3戦走ったカモは、みんな1度は楽しそうにする（前の日の卵には、しないカモもいる）', () => {
    expect(silent(DAY)).toBe(0);
    expect(silent(OLD_DAY)).toBeGreaterThan(0);
  });
});

describe('読み当て', () => {
  it('3戦走っても楽しそうでなかった天気は、好きな天気ではない', () => {
    const races = [run('hare'), run('hare'), run('hare'), run('ame'), run('ame'), run('kaze')];
    expect(notFavorites(rainLover(races))).toEqual(['hare']);
    expect(notFavorites(rainLover(races, OLD_DAY))).toEqual([]);
    expect(notFavorites(rainLover(races.slice(1)))).toEqual([]);
  });
  it('好きな天気を「ちがう」と言わない（本当に走らせたカモ）', () => {
    const ducks = Array.from({ length: 60 }, (_, k) => life(`not${String(k)}`, DAY));
    expect(ducks.filter((c) => notFavorites(c).includes(c.ability.weather))).toEqual([]);
    expect(ducks.some((c) => notFavorites(c).length > 0)).toBe(true);
  });
  it('楽しそうな日がなければ、決まりを言って、「ちがう」天気をうすくする', () => {
    const races = [run('hare'), run('hare'), run('hare'), run('ame')];
    const { lead, rows } = ask(rainLover(races));
    expect(lead).toBe('好きな天気の3戦めまでに、必ず楽しそうにする');
    expect(rows.map(({ id, count, out }) => [id, count, out])).toEqual([
      ['hare', '3戦で0回 → ちがう', true],
      ['ame', '1戦で0回', false],
      ['kaze', '0戦', false],
    ]);
    // 楽しそうな日があれば、音符を見れば分かるので、言わない
    expect(ask(rainLover([...races, run('ame', true)])).rows.some(({ out }) => out)).toBe(false);
    // 前の日の卵には、この決まりがない
    expect(ask(rainLover(races, OLD_DAY)).lead).toBe('楽しそうな日は、見られなかった');
  });
  it('ひとやすみのコツにも出す（この日の卵から）', () => {
    const tip = '好きな天気で走ると、3戦めまでに1度は楽しそうにする';
    expect(tipsFor(DAY)).toContain(tip);
    expect(tipsFor(OLD_DAY)).not.toContain(tip);
  });
});
