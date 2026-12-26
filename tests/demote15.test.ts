/**
 * L へ降格しても「G1 まで」がなくならない（決まりの版15。D393。持ち主の「降格後にG1までの3カウントもリセットされるのが解せない」）と、降格の画面のやる気の文のテスト。
 */
import { describe, expect, it } from 'vitest';
import { advance, motivationAfterRace, motivationUpNote, newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { motivationChangeText, ptsHtml } from '../src/web/duck/stage-view.ts';

const V15 = rulesFrom(15);
const BEFORE = dayBeforeRules(15);

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });
/** 1戦目で勝って重賞へ上がり、2着・4着・5着・last 着で、5戦目のあとに降格したカモと、その1戦前。 */
function demoted(date: string, last = 6): { before: Career; after: Career } {
  const list = [rec('maiden', 1), rec('junkessho', 2), rec('junkessho', 4), rec('junkessho', 5)];
  let before = newCareer(date, 'demote', 0);
  for (const r of list) before = advance(before, r);
  return { before, after: advance(before, rec('junkessho', last)) };
}

describe('降格と「G1 まで」（版15。D393）', () => {
  it('版15は 12/28 の卵から', () => {
    expect(V15).toBe('2026-12-28');
    expect(rulesFor(V15)).toBe(15);
  });

  it('降格しても、重賞でためた「G1 まで」は残る。前の日までの卵は、前のまま0に戻る', () => {
    expect(demoted(V15).after).toMatchObject({ stage: 'yosen', earn: 1 });
    expect(demoted(BEFORE).after).toMatchObject({ stage: 'yosen', earn: 0 });
  });

  it('残った分は、L を勝って重賞に戻ったあとに続きから数える', () => {
    const back = advance(demoted(V15).after, rec('yosen', 1));
    expect(back).toMatchObject({ stage: 'junkessho', earn: 1 });
    expect(advance(back, rec('junkessho', 1)).stage).toBe('kessho');
  });

  it('残った1点を持って、L から格上の G3 を勝つと、G1 のクラスへ', () => {
    expect(advance(demoted(V15).after, rec('junkessho', 1)).stage).toBe('kessho');
  });

  it('降格した1戦を「勝った」ことにして、やる気を上げない。前の日までの卵は、前のまま', () => {
    const now = demoted(V15);
    expect(now.after.motivation).toBeLessThanOrEqual(now.before.motivation);
    const old = demoted(BEFORE);
    expect(old.after.motivation).toBeGreaterThan(old.before.motivation);
  });
});

describe('遊び方の説明（版15。D393）', () => {
  it('L に下がっても、重賞でためた分が残ることを、版15の日から書く', () => {
    for (const en of [false, true]) {
      const line = en ? 'Your progress to G1 is kept' : '重賞でためた「G1 まで」は残ります';
      expect(pageHtml('how', '', '', en, V15)).toContain(line);
      expect(pageHtml('how', '', '', en, BEFORE)).not.toContain(line);
    }
  });
});

describe('クラスが変わった画面の、やる気のわけ（D393）', () => {
  it('勝っていないのに「勝って」と言わない', () => {
    expect(motivationUpNote(1)).toBe('勝って、やる気が上がった');
    expect(motivationAfterRace(0, 2, true).note).toBe('やる気が上がった');
    expect(motivationChangeText(1, 1)).toBe('勝って、やる気が上がった');
    expect(motivationChangeText(7, 1)).toBe('やる気が上がった');
    expect(motivationChangeText(2, 1)).toBe('やる気が上がった');
    expect(motivationChangeText(7, -1)).toMatch(/^大きく負けて/);
  });

  it('降格した1戦で「G1 まで」が増えたら、その分も見せる', () => {
    expect(ptsHtml(demoted(V15, 2).after, 1)).toContain('+1');
    expect(ptsHtml(demoted(V15).after, null)).not.toContain('+');
  });
});
