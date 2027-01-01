/**
 * 計算が出した実況の文と、画面に出す実況（src/core/duckcast.ts）の食いちがいのテスト（D460 のレビュー）。
 * 読みメモの「楽しそうだった日」に入る行は、かならず画面にも出る。言いかえる元の文が変わったら、ここが落ちる。
 */
import { describe, expect, it } from 'vitest';
import { castEvents } from '../src/core/duckcast.ts';
import { courseLength, newCareer, nextField, raceOptions, rulesOf, simulateRace } from '../src/core/duckrace.ts';
import { isHappyLine } from '../src/core/ducktalk.ts';

/** 本物の計算で走らせるレースの数。 */
const RACES = 400;
/** デビュー戦の、計算が出した文と、画面に出す文と、自分のカモの呼び名。 */
const races = Array.from({ length: RACES }, (_, k) => {
  const career = newCareer('2027-01-02', `happy${String(k)}`);
  const option = raceOptions(career, `happy${String(k)}`)[0]!;
  const { field } = nextField(career, `happy${String(k)}`, 'run', option);
  const mine = field.find((duck) => duck.isPlayer)!;
  // 作戦を忘れた行とも重なるように作戦を持たせ、「まっすぐ走っている」も出るように、かしこさを下げる
  mine.tactic = 'senko';
  mine.ability = { ...mine.ability, wits: -2 };
  const result = simulateRace(field, option.seed, option.course, option.weather, true, 'ryo', rulesOf(career));
  return {
    made: result.events.map((event) => event.text),
    shown: castEvents(result, field, courseLength(option.course), option.seed).map((event) => event.text),
    name: `${String(mine.lane)}番 ${mine.name}`,
  };
});

describe('計算の文と、画面の文', () => {
  it('自分のカモが天気を楽しんでいる行は、かならず画面に出る', () => {
    const happy = races.filter(({ made, name }) => made.some((text) => isHappyLine(text, name)));
    expect(happy.length).toBeGreaterThan(10);
    expect(happy.filter(({ shown, name }) => !shown.some((text) => isHappyLine(text, name)))).toEqual([]);
  });
  it('「作戦を忘れて、まっすぐ」は、計算には出るが、画面では言いかえる', () => {
    const old = '作戦を忘れて、まっすぐ走っている';
    expect(races.some(({ made }) => made.some((text) => text.includes(old)))).toBe(true);
    expect(races.some(({ shown }) => shown.some((text) => text.includes(old)))).toBe(false);
  });
});
