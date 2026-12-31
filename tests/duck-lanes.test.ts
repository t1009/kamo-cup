/**
 * 作戦の絵の、カモの並べ方（D445）のテスト: 何羽いても重ならない・はみ出さない・すいていれば大きく描く。
 */
import { describe, expect, it } from 'vitest';
import { laneLayout, lanePlaces, type LaneLayout } from '../src/pixel/duck-lanes.ts';
import { drawStage, type StageShot } from '../src/pixel/duck-stage.ts';
import { Raster } from '../src/pixel/raster.ts';

/** 絵の大きさ（px）: スマホの幅（320・360・375・390）とパソコンの幅に、いちばん低い・ふつう・いちばん高い絵。 */
const WIDTHS = [320, 360, 375, 390, 506];
const HEIGHTS = [112, 152, 182, 216];
/** カモの絵の1辺（ドット。いちばん高い帽子もふくむ）。 */
const BIRD = 16;
/** 1つの列に、これだけいても重ならない数（自分もふくむ。10羽以上は、KAMO CUP でもまれ）。 */
const MANY = 9;

/** 2羽の絵の四角が重なっているか。 */
const touching = (a: { x: number; y: number }, b: { x: number; y: number }, size: number): boolean => Math.abs(a.x - b.x) < size && Math.abs(a.y - b.y) < size;

/** 3つの列に count 羽ずつ並べた場所。 */
const everyone = (count: number, width: number, height: number, layout: LaneLayout): { x: number; y: number }[] =>
  [0, 1, 2].flatMap((side) => lanePlaces(count, side, { width, height }, layout));

/** 絵の大きさの、すべての組み合わせ。 */
const SIZES = WIDTHS.flatMap((width) => HEIGHTS.map((height) => ({ width, height })));

describe('作戦の絵のカモの並べ方（D445）', () => {
  it('1つの列に9羽いても、帽子まで入れて、どの2羽も重ならない', () => {
    for (const { width, height } of SIZES)
      for (let most = 1; most <= MANY; most++) {
        const layout = laneLayout(most, { width, height });
        for (let count = 1; count <= most; count++) {
          const places = everyone(count, width, height, layout);
          const pairs = places.flatMap((a, k) => places.slice(k + 1).filter((b) => touching(a, b, BIRD * layout.scale)));
          expect(pairs, `${String(width)}x${String(height)} ${String(count)}/${String(most)}羽`).toEqual([]);
        }
      }
  });

  it('1〜12羽のどれでも、頼んだ数だけ並び、絵からはみ出さない', () => {
    for (const { width, height } of SIZES)
      for (let count = 1; count <= 12; count++) {
        const layout = laneLayout(count, { width, height });
        const size = BIRD * layout.scale;
        const places = everyone(count, width, height, layout);
        expect(places).toHaveLength(count * 3);
        expect(places.filter(({ x, y }) => x < 0 || y < 0 || x + size > width || y + size > height)).toEqual([]);
      }
  });

  it('12羽がみな1つの列にいても、体の半分より多くは重ならない', () => {
    for (const { width, height } of SIZES) {
      const layout = laneLayout(12, { width, height });
      const size = BIRD * layout.scale;
      const places = everyone(12, width, height, layout);
      expect(places.flatMap((a, k) => places.slice(k + 1).filter((b) => touching(a, b, size / 2)))).toEqual([]);
    }
  });

  it('すいていれば大きく、混むほど小さく描く', () => {
    const scales = [1, 2, 6, 9].map((most) => laneLayout(most, { width: 390, height: 182 }).scale);
    expect(scales).toEqual([4, 4, 3, 2]);
  });

  it('自分（最後の1羽）は、いちばん手前にいる', () => {
    const size = { width: 390, height: 182 };
    for (let count = 2; count <= MANY; count++) {
      const places = lanePlaces(count, 1, size, laneLayout(count, size));
      expect(Math.max(...places.map(({ y }) => y))).toBe(places.at(-1)!.y);
    }
  });
});

describe('作戦の絵のカモの散らばり方（D445）', () => {
  const area = { width: 390, height: 182 };

  it('1羽だけの列（自分が来る分は空けてある）でも、奥の柵ぎわではなく、まんなかあたりにいる', () => {
    const layout = laneLayout(6, area);
    const [rival] = lanePlaces(2, 0, area, layout);
    const middle = rival!.y + (BIRD * layout.scale) / 2;
    expect(middle).toBeGreaterThan(area.height * 0.4);
    expect(middle).toBeLessThan(area.height * 0.8);
  });

  it('横一列にそろわない（同じ高さに3羽以上並ばない）', () => {
    const layout = laneLayout(6, area);
    const heights = everyone(4, area.width, area.height, layout).map(({ y }) => y);
    for (const side of [0, 1, 2]) expect(new Set(heights.slice(side * 4, side * 4 + 4)).size).toBeGreaterThanOrEqual(3);
  });
});

describe('作戦の絵の細かさ（D445）', () => {
  const lanes: StageShot = { kind: 'lanes', lane: 4, rivals: [{ look: 64, lane: 1, side: 2 }], mine: 1 };

  it('作戦の絵だけ、縦も横も2倍の細かさで返る（3px のドットでも描けるように）', () => {
    const fine = drawStage(new Raster(195, 91), lanes, 12, 0);
    expect([fine.w, fine.h]).toEqual([390, 182]);
    const home = drawStage(new Raster(195, 91), { kind: 'home', heat: 3 }, 12, 0);
    expect([home.w, home.h]).toEqual([195, 91]);
  });
});

describe('相手が1羽だけの列（D446）', () => {
  it('列のはしに寄らず、横のまんなかあたりにいる。自分が来ても、重ならない', () => {
    for (const { width, height } of SIZES)
      for (const most of [4, 6, 8]) {
        const layout = laneLayout(most, { width, height });
        const size = BIRD * layout.scale;
        const [rival, mine] = lanePlaces(2, 1, { width, height }, layout);
        const middle = rival!.x + size / 2 - width / 2;
        expect(Math.abs(middle), `${String(width)}x${String(height)} ${String(most)}`).toBeLessThanOrEqual(width / 3 / 5);
        expect(touching(rival!, mine!, size)).toBe(false);
        expect(mine!.y).toBeGreaterThan(rival!.y);
      }
  });
});
