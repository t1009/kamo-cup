/**
 * 全員が 未勝利 → L → 重賞 → G1 の順に上がる（決まりの版16。D394。持ち主の「ルーキー重賞がLなんじゃないの？」）と、クラスが変わった画面のやる気の文（D393）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { cpuSumsFor } from '../src/core/duckcpusum.ts';
import {
  advance,
  earlyStakesRules,
  motivationAfterRace,
  motivationUpNote,
  newCareer,
  nextIsStakesTrial,
  nextField,
  type Career,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { motivationChangeText, ptsHtml } from '../src/web/duck/stage-view.ts';

const V16 = rulesFrom(16);
const BEFORE = dayBeforeRules(16);
/** 相手の、陸・水・空の合計の平均を測る出走表の数。 */
const FIELDS = 200;

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });
/** 着順を順に走らせる。 */
function run(date: string, list: readonly RaceRecord[]): Career {
  let c = newCareer(date, 'ladder', 0);
  for (const r of list) c = advance(c, r);
  return c;
}
/** そのクラスの相手の、陸・水・空の合計の平均。 */
function rivalSum(date: string, stage: Stage): number {
  const sums = Array.from({ length: FIELDS }, (_, k) => `ladder-${String(k)}`).flatMap((key) =>
    nextField({ ...newCareer(date, key), stage }, key, 'rest')
      .field.filter((duck) => !duck.isPlayer)
      .map((duck) => duck.ability.run + duck.ability.swim + duck.ability.fly),
  );
  let total = 0;
  for (const x of sums) total += x;
  return total / sums.length;
}

describe('全員が L を通る（版16。D394）', () => {
  it('版16は 12/26 の卵から', () => {
    expect(V16).toBe('2026-12-26');
    expect(rulesFor(V16)).toBeGreaterThanOrEqual(16);
  });

  it('1・2戦目で勝っても、L をとばさない。前の日までの卵は、前のまま重賞へ', () => {
    expect(run(V16, [rec('maiden', 1)]).stage).toBe('yosen');
    expect(run(V16, [rec('maiden', 3), rec('maiden', 1)]).stage).toBe('yosen');
    expect(run(BEFORE, [rec('maiden', 1)]).stage).toBe('junkessho');
  });

  it('5戦目までに重賞を勝てなくても、L へ下がらない。ためた「G1 まで」も残る', () => {
    const c = run(V16, [rec('maiden', 1), rec('yosen', 1), rec('junkessho', 2), rec('junkessho', 4), rec('junkessho', 5)]);
    expect(c).toMatchObject({ stage: 'junkessho', earn: 1 });
    expect(nextIsStakesTrial(c)).toBe(false);
  });

  it('L の相手は、未勝利戦と G3 のまんなかの強さ。ほかのクラスと、前の日までの卵は変えない', () => {
    const [v15, v16] = [cpuSumsFor(15), cpuSumsFor(16)];
    expect(v16).toEqual({ ...v15, yosen: 18.5 });
    expect(v15).toEqual({ maiden: 17, yosen: 19.9, junkessho: 20.4, g2: 21.55, kessho: 23.75 });
    expect(rivalSum(V16, 'yosen')).toBeCloseTo(18.5, 0);
    expect(rivalSum(BEFORE, 'yosen')).toBeCloseTo(19.9, 0);
  });

  it('未勝利戦の「上がるには」は、1戦目から L へ', () => {
    expect(ptsHtml(newCareer(V16, 'ladder'), null)).toContain('1着で、ひとつ上の「L」へ');
    expect(ptsHtml(newCareer(BEFORE, 'ladder'), null)).toContain('1着で、ひとつ上の「重賞」へ');
  });

  it('遊び方に、とび級と降格の話を書かない', () => {
    expect(earlyStakesRules({ date: V16, eggNo: 0 })).toBe(false);
    for (const en of [false, true]) {
      const line = en ? 'skip L' : 'L をとばして';
      expect(pageHtml('how', '', '', en, V16)).not.toContain(line);
      expect(pageHtml('how', '', '', en, BEFORE)).toContain(line);
    }
  });
});

describe('クラスが変わった画面の、やる気のわけ（D393）', () => {
  it('勝っていないのに「勝って」と言わない', () => {
    expect(motivationUpNote(1)).toBe('勝って、やる気が上がった');
    expect(motivationAfterRace(0, 2, true).note).toBe('やる気が上がった');
    expect(motivationChangeText(7, 1)).toBe('やる気が上がった');
    expect(motivationChangeText(7, -1)).toMatch(/^大きく負けて/);
  });
});
