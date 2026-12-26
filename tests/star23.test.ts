/**
 * のちの G1 級（版23。D406。持ち主の「低いクラスにも、ごくまれに、のちに G1 を勝つカモが出る」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { advance, newCareer, nextField, raceOptions, simulateRace, type Career, type Entrant, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, STAR_RULES } from '../src/core/duckrules.ts';
import { STAR_CHANCE, withStars } from '../src/core/duckstar.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';

const DAY = rulesFrom(STAR_RULES);
const OLD_DAY = dayBeforeRules(STAR_RULES);

/** そのクラスのカモの出走表を n 回作る（raced はそこまでに走った数）。 */
function fields(n: number, stage: Stage, raced: number, day = DAY): { c: Career; key: string; field: Entrant[] }[] {
  return Array.from({ length: n }, (_, k) => {
    const key = `star${String(k)}`;
    let c = newCareer(day, key);
    if (raced > 0) c = { ...advance(c, { stage: 'maiden', place: 4, training: 'rest', splits: [] }), stage };
    return { c, key, field: nextField(c, key, 'run').field };
  });
}
/** 相手のカモのうち、のちの G1 級の割合。 */
function rate(list: ReturnType<typeof fields>): number {
  const rivals = list.flatMap(({ field }) => field.filter((x) => !x.isPlayer));
  return rivals.filter((x) => x.star).length / rivals.length;
}

describe('のちの G1 級（D406）', () => {
  it('ごくまれに、決めた確率で出る（デビュー戦・未勝利戦・L・重賞）', () => {
    for (const [stage, raced, chance] of [
      ['maiden', 0, STAR_CHANCE.debut],
      ['yosen', 1, STAR_CHANCE.yosen],
      ['junkessho', 1, STAR_CHANCE.junkessho],
    ] as const) {
      const n = 6000;
      const seats = n * (stage === 'junkessho' ? 7 : 5);
      const spread = 4 * Math.sqrt((chance * (1 - chance)) / seats);
      expect(Math.abs(rate(fields(n, stage, raced)) - chance), stage).toBeLessThan(spread);
    }
    // 現実の割合: デビューしたうち G1 を勝つのは 300〜450 に1つ
    expect(1 / STAR_CHANCE.debut).toBeGreaterThan(300);
    expect(1 / STAR_CHANCE.debut).toBeLessThan(450);
  });

  it('2戦目からの未勝利戦と G2 も、決めた確率。人のカモと自分のカモの枠には入らない', () => {
    const seat = { ability: newCareer(DAY, 'seat').ability, cond: 0, name: 'カモ', lane: 1, look: 0 };
    for (const [grade, chance] of [
      ['maiden', STAR_CHANCE.maiden],
      ['g2', STAR_CHANCE.g2],
    ] as const) {
      const [races, seats] = [40_000, 5];
      let hits = 0;
      for (let k = 0; k < races; k++)
        hits += withStars(
          Array.from({ length: seats }, () => ({ ...seat })),
          grade,
          1,
          k * 7919,
        ).filter((x: Entrant) => x.star).length;
      const n = races * seats;
      expect(Math.abs(hits / n - chance), grade).toBeLessThan(4 * Math.sqrt(chance / n));
    }
    const taken: Entrant[] = [
      { ...seat, isPlayer: true },
      { ...seat, owner: 'となりの人' },
      { ...seat, own: true },
    ];
    for (let k = 0; k < 20_000; k++) expect(withStars(taken, 'g2', 1, k).some((x) => x.star)).toBe(false);
  });

  it('KAMO DERBY と KAMO CUP には出ない', () => {
    for (const cup of [0, DERBY_CUP])
      for (let k = 0; k < 200; k++) {
        const c = newCareer(DAY, `cup${String(k)}`);
        const option = { ...raceOptions(c, `cup${String(k)}`)[0]!, grade: 'g2' as const, cup };
        expect(nextField(c, `cup${String(k)}`, 'run', option).field.some((x) => x.star)).toBe(false);
      }
  });

  it('G1 と、前の日の卵には出ない（G1 には今日の強敵がいる）', () => {
    // 版24（D410）の G1 のクラスは、G1 が3つ目の札
    for (const { c, key } of fields(300, 'kessho', 1)) expect(nextField(c, key, 'run', raceOptions(c, key)[2]).field.some((x) => x.star)).toBe(false);
    expect(rate(fields(1500, 'yosen', 1, OLD_DAY))).toBe(0);
  });

  it('いないレースの出走表は、前の版と同じ（ほかの乱数をずらさない）', () => {
    const list = fields(300, 'yosen', 1).filter(({ field }) => !field.some((x) => x.star));
    for (const { c, key, field } of list.slice(0, 50)) expect(nextField({ ...c, date: OLD_DAY }, key, 'run', raceOptions(c, key)[0]).field).toEqual(field);
    expect(list.length).toBeGreaterThan(250);
  });

  it('デビュー戦では、7割ほど勝つ（現実に 2・3歳の G1 を勝った 78 のうち、57 がデビュー戦を勝っている）。1羽目の卵でも、2羽目からの卵でも', () => {
    for (const eggNo of [0, 1]) {
      let [found, wins] = [0, 0];
      for (let k = 0; k < 40_000; k++) {
        const key = `star${String(k)}`;
        const c = newCareer(DAY, key, eggNo);
        const { field, option } = nextField(c, key, 'run');
        if (!field.some((x) => x.star)) continue;
        found++;
        const { order } = simulateRace(field, option.seed, option.course, option.weather, false, option.going ?? 'ryo', STAR_RULES);
        if (field[order[0]!]!.star) wins++;
      }
      expect(found).toBeGreaterThan(300);
      expect(wins / found, String(eggNo)).toBeGreaterThan(0.63);
      expect(wins / found, String(eggNo)).toBeLessThan(0.83);
    }
  });

  it('戦績はほとんど負けなし。デビュー戦では、ほかと同じ初出走', () => {
    const stars = fields(4000, 'yosen', 1).flatMap(({ field }) => field.filter((x) => x.star));
    expect(stars.length).toBeGreaterThan(20);
    for (const { record } of stars) expect(record!.runs - record!.wins).toBeLessThanOrEqual(1);
    const debut = fields(3000, 'maiden', 0).flatMap(({ field }) => field.filter((x) => x.star));
    expect(debut.length).toBeGreaterThan(5);
    expect(debut.every((x) => x.record?.runs === 0)).toBe(true);
  });
});
