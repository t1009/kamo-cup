/**
 * コンピューターの予想オッズ（D266。持ち主の「出てくるオッズに関しては信憑性を感じない」）のテスト。
 * 前は記者の印から作った見物人の人気（それらしい数字）だった。→ 出走表のレースを何度か走らせて、勝つ見こみからオッズを出す。
 * 自分のカモは、隠れた得意がオッズから読めないように、平らな能力で見る（記者の印と同じ考え方。D140）。
 */
import { describe, expect, it } from 'vitest';
import { ODDS_PAYBACK, ODDS_MIN, oddsMarks, simOdds } from '../src/core/duckodds.ts';
import { newCareer, nextField, raceOptions, type Entrant } from '../src/core/duckrace.ts';

/** G1 クラスのカモの出走表（自分のカモと7羽）。 */
function g1Field(key: string) {
  const c = { ...newCareer('2026-11-23', key), stage: 'kessho' as const };
  const opt = raceOptions(c, key)[0]!;
  return { field: nextField(c, key, 'run', opt).field, opt };
}

/** オッズを出す（そのレースの種とは別の種で走らせる）。 */
const oddsOf = (field: Entrant[], opt: ReturnType<typeof g1Field>['opt']) => simOdds(field, opt.course, opt.weather, opt.going ?? 'ryo', 3, opt.seed);

describe('コンピューターの予想オッズ（D266）', () => {
  it('強いカモほどオッズが低い（能力をうんと上げたカモが、いちばん人気）', () => {
    const { field, opt } = g1Field('odds1');
    const k = field.findIndex((e) => !e.isPlayer);
    const strong = field.map((e, i) =>
      i === k ? { ...e, ability: { ...e.ability, run: e.ability.run + 4, swim: e.ability.swim + 4, fly: e.ability.fly + 4 } } : e,
    );
    const odds = oddsOf(strong, opt);
    expect(Math.min(...odds)).toBe(odds[k]);
    expect(odds[k]!).toBeLessThan(2);
  });

  it('同じ出走表なら、いつも同じオッズ。どれも下限より上で、合わせた見こみは払い戻し率くらい', () => {
    const { field, opt } = g1Field('odds2');
    const a = oddsOf(field, opt);
    expect(oddsOf(field, opt)).toEqual(a);
    for (const o of a) expect(o).toBeGreaterThanOrEqual(ODDS_MIN);
    const p = a.reduce((s, o) => s + ODDS_PAYBACK / o, 0);
    expect(p).toBeGreaterThan(0.85);
    expect(p).toBeLessThan(1.2);
  });

  it('自分のカモの隠れた得意（区間の並び・得意な天気）は、オッズに出ない', () => {
    const { field, opt } = g1Field('odds3');
    const me = field.findIndex((e) => e.isPlayer);
    const a = field[me]!.ability;
    const shuffled = field.map((e, i) =>
      i === me ? { ...e, ability: { ...a, run: a.fly, swim: a.run, fly: a.swim, weather: a.weather === 'ame' ? ('hare' as const) : ('ame' as const) } } : e,
    );
    expect(oddsOf(shuffled, opt)[me]).toBe(oddsOf(field, opt)[me]);
  });
});

describe('印はオッズの順・人気のぶれ（D272）', () => {
  it('印は予想オッズの低い順に ◎○▲△（同じオッズなら前の枠から）。5番目からは印なし', () => {
    expect(oddsMarks([3.6, 99.9, 1.1, 95.6, 57.7, 55.7])).toEqual(['○', '', '◎', '', '△', '▲']);
    expect(oddsMarks([2, 2, 5])).toEqual(['◎', '○', '▲']);
  });

  it('いちばん強いカモが9割勝つ出走表でも、予想オッズは 1.2 倍より上（人気のぶれ。持ち主の「1.1倍は偏りすぎ」）', () => {
    const { field, opt } = g1Field('odds4');
    const k = field.findIndex((e) => !e.isPlayer);
    const strong = field.map((e, i) =>
      i === k ? { ...e, ability: { ...e.ability, run: e.ability.run + 6, swim: e.ability.swim + 6, fly: e.ability.fly + 6 } } : e,
    );
    expect(oddsOf(strong, opt)[k]!).toBeGreaterThan(1.2);
  });
});

describe('自分の選び方でオッズが変わらない（D272）', () => {
  it('自分のカモの作戦・調子（調教とエサとやる気）を変えても、オッズは同じ（持ち主の「作戦を変えるとオッズが変わるとバレちゃう」）', () => {
    const { field, opt } = g1Field('odds5');
    const me = field.findIndex((e) => e.isPlayer);
    const base = oddsOf(field, opt);
    for (const tactic of ['nige', 'oikomi', 'senko'] as const) {
      const changed = field.map((e, i) => (i === me ? { ...e, tactic, cond: e.cond + 0.08 } : e));
      expect(oddsOf(changed, opt)).toEqual(base);
    }
  });
});
