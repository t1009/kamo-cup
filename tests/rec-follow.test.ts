/**
 * 自分のカモを追うカメラ（D359。scripts/rec-follow.ts。ロング動画と Remotion のショートで同じものを使う）。
 */
import { describe, expect, it } from 'vitest';
import { followPositions, mineAt } from '../scripts/rec-follow.ts';

/** レースの絵の場所（CSS）と、切り出しの大きさ。 */
const RECT = { x: 0, y: 200, width: 360, height: 224 };
const SIZE = { w: 180, h: 224 };
const FPS = 30;

describe('自分のカモを追うカメラ（D359）', () => {
  it('自分のカモ（絵の画素）を真ん中に、レースの絵の中に収める', () => {
    // 絵の (100, 50) → CSS の中心 (216, 304)。左上は (126, 192) だが、縦は絵の高さいっぱいなので 200 にそろう
    expect(followPositions([10, 10.1], RECT, [{ w: 9, x: 100, y: 50 }], SIZE, FPS)).toEqual([
      { x: 126, y: 200 },
      { x: 126, y: 200 },
    ]);
    // 右のはしでは、絵の外に出ない
    expect(followPositions([10], RECT, [{ w: 9, x: 170, y: 50 }], SIZE, FPS)).toEqual([{ x: 180, y: 200 }]);
  });

  it('カモが動くと、なめらかに寄せる（場面の頭の前から動かしておくので、頭ではね戻らない）', () => {
    const mine = [
      { w: 0, x: 40, y: 50 },
      { w: 10, x: 120, y: 50 },
    ];
    const [a, b, c] = followPositions([9.9, 10.05, 10.5], RECT, mine, SIZE, FPS);
    expect(a!.x).toBe(6);
    expect(b!.x).toBeGreaterThan(a!.x);
    expect(b!.x).toBeLessThan(166);
    expect(c!.x).toBeGreaterThan(b!.x);
  });

  it('自分のカモの記録がなければ、レースの絵のまん中', () => {
    expect(followPositions([10], RECT, [], SIZE, FPS)).toEqual([{ x: 90, y: 200 }]);
  });
});

describe('ある時刻の自分のカモの場所（サムネイルの矢印。D368）', () => {
  it('その時刻より前の、いちばん新しい記録のカモの中心（CSS）。記録がなければ null', () => {
    const mine = [
      { w: 0, x: 40, y: 50 },
      { w: 10, x: 100, y: 50 },
    ];
    // 絵の (100, 50) → CSS の中心 (216, 304)
    expect(mineAt(RECT, mine, 10.5)).toEqual({ x: 216, y: 304 });
    expect(mineAt(RECT, mine, 5)).toEqual({ x: 96, y: 304 });
    expect(mineAt(RECT, [], 5)).toBeNull();
  });
});
