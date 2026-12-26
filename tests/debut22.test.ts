/**
 * デビュー戦（D405。持ち主の「初戦は他のカモもデビュー戦にしたほうがいい」）: 版22の卵の1戦目は、相手のカモもみんな初出走。
 */
import { describe, expect, it } from 'vitest';
import { isDebutRace } from '../src/core/duckyoung.ts';
import { advance, newCareer, nextField, simulateRace, type Career, type Entrant } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, YOUNG_RULES } from '../src/core/duckrules.ts';

const DAY = rulesFrom(YOUNG_RULES);
const OLD_DAY = dayBeforeRules(YOUNG_RULES);
const KEYS = Array.from({ length: 40 }, (_, k) => `debut${String(k)}`);

/** 次のレースの、相手のカモ。 */
const rivals = (c: Career, key: string): Entrant[] => nextField(c, key, 'run').field.filter((duck) => !duck.isPlayer);
/** 1戦（4着）走ったカモ。 */
const second = (key: string): Career => advance(newCareer(DAY, key), { stage: 'maiden', place: 4, training: 'rest', splits: [] });

describe('デビュー戦（D405）', () => {
  it('1戦目の相手は、みんな 0戦0勝（近走もない）', () => {
    for (const key of KEYS) for (const duck of rivals(newCareer(DAY, key), key)) expect(duck.record).toEqual({ runs: 0, wins: 0, main: null, recent: [] });
  });

  it('2戦目からと、前の日の卵は、前のまま（走ったことのある相手がいる）', () => {
    expect(KEYS.some((key) => rivals(second(key), key).some((duck) => duck.record!.runs > 0))).toBe(true);
    expect(KEYS.some((key) => rivals(newCareer(OLD_DAY, key), key).some((duck) => duck.record!.runs > 0))).toBe(true);
  });

  it('戦績は見え方だけで、走りは変わらない', () => {
    const { field, option } = nextField(newCareer(DAY, 'same'), 'same', 'run');
    const run = (ducks: Entrant[]) => simulateRace(ducks, option.seed, option.course, option.weather, false, option.going ?? 'ryo', YOUNG_RULES).order;
    expect(run(field)).toEqual(run(field.map((duck) => ({ ...duck, record: { runs: 9, wins: 5, main: null } }))));
  });

  it('デビュー戦は、版22の卵の未勝利戦の1戦目だけ', () => {
    const c = newCareer(DAY, 'k');
    expect(isDebutRace(DAY, 'maiden', 0)).toBe(true);
    expect(isDebutRace(DAY, 'maiden', 1)).toBe(false);
    expect(isDebutRace(DAY, 'kessho', 0)).toBe(false);
    expect(isDebutRace(OLD_DAY, 'maiden', 0)).toBe(false);
    // その日のみんなの予想レースなど、上のクラスから始まる組は前のまま
    expect(rivals({ ...c, stage: 'kessho' }, 'k').some((duck) => duck.record!.runs > 0)).toBe(true);
  });
});
