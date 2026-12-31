/**
 * レースの画面の並び（D446）のテスト: 絵を空いている分だけ高くする・カモの間が広がる・題はレースの名前・案内は1戦目だけ。
 */
import { describe, expect, it } from 'vitest';
import { COURSES } from '../src/core/duckcourse.ts';
import { meLabel, raceHeight, raceHtml } from '../src/web/duck/race-screen.ts';
import { laneHeight, VIEW_H } from '../src/web/duck/race-view.ts';

/** カモの絵の1辺（ドット）。 */
const BIRD = 16;
/** レースの画面の HTML（races は、このレースまでの戦数）。 */
const html = (races: number): string => raceHtml({ course: COURSES[0]!, weather: '<i>晴れ</i>', width: 194, scale: 2, races, fast: false });

describe('レースの絵の高さ（D446）', () => {
  it('空いている分だけ高くする。低い画面でも、前の高さより低くしない。いつも偶数', () => {
    expect(raceHeight(180, 12)).toBe(180);
    expect(raceHeight(181, 12)).toBe(180);
    expect(raceHeight(60, 12)).toBe(VIEW_H);
  });

  it('羽数が少ないレースは、間が空きすぎないところまで', () => {
    expect(raceHeight(400, 6)).toBeLessThan(raceHeight(400, 12));
    expect(raceHeight(400, 6)).toBeGreaterThan(VIEW_H);
  });

  it('絵が高いほど、カモの縦の間が広がる。12羽でも、体ひとつ分あくところまで広がる', () => {
    expect(laneHeight(raceHeight(230, 12), 12)).toBeGreaterThanOrEqual(BIRD);
    for (const lanes of [6, 8, 10, 12]) expect(laneHeight(200, lanes)).toBeGreaterThan(laneHeight(VIEW_H, lanes));
  });

  it('前の高さのままなら、カモの間も前と同じ。いちばん外のカモも、下で切れない', () => {
    expect([6, 8, 10, 12].map((lanes) => laneHeight(VIEW_H, lanes))).toEqual([16, 11, 8, 7]);
    for (const height of [VIEW_H, 150, 200, 260])
      for (const lanes of [6, 8, 10, 12]) expect(16 + laneHeight(height, lanes) * (lanes - 1) + BIRD).toBeLessThanOrEqual(height);
  });
});

describe('レースの画面の並び（D446）', () => {
  it('「レースを見よう」の案内は、そのカモの1戦目だけ（D454）', () => {
    expect([1, 2, 3, 20].map((races) => html(races).includes('data-guide'))).toEqual([true, false, false, false]);
  });

  it('順位の帯の自分の番号の下に、1戦目は「あなた」、2戦目からは何番手かを出す（D454）', () => {
    expect(meLabel(4, 1)).toBe('あなた');
    expect(meLabel(4, 2)).toBe('5番手');
    expect(meLabel(0, 9)).toBe('先頭');
  });

  it('コースの名前と長さ・天気・2つのボタンがある', () => {
    for (const part of [COURSES[0]!.name, 'm</span>', '晴れ', 'data-speed', 'data-skip', 'data-canvas']) expect(html(5)).toContain(part);
  });
});
