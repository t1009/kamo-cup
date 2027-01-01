/**
 * お別れで、離れた2つのレースをつなげて話す（D460 の4周目。src/core/duckending.ts・src/web/duck/ending-view.ts）のテスト。
 * 辛口レビューの「8戦目に負けたレースを、11戦目に勝つ。本物の筋書きなのに、ゲームが気づいていない」「がけっぷちからの G1 なのに、お別れはそれを言わない」。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories } from '../src/core/duckending.ts';
import { newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { linkText, memoryText } from '../src/web/duck/ending-view.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** 引退したカモ。 */
const retired = (races: RaceRecord[]): Career => ({ ...newCareer('2027-01-02', 'link'), races, stage: 'retired' });

describe('思い出をつなげる', () => {
  it('前に負けた同じ名前のレースを勝ったら、そう言う', () => {
    const races = [
      rec('maiden', 1),
      rec('yosen', 1),
      rec('junkessho', 2, { title: 3, margin: 0.05 }),
      rec('junkessho', 5, { title: 4 }),
      rec('junkessho', 1, { title: 3, margin: 0.1 }),
    ];
    const won = careerMemories(retired(races)).find((m) => m.n === 5 && m.key !== 'races');
    expect(won?.link).toEqual({ kind: 'revenge', n: 3 });
    expect(linkText(won!)).toBe('3戦目に負けた、あのレースだった');
  });
  it('負ければ引退の日に勝ったら、そう言う', () => {
    const races = [rec('maiden', 1), rec('yosen', 1), rec('junkessho', 7), rec('junkessho', 1, { title: 2, margin: 0.1 })];
    const won = careerMemories(retired(races)).find((m) => m.n === 4 && m.key !== 'races');
    expect(won?.link).toEqual({ kind: 'brink', n: 6 });
    expect(linkText(won!)).toBe('6着以下なら、引退の日だった');
  });
  it('もう取り返したレースを、また「負けた、あのレース」と言わない', () => {
    const again = (place: number) => rec('junkessho', place, { title: 3, margin: 0.1 });
    const races = [rec('maiden', 1), rec('yosen', 1), again(5), again(1), again(1)];
    const links = careerMemories(retired(races)).filter((m) => m.link?.kind === 'revenge');
    expect(links.every((m) => m.n === 4)).toBe(true);
  });
  it('ふつうの勝ちには、何も足さない', () => {
    expect(careerMemories(retired([rec('maiden', 1), rec('yosen', 1)])).every((m) => m.link === undefined)).toBe(true);
  });
});

describe('同じレースの話を、2行でしない', () => {
  it('くちばし差の2着と、覚醒した2着は、惜しかった重賞の行を重ねない', () => {
    for (const more of [{ margin: 0.01 }, { margin: 0.2, awake: true as const }]) {
      const races = [rec('maiden', 1), rec('yosen', 1), rec('junkessho', 2, { title: 3, ...more }), rec('junkessho', 8, { title: 4, margin: 2 })];
      expect(careerMemories(retired(races)).filter((m) => m.n === 3 && m.key !== 'races' && m.key !== 'reach' && m.key !== 'climb')).toHaveLength(1);
    }
  });
  it('同じ大きさの勝ちが2つなら、いちばんの勝ちの行と結びは、同じレースの名前を言う', () => {
    const races = [
      rec('maiden', 1),
      rec('yosen', 1, { title: 2, margin: 0.1 }),
      rec('yosen', 4, { title: 3 }),
      rec('yosen', 1, { title: 5, margin: 0.1 }),
      rec('yosen', 7, { title: 6 }),
    ];
    const lines = careerMemories(retired(races));
    expect(lines.find((m) => m.key === 'bestWin')?.title).toBe(5);
    expect(lines.at(-1)?.title).toBe(5);
  });
});

/** 最後の G3 が place 着だったカモの、その行。 */
function last(place: number): string {
  const races = [rec('maiden', 1), rec('yosen', 1), rec('junkessho', place, { title: 1, margin: 1, clues: { size: 8 } })];
  const final = careerMemories(retired(races)).find((m) => m.key === 'final')!;
  return memoryText(final, null);
}

describe('最後の1戦を、きれいごとで流さない', () => {
  it('いちばん後ろだったら、そう言う', () => {
    expect(last(8)).toMatch(/は8着。いちばん後ろで、走り終えた$/);
  });
  it('G3 を「強い相手と」とは言わない', () => {
    expect(last(6)).toMatch(/は6着。最後まで走りきった$/);
  });
});
