/**
 * 肩書き「重賞の常連」は、重賞を何戦も走ったカモだけ（D259）のテスト。仮想ユーザーのレビュー（2026-11-22 深夜。4組）:
 * 「肩書き『重賞の常連』なのに、重賞は G3 の1戦だけ」。重賞が1戦だけのカモは、別の言い方（重賞に挑んだ）にする。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { titleStory } from '../src/core/ducktitle.ts';

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1] });

/** 未勝利戦 → L を勝って重賞へ上がり、重賞を n 戦走って引退したカモ（どれも勝っていない）。 */
function gradedRuns(n: number): Career {
  const races = [rec('maiden', 4), rec('maiden', 1), rec('yosen', 5), rec('yosen', 1), ...Array.from({ length: n }, () => rec('junkessho', 5))];
  return { ...newCareer('2026-11-22', 'graded-title'), races, stage: 'retired', endReason: 'haitai', peak: 2 };
}

describe('肩書き「重賞の常連」（D259）', () => {
  it('重賞が1戦だけのカモは「重賞の常連」の型にしない', () => {
    expect(titleStory(gradedRuns(1))).not.toBe('gradedRegular');
    expect(titleStory(gradedRuns(1))).toBe('gradedTry');
  });

  it('重賞を2戦以上走ったカモは「重賞の常連」の型', () => {
    expect(titleStory(gradedRuns(2))).toBe('gradedRegular');
  });
});

describe('前の引退カードの肩書きは変えない（D275）', () => {
  it('D259 より前の日（2026-11-21 まで）の卵は、重賞が1戦でも前のまま「重賞の常連」の型', () => {
    const old = { ...gradedRuns(1), date: '2026-11-21' };
    expect(titleStory(old)).toBe('gradedRegular');
  });
});
