/**
 * レースの羽数を、格に合わせて増やす（決まりの版32。D442）のテスト。
 * 持ち主の「G3を8羽固定、G2を10羽」「G1は10羽でも良い気がする」「ゼッケンの色は12色作れないですか？」。
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { duckNamesFor } from '../src/core/ducknames.ts';
import { cpuSumsFor } from '../src/core/duckcpusum.ts';
import { raceSize } from '../src/core/duckfield.ts';
import { planCards, tacticChoices } from '../src/core/duckplan.ts';
import { LEGEND_NAMES, newCareer, nextField, raceOptions, simulateRace, type Career, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, FIELD_RULES, rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';
import { paceBy, paceLine } from '../src/core/duckside.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';
import { howLastRace } from '../src/web/duck/how-rules.ts';
import { finalAskHtml } from '../src/web/duck/final-view.ts';
import { LANE_COLOR, laneInk } from '../src/web/duck/look.ts';
import { COLORS } from '../src/web/ui.ts';

const DAY = rulesFrom(FIELD_RULES);
const OLD_DAY = dayBeforeRules(FIELD_RULES);
const KEY = 'field-key';
/** 運がまんなかのとき（ペースがずれない）。 */
const EVEN = 0.5;

/** そのクラスの、1戦を走ったカモ。 */
const duck = (day: string, stage: Career['stage'], place = 2): Career => ({
  ...newCareer(day, KEY),
  name: 'モナカ',
  stage,
  races: [{ stage, place, training: 'run', splits: [] }],
});
/** そのクラスの、「勝ちにいく」か「格上に挑む」の札の出走表の羽数。 */
function sizeOf(c: Career, grade: Stage): number {
  const option = planCards(c, KEY).find((x) => (x.race.grade ?? c.stage) === grade)!.race;
  return nextField(c, KEY, 'run', option).field.length;
}
/** 最後の1戦の出走表の羽数。 */
const finalSize = (day: string): number => {
  const c = duck(day, 'kessho', 1);
  return nextField(c, KEY, 'run', raceOptions(c, KEY)[0]).field.length;
};

/** 前にいるカモが 1〜4羽のときのペース。 */
const paces = (rules: number, size: number) => [1, 2, 3, 4].map((fronts) => paceBy(fronts, EVEN, paceLine(rules, size)));

/** 何回か走らせる回数。 */
const RUNS = 60;
/** G1 の札の出走表で、前に行くカモを fronts 羽（ほかは、まんなか）にして走らせたときに、いちばん多かったペース。 */
function usualPace(rules: number, fronts: number, size: number): string {
  const c = duck(DAY, 'kessho');
  const option = planCards(c, KEY).find((x) => x.race.grade === 'kessho')!.race;
  const field = nextField(c, KEY, 'run', option, 0, 'jizai', [], size).field.map((x, i) => ({
    ...x,
    tactic: i < fronts ? ('senko' as const) : ('jizai' as const),
  }));
  const count = new Map<string, number>();
  for (let seed = 0; seed < RUNS; seed++) {
    const { pace } = simulateRace(field, seed * 7919 + 11, option.course, option.weather, false, 'ryo', rules);
    count.set(String(pace), (count.get(String(pace)) ?? 0) + 1);
  }
  return [...count].toSorted((a, b) => b[1] - a[1])[0]![0];
}

