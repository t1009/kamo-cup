/**
 * クラスごとに分けたレース名（決まりの版21。D401。持ち主の「クラスによって重複するのはちがう」「大賞典もあっていいかな。G2とかに」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { cpuRecord, makeAbility, newCareer, raceOptions, raceTitle, rng, type Career, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, RACE_NAME_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { GRADE_RACES, gradeTitle, OLD_RACE_PREFIX } from '../src/core/duckracename.ts';
import { missingChars } from '../src/pixel/text.ts';

/** 名前のあるクラス。 */
const NAMED = ['yosen', 'junkessho', 'g2', 'kessho'] as const;
/** クラスの、すべての名前（日本語か英語）。 */
const namesOf = (stage: (typeof NAMED)[number], en = false): string[] => GRADE_RACES[stage].map((_, k) => raceTitle(stage, gradeTitle(k), en)!);
/** そのクラスにいる、2戦目からのカモ。 */
const at = (stage: Stage, key: string, date: string): Career => ({
  ...newCareer(date, key),
  stage,
  races: [{ stage: 'maiden', place: 2, training: 'run', splits: [], plan: 'win' }],
});

describe('クラスごとのレース名（D401）', () => {
  it('「〇〇」は、どのクラスとも重ならない（日本語も英語も）', () => {
    for (const lang of [0, 1] as const) {
      const heads = NAMED.flatMap((s) => GRADE_RACES[s].map((x) => x[lang]));
      expect(new Set(heads).size).toBe(heads.length);
    }
  });

  it('後ろで格が分かる。L はステークス・G3 は賞・G2 は記念か大賞典・G1 は大賞', () => {
    for (const x of namesOf('yosen')) expect(x).toMatch(/ステークス$/);
    for (const x of namesOf('junkessho')) expect(x).toMatch(/[^大]賞$/);
    for (const x of namesOf('g2')) expect(x).toMatch(/(記念|大賞典)$/);
    for (const x of namesOf('kessho')) expect(x).toMatch(/大賞$/);
    expect(namesOf('g2').filter((x) => x.endsWith('大賞典')).length).toBeGreaterThanOrEqual(5);
    expect(namesOf('g2').filter((x) => x.endsWith('記念')).length).toBeGreaterThanOrEqual(5);
  });

  it('1つのクラスに10以上。ドット文字で書けて、長すぎない。「馬」の字を使わない', () => {
    for (const s of NAMED) {
      expect(GRADE_RACES[s].length).toBeGreaterThanOrEqual(10);
      for (const x of namesOf(s)) {
        expect(missingChars(x), x).toEqual([]);
        expect(x.length, x).toBeLessThanOrEqual(10);
        expect(x).not.toContain('馬');
      }
    }
  });

  it('版21の卵の札は、そのレースの格の名前。同じ表の中で重ならない', () => {
    const seen = new Set<string>();
    for (const stage of NAMED)
      for (let k = 0; k < 40; k++) {
        const c = at(stage, `n${String(k)}`, rulesFrom(RACE_NAME_RULES));
        const names = raceOptions({ ...c, races: Array.from({ length: 1 + (k % 9) }, () => c.races[0]!) }, `n${String(k)}`).map((o) => {
          const grade = o.grade ?? stage;
          const name = raceTitle(grade, o.title)!;
          expect(namesOf(grade as 'g2')).toContain(name);
          seen.add(name);
          return name;
        });
        expect(new Set(names).size).toBe(names.length);
      }
    expect([...seen].some((x) => x.endsWith('大賞典'))).toBe(true);
  });

  it('未勝利戦には名前がない（格上の L だけ）', () => {
    const c = at('maiden', 'm', rulesFrom(RACE_NAME_RULES));
    for (const o of raceOptions(c, 'm')) expect(o.title === undefined).toBe(o.grade !== 'yosen');
  });

  it('CPU の主な勝ちも、そのクラスの名前', () => {
    for (let seed = 1; seed < 60; seed++) {
      const main = cpuRecord('kessho', makeAbility(rng(seed), 6), seed, RACE_NAME_RULES).main!;
      expect(namesOf('junkessho')).toContain(raceTitle(main.stage, main.title));
    }
  });

  it('前の日までの卵の名前と、前に残した記録の名前は変わらない', () => {
    expect(raceTitle('g2', 3)).toBe('青葉記念');
    expect(raceTitle('g2', 27)).toBe('青葉記念');
    expect(raceTitle('kessho', 13, true)).toBe('Leek Field Grand Prix');
    for (let k = 0; k < 20; k++)
      for (const o of raceOptions(at('junkessho', `b${String(k)}`, dayBeforeRules(RACE_NAME_RULES)), `b${String(k)}`))
        expect(o.title).toBeLessThan(OLD_RACE_PREFIX.length);
  });
});
