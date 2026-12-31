/**
 * 出走前の、カモのひとこと（D456）: 前のレースの結果で変わる。前は、やる気だけで決まり、4戦目からの8割で「いまなら、勝てる！」のままだった。
 */
import { describe, expect, it } from 'vitest';
import { readMemo, type Memo } from '../src/core/duckmemo.ts';
import { newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { LINES, sayText } from '../src/web/duck/say-view.ts';

/** 1戦の記録。 */
const ran = (stage: RaceRecord['stage'], place: number): RaceRecord => ({ stage, place, training: 'run', splits: [] });
/** その記録で、いまのクラスが stage のカモ。 */
const duck = (stage: Career['stage'], ...races: RaceRecord[]): Career => ({ ...newCareer('2027-01-02', 'say'), stage, races });
const memo = readMemo([], 1);
/** 水が得意だと、はっきり読めたメモ。 */
const sure: Memo = { ...memo, sections: { ...memo.sections, swim: { ...memo.sections.swim, grade: '◎', sure: true } } };

describe('出走前のひとこと（D456）', () => {
  it('はじめてのレース', () => {
    expect(sayText(duck('maiden'), memo)).toBe('はじめてのレース！');
  });

  it('前のレースで、言うことが変わる: 昇級・勝ち・2着・大敗', () => {
    expect(LINES.up).toContain(sayText(duck('yosen', ran('maiden', 1)), memo));
    expect(LINES.up).toContain(sayText(duck('kessho', ran('junkessho', 4), ran('g2', 2)), memo));
    expect(LINES.won).toContain(sayText(duck('kessho', ran('junkessho', 1), ran('junkessho', 1)), memo));
    expect(LINES.close).toContain(sayText(duck('yosen', ran('maiden', 1), ran('yosen', 2)), memo));
    expect(LINES.usual).toContain(sayText(duck('yosen', ran('maiden', 1), { ...ran('yosen', 2), margin: 0.6 }), memo));
    expect(LINES.beaten).toContain(sayText(duck('yosen', ran('maiden', 1), ran('yosen', 6)), memo));
  });

  it('負けが4つ続いたら、はげます側にまわる', () => {
    expect(LINES.dry).toContain(sayText(duck('yosen', ran('maiden', 1), ran('yosen', 3), ran('yosen', 5), ran('yosen', 4), ran('yosen', 2)), memo));
  });

  it('とくに何もなかった日は、読めていれば、得意な区間のこと', () => {
    const quiet = duck('yosen', ran('maiden', 1), ran('yosen', 3));
    expect(sayText(quiet, sure)).toBe('水なら、まかせて！');
    expect(LINES.usual).toContain(sayText(quiet, memo));
  });

  it('同じことが続いても、同じ言葉は続かない', () => {
    const races = [ran('maiden', 1), ran('yosen', 6)];
    const said = [duck('yosen', ...races), duck('yosen', ...races, ran('yosen', 6))].map((c) => sayText(c, memo));
    expect(new Set(said).size).toBe(said.length);
  });

  it('どの言葉も、英語がある。勝てると言い切らない', () => {
    for (const line of Object.values(LINES).flat()) {
      expect(EN[line], line).toBeTruthy();
      expect(line).not.toContain('勝てる');
    }
  });
});
