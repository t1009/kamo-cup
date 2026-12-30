/**
 * 出走前・作戦・結果の画面の上に出す、自分のカモの絵（D440）のテスト: 負け方で変わる空・相手の並べ方・場面ごとの絵・ふきだし・クラスの道。
 */
import { describe, expect, it } from 'vitest';
import { memoOf } from '../src/core/duckplan.ts';
import { FOOD_LABEL, type Food } from '../src/core/duckfood.ts';
import { newCareer, type Career } from '../src/core/duckrace.ts';
import { drawStage, lanePlaces, type StageShot } from '../src/pixel/duck-stage.ts';
import { Raster } from '../src/pixel/raster.ts';
import { bubbleText, endSky, roadHtml, sceneHeight } from '../src/web/duck/scene-view.ts';
import { EN } from '../src/web/duck/strings-en.ts';

/** 絵の大きさ（ドット）: 320px・390px・パソコンの幅と、いちばん低い・いちばん高い絵。 */
const SIZES = [
  [160, 56],
  [195, 108],
  [253, 108],
] as const;
/** 相手の絵の1辺（ドット）。 */
const RIVAL_PX = 32;

/** その場面の絵。 */
function shot(at: StageShot, [width, height]: readonly [number, number], seconds = 0.3): string {
  const r = new Raster(width, height);
  drawStage(r, at, 12, seconds);
  return r.data.join('');
}

describe('負け方で変わる空（D440）', () => {
  it('1着は勝ち。2着か、わずかな差は夕焼け。ふつうの負けは曇り。大きく離されたら雨', () => {
    expect(endSky(1, 0, 20)).toBe('won');
    expect(endSky(2, 3, 20)).toBe('dusk');
    expect(endSky(5, 0.4, 20)).toBe('dusk');
    expect(endSky(3, 1, 20)).toBe('cloud');
    expect(endSky(6, 1.5, 20)).toBe('cloud');
    expect(endSky(4, 1.6, 20)).toBe('rain');
  });

  it('同じ秒の差でも、短いレースほど大きな負け', () => {
    expect(endSky(4, 2, 16)).toBe('rain');
    expect(endSky(4, 2, 60)).toBe('cloud');
  });
});

describe('作戦の絵の、相手の並べ方（D440）', () => {
  it('どの列に何羽いても、絵からはみ出さず、2羽が同じ場所に重ならない', () => {
    for (const [width, height] of SIZES)
      for (let side = 0; side < 3; side++)
        for (let count = 1; count <= 12; count++) {
          const places = lanePlaces(count, side, width, height);
          expect(places).toHaveLength(count);
          for (const { x, y } of places) {
            expect(x, `${String(width)} ${String(side)} ${String(count)}`).toBeGreaterThanOrEqual(0);
            expect(x + RIVAL_PX).toBeLessThanOrEqual(width);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y + RIVAL_PX).toBeLessThanOrEqual(height);
          }
          expect(new Set(places.map(({ x, y }) => `${String(x)}:${String(y)}`)).size).toBe(count);
        }
  });
});

describe('作戦の絵のカモの並び（D443）', () => {
  it('絵が高いときは、下まで広がって、かたまらない', () => {
    const ys = lanePlaces(3, 1, 195, 108).map(({ y }) => y);
    expect(ys.at(-1)! - ys[0]!).toBeGreaterThanOrEqual(RIVAL_PX);
  });
});

describe('場面の絵（D440）', () => {
  const rivals = [
    { look: 64, lane: 1, side: 2 },
    { look: 310, lane: 2, side: 0 },
  ];
  const shots: StageShot[] = [
    { kind: 'home', heat: 3 },
    { kind: 'train', section: 'run' },
    { kind: 'train', section: 'swim' },
    { kind: 'train', section: 'fly', mate: 40 },
    { kind: 'eat', mood: 'love', food: 'pan' },
    { kind: 'eat', mood: 'sulk', food: 'pan' },
    { kind: 'lanes', lane: 4, rivals, mine: 1 },
    { kind: 'lanes', lane: 4, rivals, mine: 2, walk: { from: 0, start: 0 } },
    { kind: 'end', sky: 'won' },
    { kind: 'end', sky: 'dusk' },
    { kind: 'end', sky: 'cloud' },
    { kind: 'end', sky: 'rain' },
  ];

  it('どの大きさでも、場面ごとに絵がちがう', () => {
    for (const size of SIZES) expect(new Set(shots.map((x) => shot(x, size))).size, String(size)).toBe(shots.length);
  });

  it('ごはんは、エサごとに絵がちがう', () => {
    const foods = Object.keys(FOOD_LABEL) as Food[];
    expect(new Set(foods.map((food) => shot({ kind: 'eat', mood: 'normal', food }, SIZES[1]))).size).toBe(foods.length);
  });

  it('やる気があるほど、焚き火が大きい', () => {
    const fires = [1, 2, 3, 4, 5].map((heat) => shot({ kind: 'home', heat }, SIZES[1]));
    expect(new Set(fires).size).toBe(fires.length);
  });
});

describe('カモのふきだしと、クラスの道（D440）', () => {
  const career: Career = { ...newCareer('2027-01-02', 'stage'), name: 'ソラマメ' };

  it('1戦目ははじめてのレース。まだ何も読めていなければ、やる気を言う。英語の文もある', () => {
    const memo = memoOf(career);
    expect(bubbleText(memo, 0, true)).toBe('はじめてのレース！');
    const moods = ([-2, -1, 0, 1, 2] as const).map((m) => bubbleText(memo, m, false));
    expect(new Set(moods).size).toBe(moods.length);
    for (const text of moods) expect(EN[text], text).toBeTruthy();
  });

  it('いちばん得意な区間が読めたら、それを言う。まだ確かでなければ「かも」', () => {
    const memo = memoOf(career);
    const read = (sure: boolean): string =>
      bubbleText({ ...memo, sections: { ...memo.sections, swim: { ...memo.sections.swim, grade: '◎', sure } } }, 0, false);
    expect(read(true)).toBe('水なら、まかせて！');
    expect(read(false)).toBe('水、得意かも！');
  });

  it('いまのクラスに印がつき、通ってきたクラスは済みになる', () => {
    expect(roadHtml('maiden')).toMatch(/class="now"[^>]*>未</);
    expect(roadHtml('junkessho')).toMatch(/class="done">未<.*class="done">L<.*class="now"[^>]*>重賞<.*>G1</s);
  });
});

describe('絵の高さ（D440）', () => {
  it('下の札が画面に入るように決め、低すぎ・高すぎにしない', () => {
    expect(sceneHeight(740, 560, 2)).toBe(90);
    expect(sceneHeight(600, 560, 2)).toBe(56);
    expect(sceneHeight(1200, 560, 2)).toBe(108);
  });

  it('結果は、低い画面でも、着順・ひとこと・タイムが入る高さを残す', () => {
    expect(sceneHeight(568, 560, 2, 'end')).toBeGreaterThanOrEqual(76);
  });
});
