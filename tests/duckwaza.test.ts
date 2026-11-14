/**
 * わざ（遊んでいる途中で覚える特技）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, learnWaza, makeAbility, newCareer, raceOptions, rng, simulateRace, WAZA, WAZA_MAX, WAZA_NAME, WAZA_NOTE, type Ability, type Career, type Entrant, type RaceRecord, type Waza } from '../src/core/duckrace.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { missingChars } from '../src/pixel/text.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const rec = (over: Partial<RaceRecord>): RaceRecord => ({ stage: 'maiden', place: 4, training: 'rest', splits: [1, 1, 1], ...over });

describe('わざの覚え方', () => {
  const c = newCareer('2026-11-14', 'w');

  it('出来事ごとに覚える', () => {
    expect(learnWaza(c, rec({ weather: 'ame', place: 3 }))).toEqual(['amekosha']);
    expect(learnWaza(c, rec({ weather: 'ame', place: 4 }))).toEqual([]);
    expect(learnWaza(c, rec({ place: 1, margin: 0.3 }))).toEqual(['serikachi']);
    expect(learnWaza(c, rec({ place: 1, margin: 1.2 }))).toEqual([]);
    expect(learnWaza(c, rec({ firstBest: true, lastBest: true }))).toEqual(['suashi', 'dash']);
    expect(learnWaza({ ...c, races: [rec({ training: 'swim' })] }, rec({ training: 'swim' }))).toEqual(['mizukaki']);
    expect(learnWaza({ ...c, races: [rec({ place: 6 })] }, rec({ place: 2 }))).toEqual(['okiagari']);
    expect(learnWaza(c, rec({ stage: 'kessho' }))).toEqual(['oobutai']);
  });

  it('同じわざは2回覚えず、4つまで', () => {
    const full: Career = { ...c, waza: ['amekosha', 'dash', 'suashi', 'oobutai'] };
    expect(learnWaza(full, rec({ weather: 'kaze', place: 1 }))).toEqual([]);
    const three: Career = { ...c, waza: ['amekosha', 'dash', 'suashi'] };
    expect(learnWaza(three, rec({ weather: 'ame', place: 1, lastBest: true, firstBest: true, stage: 'kessho' }))).toEqual(['oobutai']);
    expect(WAZA_MAX).toBe(4);
  });

  it('遊ぶと、記録にわざがたまり、覚えたレースに印がつく', () => {
    let got = 0;
    for (let k = 0; k < 40; k++) {
      const key = `wz${k}`;
      let cc = newCareer('2026-11-14', key);
      for (let r = 0; cc.stage !== 'retired'; r++) {
        const t: TurnChoice = { option: raceOptions(cc, key).length - 1, training: r % 2 ? 'run' : 'swim', food: 'pan', ...(cc.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}) };
        cc = playTurn(cc, key, t).career;
      }
      const learned = cc.races.flatMap((x) => x.learned ?? []);
      expect(learned).toEqual(cc.waza);
      got += cc.waza!.length;
    }
    expect(got).toBeGreaterThan(20);
  });
});

describe('わざの効き目', () => {
  it('雨巧者は雨の日に着順がよくなる', () => {
    const avg = (waza: Waza[]) => {
      let sum = 0;
      for (let k = 0; k < 400; k++) {
        const f: Entrant[] = Array.from({ length: 6 }, (_, i) => {
          const ability: Ability = { ...makeAbility(rng(k * 7 + i), 1), run: 5, swim: 5, fly: 5, stamina: 5, quirk: 'majime', quirk2: undefined, weight: 0, temper: 0, wits: 0, grit: 0 };
          return { name: `カモ${i}`, lane: i + 1, ability, cond: 0, look: i, isPlayer: i === 0, ...(i === 0 ? { waza } : {}) };
        });
        sum += simulateRace(f, 300 + k, COURSES[0]!, 'ame').order.indexOf(0) + 1;
      }
      return sum / 400;
    };
    expect(avg(['amekosha'])).toBeLessThan(avg([]) - 0.3);
  });

  it('わざの名前と説明は、引退カードのドット文字で描け、英語の辞書にもある', () => {
    expect(missingChars(WAZA.map((w) => WAZA_NAME[w]).join(''))).toEqual([]);
    expect(WAZA.flatMap((w) => [WAZA_NAME[w], WAZA_NOTE[w]]).filter((x) => !(x in EN))).toEqual([]);
  });
});
