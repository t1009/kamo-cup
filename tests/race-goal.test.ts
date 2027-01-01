/**
 * ゴールの線を越えたあとのカモ（D459。src/web/duck/race-goal.ts）のテスト。辛口レビューの「ゴールのあと、だれもいない」。
 */
import { describe, expect, it } from 'vitest';
import { endTick, photoPause, runOut } from '../src/web/duck/race-goal.ts';
import { meTag, photoHtml } from '../src/web/duck/race-screen.ts';

/** 1m のドット数（60m のコースに近い値と、長いコースに近い値）と、いちばん多い羽数。 */
const DOTS = [10, 4] as const;
const DUCKS = 12;
/** 1着がゴールしてから、結果の画面へうつるまでの長さ（tick。いちばん長いほう）。 */
const LONG = 60;
/** 線の先に見せられる広さ（ドット。絵の半分から、カモの体の分を引いたもの）。 */
const SEEN = 82;

describe('ゴールのあと', () => {
  it('線を越えたすぐあとは、走ってきた速さのまま（急に止まらない）', () => {
    for (const dots of DOTS) expect(runOut(1, 0, DUCKS, dots).metres).toBeGreaterThan(0.9);
  });

  it('どのカモも、線の先の見えるところで足をゆるめる', () => {
    for (const dots of DOTS)
      for (let place = 0; place < DUCKS; place++) {
        const end = runOut(LONG, place, DUCKS, dots);
        expect(end.metres * dots).toBeGreaterThan(0);
        expect(end.metres * dots).toBeLessThan(SEEN);
      }
  });

  it('足をゆるめたあとも、歩きつづける（「ピタッと止まるの、なに？ バグ？」）', () => {
    const [near, far] = [runOut(LONG - 16, 0, DUCKS, DOTS[0]), runOut(LONG, 0, DUCKS, DOTS[0])];
    expect((far.metres - near.metres) * DOTS[0]).toBeGreaterThan(3);
  });

  it('止まる順は着順（1着がいちばん先）', () => {
    const rests = Array.from({ length: DUCKS }, (_, place) => runOut(LONG, place, DUCKS, DOTS[0]).metres);
    expect(rests).toEqual(rests.toSorted((a, b) => b - a));
    expect(new Set(rests).size).toBe(DUCKS);
  });
});

describe('レースの終わり', () => {
  const finish = [100, 104, 110, 130];
  it('自分のカモが勝ったか、見物なら、全員が入るまで見せる', () => {
    expect(endTick(finish, 0)).toBeGreaterThan(130);
    expect(endTick(finish, -1)).toBeGreaterThan(130);
  });

  it('負けたら、自分のゴールのあと、ほかのカモを待たない（「負けたあとの待ち時間が、いちばん長く感じる」）', () => {
    expect(endTick(finish, 1)).toBeLessThan(130);
    expect(endTick(finish, 1)).toBeGreaterThan(104);
  });
});

describe('写真判定', () => {
  it('自分のカモが争っていなければ、止めない（辛口レビューの「自分は関係ないのに、止めて待たされる」）', () => {
    expect(photoPause([2, 5], 1)).toBe(0);
    expect(photoPause([2, 5], 5)).toBeGreaterThan(1000);
    expect(photoPause([2, 5], -1)).toBe(photoPause([2, 5], 5));
  });

  it('札に、争っている2羽の番号を、番号の順に出す（どちらが勝ったかは、まだ言わない）', () => {
    expect(photoHtml([8, 2])).toMatch(/写真判定.*>2<.*>8</);
  });
});

describe('順位の帯の、自分の番号の下の言葉', () => {
  it('ゴールしたら、着順に変わる（1戦目の「あなた」も）', () => {
    expect(meTag(3, 1)).toContain('あなた');
    // 走り出す前に「2番手」と言わない（D460）
    expect(meTag(1, 9, { off: false })).not.toContain('番手');
    expect(meTag(3, 1, { done: true })).toContain('4着');
    expect(meTag(0, 9, { done: true })).toContain('1着');
  });
});
