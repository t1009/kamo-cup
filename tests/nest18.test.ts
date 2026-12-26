/**
 * 巣の卵（決まりの版18。D396。持ち主の「血統のシステム要らない」「卵の種類には、〜が得意とかが確定してる」「前の卵での成績に準じて若干有利に」）のテスト。
 */
import { heirNames } from '../src/core/duckname.ts';
import { describe, expect, it } from 'vitest';
import { bestAt, nestEggOf, starsOf, type NestEgg, type Stars } from '../src/core/ducknest.ts';
import { SECTIONS, newCareer, type Career, type RaceRecord, type Section, type Stage } from '../src/core/duckrace.ts';
import { rulesFor, rulesFrom } from '../src/core/duckrules.ts';

const DAY = rulesFrom(18);
/** 1戦の記録。 */
const rec = (stage: Stage, place: number, cup?: number): RaceRecord => ({
  stage,
  place,
  training: 'rest',
  splits: [1, 1, 1],
  ...(cup === undefined ? {} : { cup }),
});
/** 巣の卵。 */
const egg = (section: Section, stars: Stars): NestEgg => ({ id: 7, name: 'オヤガモ', look: 3, section, stars });
/** 陸・水・空の合計。 */
const total = (c: Career): number => c.egg.run + c.egg.swim + c.egg.fly;
/** 試す鍵の数。 */
const KEYS = 60;
/** 星の数ごとの、強さの合計に足す分。 */
const BONUS: Record<Stars, number> = { 0: 0, 1: 0.3, 2: 0.6, 3: 1 };

describe('巣の卵の名前の案（D396）', () => {
  it('残したカモの名前を受け継ぐ。「二世」などは重ねない。8文字まで', () => {
    expect(heirNames('ガー子')).toEqual(['ガー子二世', 'ガー子ジュニア', 'ガー子の子']);
    expect(heirNames('ガー子二世')).toEqual(['ガー子ジュニア', 'ガー子の子']);
    expect(heirNames('ガー子の子')).toEqual(['ガー子二世', 'ガー子ジュニア']);
    expect(heirNames('タマゴマルオー')).toEqual([]);
  });
});

describe('巣の卵（版18。D396）', () => {
  it('2026-12-26 の卵から使える', () => {
    expect(rulesFor(DAY)).toBeGreaterThanOrEqual(18);
    expect(DAY).toBe('2026-12-26');
  });

  it('星は、重賞を勝つと1・G1 を勝つと2・KAMO CUP で優勝すると3。重賞を勝っていなければ0', () => {
    expect(starsOf([rec('maiden', 1), rec('yosen', 1), rec('junkessho', 2)])).toBe(0);
    expect(starsOf([rec('junkessho', 1)])).toBe(1);
    expect(starsOf([rec('g2', 1), rec('kessho', 2)])).toBe(1);
    expect(starsOf([rec('junkessho', 1), rec('kessho', 1), rec('kessho', 4, 0)])).toBe(2);
    expect(starsOf([rec('kessho', 1), rec('kessho', 1, 0)])).toBe(3);
  });

  it('残る卵は、引退したときにいちばん速かった区間の卵。重賞を勝っていなくても、星のない卵が残る（D408）', () => {
    const c = { ability: { run: 4, swim: 9.5, fly: 9 }, races: [rec('g2', 1)], name: 'ミズ', look: 12 };
    expect(nestEggOf(5, c)).toEqual({ id: 5, name: 'ミズ', look: 12, section: 'swim', stars: 1 });
    expect(nestEggOf(5, { ...c, races: [rec('maiden', 6)] })).toEqual({ id: 5, name: 'ミズ', look: 12, section: 'swim', stars: 0 });
  });

  it('決まった区間が、ただ1つのいちばん得意になる。合計は変わらない', () => {
    expect(bestAt({ run: 7, swim: 3, fly: 5 }, 'swim')).toEqual({ run: 3, swim: 7, fly: 5 });
    expect(bestAt({ run: 6, swim: 6, fly: 3 }, 'fly')).toEqual({ run: 3, swim: 5, fly: 7 });
    expect(bestAt({ run: 5, swim: 5, fly: 5 }, 'run')).toEqual({ run: 6, swim: 4, fly: 5 });
  });

  it.each(SECTIONS)('%s の卵から生まれたカモは、どの卵でもその区間がいちばん得意', (s) => {
    for (let k = 0; k < KEYS; k++) {
      const a = newCareer(DAY, `nest-${String(k)}`, 0, { nest: egg(s, 1) }).egg;
      for (const other of SECTIONS) if (other !== s) expect(a[s]).toBeGreaterThan(a[other]);
    }
  });

  it.each([0, 1, 2, 3] as const)('星%dの卵は、その分だけ合計が大きい（能力の上限10に当たるカモのほか）', (stars) => {
    for (let k = 0; k < KEYS; k++) {
      const born = newCareer(DAY, `nest-${String(k)}`);
      if (Math.max(...SECTIONS.map((s) => born.egg[s])) > 9) continue;
      const plain = total(born);
      expect(total(newCareer(DAY, `nest-${String(k)}`, 0, { nest: egg('run', stars) })) - plain).toBeCloseTo(BONUS[stars], 5);
    }
  });

  it('その日の2羽目からの卵にも使える（D408。持ち主の「特殊な卵は毎回出てもいい」）', () => {
    for (let k = 0; k < KEYS; k++) {
      const born = newCareer(DAY, `nest-${String(k)}`, 2, { nest: egg('fly', 3) });
      for (const other of ['run', 'swim'] as const) expect(born.egg.fly).toBeGreaterThan(born.egg[other]);
      expect(born.lineage?.nest?.section).toBe('fly');
    }
  });
});
