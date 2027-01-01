/**
 * 抜いた・抜かれた瞬間の、カモの動き（D460 の5周目。src/web/duck/race-pass.ts）のテスト。
 * 辛口レビューの「抜いた瞬間の手ごたえがない」「自分のカモの見せ場を、絵の動きで分かるように」。
 */
import { describe, expect, it } from 'vitest';
import { isPanting, moodAt, passMoments, poseOf } from '../src/web/duck/race-pass.ts';

/** 並び: [その tick から, 各カモの先頭との差（m）]。 */
type Rows = readonly (readonly [number, readonly number[]])[];
/** 見本の記録（先頭は 1 tick に 1m）。 */
const track = (rows: Rows): number[][] => Array.from({ length: 101 }, (_, tick) => rows.findLast(([from]) => from <= tick)![1].map((behind) => tick - behind));

/** 40 で、1番（自分）が2番をぬく。70 で、0番にぬかれる。 */
const steps = track([
  [0, [9, 6, 3, 0]],
  [40, [9, 2, 3, 0]],
  [70, [1, 2, 3, 0]],
]);

describe('抜いた・抜かれた瞬間', () => {
  it('抜いた時刻と相手、抜かれた時刻と相手を見つける', () => {
    expect(passMoments(steps, 1, 95)).toEqual([
      { tick: 40, kind: 'up', rivals: [2] },
      { tick: 70, kind: 'down', rivals: [0] },
    ]);
  });
  it('一瞬だけ入れ替わったのは、数えない', () => {
    const flicker = track([
      [0, [9, 6, 3, 0]],
      [40, [9, 2, 3, 0]],
      [41, [9, 6, 3, 0]],
    ]);
    expect(passMoments(flicker, 1, 95)).toEqual([]);
  });
  it('スタート直後の入れ替わりと、ゴールのあとは見ない', () => {
    expect(passMoments(steps, 1, 60)).toHaveLength(1);
    const early = track([
      [0, [9, 6, 3, 0]],
      [5, [9, 2, 3, 0]],
    ]);
    expect(passMoments(early, 1, 95)).toEqual([]);
  });
  it('抜いたカモは勢いづき、抜かれたカモは汗をかく。少したつと、もとにもどる', () => {
    const moments = passMoments(steps, 1, 95);
    expect(moodAt(moments, 1, { me: 1, tick: 42 })?.mood).toBe('dash');
    expect(moodAt(moments, 2, { me: 1, tick: 42 })?.mood).toBe('flinch');
    expect(moodAt(moments, 3, { me: 1, tick: 42 })).toBeUndefined();
    expect(moodAt(moments, 1, { me: 1, tick: 72 })?.mood).toBe('flinch');
    expect(moodAt(moments, 0, { me: 1, tick: 72 })?.mood).toBe('dash');
    expect(moodAt(moments, 1, { me: 1, tick: 60 })).toBeUndefined();
  });
  it('抜いたカモは羽を広げ、抜かれたカモはしょんぼりする。少しの間だけ', () => {
    expect(poseOf({ mood: 'dash', age: 2 })).toBe('joy');
    expect(poseOf({ mood: 'flinch', age: 2 })).toBe('sad');
    expect(poseOf({ mood: 'shine', age: 2 })).toBeUndefined();
    expect(poseOf({ mood: 'dash', age: 11 })).toBeUndefined();
  });
  it('疲れの汗と息は、レースの後半だけ。見どころの間は出さない（抜いた絵と重ならないように）', () => {
    expect(isPanting(undefined, 0.3)).toBe(false);
    expect(isPanting(undefined, 0.8)).toBe(true);
    expect(isPanting({ mood: 'dash', age: 2 }, 0.8)).toBe(false);
  });
  it('わざが出たら、自分のカモが光る', () => {
    const moments = passMoments(steps, 1, 95, [{ tick: 20, i: 1, text: '2番 ジブン、わざ「カワセミ飛び」！' }]);
    expect(moodAt(moments, 1, { me: 1, tick: 24 })?.mood).toBe('shine');
  });
});
