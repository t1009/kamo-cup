/**
 * 短い2区間のコース（版14。D390）でも、わざが覚えられることのテスト。
 * 前の条件のままだと、4区間以上のコース・1戦で陸水空すべて1位・6秒以上の大差が、ふだんのレースで起きなくなる。
 */
import { describe, expect, it } from 'vitest';
import { clockSec } from '../src/core/duckclock.ts';
import { LEARN, LEARN_SHORT, WAZA, WAZA_NOTE, wazaLearn, wazaNote, type Waza, type WazaFacts } from '../src/core/duckwaza.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const V12 = 12;
const V14 = 14;
/** 陸→水のコースを、まん中の着順で走ったふつうの1戦（over で変えたいところだけ上書きする）。 */
const facts = (over: Partial<WazaFacts>): WazaFacts => ({
  place: 4,
  size: 8,
  margin: 0.2,
  photo: false,
  weather: 'hare',
  going: 'ryo',
  pace: 'mid',
  stage: 'yosen',
  careerStage: 'yosen',
  upClass: false,
  cup: false,
  front: false,
  closer: false,
  low: false,
  firstRank: 4,
  lastRank: 4,
  firstBest: false,
  lastBest: false,
  ranks: { run: 4, swim: 4, fly: 0 },
  segs: ['run', 'swim'],
  topKinds: [],
  prevPlaces: [],
  prevStages: [],
  prevBad: false,
  wonWeathers: [],
  wits: 0,
  amegirai: false,
  ...over,
});
/** その版で、条件を満たすわざ。 */
const can = (rules: number, over: Partial<WazaFacts>): Waza[] => WAZA.filter((w) => wazaLearn(w, rules)?.(facts(over)) === true);
/** 説明の文の、はじめの秒数。 */
const secIn = (note: string): number =>
  Number(
    note
      .split('秒', 1)[0]!
      .split(/[^\d.]/)
      .at(-1),
  );

describe('版14のわざの覚え方（D390）', () => {
  it('乗りかえ上手: 最後の区間で順位を上げて3着以内（前は4区間以上のコース）', () => {
    expect(can(V14, { place: 2, firstRank: 5, lastRank: 1 })).toContain('norikae');
    expect(can(V14, { place: 2, firstRank: 1, lastRank: 2 })).not.toContain('norikae');
    expect(can(V14, { place: 4, firstRank: 5, lastRank: 1 })).not.toContain('norikae');
    expect(can(V12, { place: 2, firstRank: 5, lastRank: 1 })).not.toContain('norikae');
    expect(can(V12, { place: 2, segs: ['run', 'swim', 'run', 'swim'] })).toContain('norikae');
  });

  it('三拍子: 陸・水・空の区間1位を、これまでにぜんぶとって、重賞で1着（前は1戦でぜんぶ）', () => {
    expect(can(V14, { place: 1, stage: 'junkessho', topKinds: ['run', 'fly', 'swim'] })).toContain('sanbyoshi');
    expect(can(V14, { place: 1, stage: 'yosen', topKinds: ['run', 'fly', 'swim'] })).not.toContain('sanbyoshi');
    expect(can(V14, { place: 1, stage: 'junkessho', topKinds: ['run', 'swim'] })).not.toContain('sanbyoshi');
    expect(can(V12, { place: 1, topKinds: ['run', 'fly', 'swim'] })).not.toContain('sanbyoshi');
    expect(can(V12, { place: 1, ranks: { run: 1, swim: 1, fly: 1 } })).toContain('sanbyoshi');
  });

  it('着差のわざは、短い距離に合わせた差で覚える', () => {
    const big = LEARN_SHORT.bigWin;
    expect(big).toBeLessThan(LEARN.bigWin);
    expect(can(V14, { place: 1, margin: big })).toContain('hitoritabi');
    expect(can(V12, { place: 1, margin: big })).not.toContain('hitoritabi');
    expect(can(V14, { place: 1, stage: 'kessho', margin: big })).toContain('densetsu');
    expect(can(V14, { place: 1, firstBest: true, margin: LEARN_SHORT.hugeWin })).toContain('inazuma');
    expect(can(V14, { place: 1, margin: big, segs: ['swim', 'fly'], ranks: { run: 0, swim: 1, fly: 1 } })).toContain('kawasemi');
    expect(can(V14, { place: 1, margin: LEARN_SHORT.duelMargin })).toContain('serikachi');
    expect(can(V14, { place: 1, margin: LEARN.duelMargin })).not.toContain('serikachi');
  });

  it('説明の文は、その版の覚え方。秒数は画面の時計の秒数で、効き目の文は同じ。英語もある', () => {
    expect(secIn(wazaNote('serikachi', V14))).toBe(clockSec(LEARN_SHORT.duelMargin));
    for (const w of ['hitoritabi', 'kawasemi', 'densetsu'] as const) expect(secIn(wazaNote(w, V14))).toBe(clockSec(LEARN_SHORT.bigWin));
    expect(secIn(wazaNote('inazuma', V14))).toBe(clockSec(LEARN_SHORT.hugeWin));
    for (const w of WAZA) {
      expect(wazaNote(w, V12)).toBe(WAZA_NOTE[w]);
      expect(wazaNote(w, V14).split('→', 2)[1]).toBe(WAZA_NOTE[w].split('→', 2)[1]);
      expect(EN[wazaNote(w, V14)], w).toBeTruthy();
    }
  });
});