describe('羽数（版32）', () => {
  it('未勝利戦・L は6羽、G3 は8羽、G2・G1 は10羽、KAMO DERBY・KAMO CUP は12羽', () => {
    const sizes = (['maiden', 'yosen', 'junkessho', 'g2', 'kessho'] as const).map((grade) => raceSize(FIELD_RULES, { grade }));
    expect(sizes).toEqual([6, 6, 8, 10, 10]);
    expect([0, DERBY_CUP].map((cup) => raceSize(FIELD_RULES, { grade: 'kessho', cup }))).toEqual([12, 12]);
  });
  it('版31までの卵は、前のまま（G2・G1 は8羽、最後の1戦は10羽）', () => {
    const sizes = (['maiden', 'yosen', 'junkessho', 'g2', 'kessho'] as const).map((grade) => raceSize(SIDE_RULES, { grade }));
    expect(sizes).toEqual([6, 6, 8, 8, 8]);
    expect(raceSize(SIDE_RULES, { grade: 'kessho', cup: 0 })).toBe(10);
  });
  it('出走表も、その日の決まりの羽数になる', () => {
    expect([DAY, OLD_DAY].map((day) => sizeOf(duck(day, 'kessho'), 'kessho'))).toEqual([10, 8]);
    expect([DAY, OLD_DAY].map((day) => sizeOf(duck(day, 'junkessho'), 'g2'))).toEqual([10, 8]);
    expect([DAY, OLD_DAY].map((day) => finalSize(day))).toEqual([12, 10]);
  });
  it('G1 の相手は、羽数が増えた分だけ少し弱い。G2 よりは、ずっと強い。ほかのクラスと最後の1戦は変えない', () => {
    const [now, old] = [cpuSumsFor(FIELD_RULES)!, cpuSumsFor(SIDE_RULES)!];
    expect(now.kessho).toBeLessThan(old.kessho);
    expect(now.kessho).toBeGreaterThan(now.g2 + 2);
    expect({ ...now, kessho: old.kessho }).toEqual(old);
    expect(cpuSumsFor(FIELD_RULES, true)).toEqual(cpuSumsFor(SIDE_RULES, true));
  });
  it('12羽の KAMO CUP でも、名前と枠が重ならない', () => {
    const c = duck(DAY, 'kessho', 1);
    const { field } = nextField(c, KEY, 'run', raceOptions(c, KEY)[0]);
    expect(new Set(field.map((x) => x.name)).size).toBe(12);
    expect(field.map((x) => x.lane)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });
});

describe('名物のカモと CPU の名前', () => {
  it('CPU の名前に、名物のカモの名前はない（12羽の KAMO CUP では、いっしょに走る）', () => {
    const names = new Set(duckNamesFor(DAY));
    expect(LEGEND_NAMES.filter((name) => names.has(name))).toEqual([]);
  });
});

describe('羽数が多いときのペース（版32）', () => {
  it('10羽からは、前が2羽まででスロー、4羽からハイ', () => {
    expect(paces(FIELD_RULES, 10)).toEqual(['slow', 'slow', 'mid', 'high']);
    expect(paces(FIELD_RULES, 12)).toEqual(['slow', 'slow', 'mid', 'high']);
  });
  it('レースでも、版32の10羽だけ境目が変わる', () => {
    expect([2, 3, 4].map((fronts) => usualPace(FIELD_RULES, fronts, 10))).toEqual(['slow', 'mid', 'high']);
    expect([2, 3, 4].map((fronts) => usualPace(FIELD_RULES, fronts, 8))).toEqual(['mid', 'high', 'high']);
    expect([2, 3, 4].map((fronts) => usualPace(SIDE_RULES, fronts, 10))).toEqual(['mid', 'high', 'high']);
  });
  it('「後ろから」が追い込みになるのも、ハイになる羽数から', () => {
    const { course } = planCards(duck(DAY, 'kessho'), KEY)[0]!.race;
    /** 前に3羽いる、size 羽のレースの「後ろから」の作戦。 */
    const back = (rules: number, size: number) =>
      tacticChoices(
        Array.from({ length: size - 1 }, (_, i) => (i < 3 ? 'senko' : 'jizai')),
        course,
        rules,
      ).at(-1)!.tactic;
    expect([back(FIELD_RULES, 10), back(FIELD_RULES, 8), back(SIDE_RULES, 10)]).toEqual(['sashi', 'oikomi', 'oikomi']);
  });
  it('8羽までと、版31の10羽は、前のまま', () => {
    expect(paces(FIELD_RULES, 8)).toEqual(['slow', 'mid', 'high', 'high']);
    expect(paces(SIDE_RULES, 10)).toEqual(['slow', 'mid', 'high', 'high']);
  });
});

describe('ゼッケンの色（12色）', () => {
  it('12羽とも、ちがう色。どれもパレットの色で、CSS の札もある', () => {
    expect(new Set(LANE_COLOR).size).toBe(12);
    const css = readFileSync('src/web/duck/duck.css', 'utf8');
    for (const [i, color] of LANE_COLOR.entries()) {
      expect(COLORS[color], color).toBeDefined();
      expect(css, color).toMatch(new RegExp(String.raw`\.lane\.l${String(i + 1)} \{\s*background: var\(--${color}\);\s*color: var\(--${laneInk(i + 1)}\);`));
    }
  });
  it('暗い色の番号は白、明るい色の番号は黒', () => {
    expect([2, 3, 4, 11, 12].map((lane) => laneInk(lane))).toEqual(Array.from({ length: 5 }, () => 'white'));
    expect([1, 5, 6, 7, 8, 9, 10].map((lane) => laneInk(lane))).toEqual(Array.from({ length: 7 }, () => 'ink'));
  });
});

describe('羽数の説明', () => {
  it('遊び方と、最後の1戦の案内は、その日の決まりの羽数を言う', () => {
    expect(howLastRace(false, FIELD_RULES)).toContain('G3 は8羽立て、G2 と G1 は10羽立て、KAMO DERBY と KAMO CUP は12羽立て');
    expect(howLastRace(true, FIELD_RULES)).toContain('G3s run 8 ducks, G2s and G1s 10, and the KAMO DERBY and KAMO CUP 12');
    expect(howLastRace(false, FIELD_RULES)).toContain('名物のカモ（足りなければ CPU）');
    expect(howLastRace(false, SIDE_RULES)).not.toContain('足りなければ');
    expect(howLastRace(false, SIDE_RULES)).toContain('重賞と G1 は8羽立て、KAMO DERBY と KAMO CUP は10羽立て');
    expect(finalAskHtml(duck(DAY, 'kessho', 1), false)).toContain('12羽立て');
    expect(finalAskHtml(duck(OLD_DAY, 'kessho', 1), false)).toContain('10羽立て');
  });
});
