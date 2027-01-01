/**
 * 画面に出す区間の順位と、天気のメモ（D460 の4周目。src/core/duckmemo.ts・src/web/duck/memo-view.ts）のテスト。
 * 辛口レビューの「メモの順位が、結果の表と合わない」「雨が得意かも、と言われて外れた」「5戦しか出ていないのに、そう書いていない」。
 */
import { describe, expect, it } from 'vitest';
import { readMemo, shownRanks, TRUST_MAX, type Clues } from '../src/core/duckmemo.ts';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { memoHtml, quizClues } from '../src/web/duck/memo-view.ts';

/** 走るところだけの、短いコース（空と水）。 */
const COURSE = { segments: [{ kind: 'fly' as const }, { kind: 'swim' as const }] } as never;

describe('区間の順位は、結果の表のタイムと合う', () => {
  it('表のタイムで順位をつける。表がない古いレースは、丸めたタイムで', () => {
    const splits = [
      [0, 1, 2],
      [0, 1, 2],
      [0, 1, 2],
    ];
    const table = [
      [0, 9.1, 8],
      [0, 9, 8.2],
      [0, 9.3, 7.9],
    ];
    expect(shownRanks({ splits, table }, 0, COURSE)).toEqual([0, 2, 2]);
    expect(shownRanks({ splits }, 0, COURSE)).toEqual([0, 1, 1]);
  });

  it('走ったあとのメモの順位が、そのレースの表と同じ。わざの覚え方に使う順位は変えない', () => {
    let c: Career = { ...newCareer('2027-01-02', 'ranks'), name: 'ガー子' };
    for (let n = 0; n < 4; n++) {
      const turn = playTurn(c, 'ranks', { option: n % raceOptions(c, 'ranks').length, training: 'rest', food: 'pan' });
      const { clues } = turn.career.races.at(-1)!;
      expect(clues?.tableRanks).toEqual(shownRanks(turn.result, turn.me, turn.prep.option.course));
      expect(clues?.sectionRanks).toHaveLength(3);
      c = turn.career;
    }
  });

  it('メモに出す順位は、表の順位。得意の見立ては、前のまま', () => {
    const clue: Clues = { sectionRanks: [1, 1, 1], tableRanks: [3, 2, 1], size: 8 };
    const memo = readMemo([clue, clue], TRUST_MAX);
    expect(memo.sections.run.ranks).toEqual([3, 3]);
    expect(memo.sections.run.grade).toBe('◎');
    expect(memo.sections.run.notes.join('')).toContain('8羽中3番目');
  });
});

/** その天気の日の着順。 */
const days = (weather: 'hare' | 'ame' | 'kaze', places: number[]): Clues[] => places.map((place) => ({ sectionRanks: [3, 3, 3], size: 6, weather, place }));
/** HTML から字だけ。 */
const plain = (html: string): string =>
  html
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1).trim())
    .filter(Boolean)
    .join(' ');

describe('天気のメモは、見えたことだけを言う', () => {
  it('「得意かも」ではなく、着順がいちばんいい天気だと言う', () => {
    const said = plain(memoHtml(readMemo([...days('hare', [1, 1]), ...days('ame', [5, 6])], TRUST_MAX), TRUST_MAX, '', true));
    expect(said).toContain('晴れ 着順がいい');
    expect(said).not.toContain('得意かも');
  });
  it('読み当ての手がかりは、全部のレースの平均の着順と、走った数', () => {
    const { weather } = quizClues(readMemo([...days('hare', [1, 2, 3, 4, 5, 6, 7]), ...days('ame', [2])], TRUST_MAX));
    expect(plain(weather)).toContain('晴れ 4.0着（7戦）');
    expect(plain(weather)).toContain('雨 2.0着（1戦）');
    expect(plain(weather)).toContain('風 まだ');
  });
});
