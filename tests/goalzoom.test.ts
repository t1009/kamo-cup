/**
 * ゴール前の2倍の寄り（D232）のテスト。持ち主の「ゴール時の拡大がちょっと内と外で大きく分かれたときが、わかりにくい」。
 * 先頭と横に近いカモ（ゴールを争っているカモ）の全員が2倍の枠に入るときだけ寄る。内と外に分かれて入らないときは、寄らない（引きの絵で全員が見える）。
 */
import { describe, expect, it } from 'vitest';
import { goalZoomBox } from '../src/web/duck/zoom.ts';

/** 枠に入れられる広さ（横・縦。画素）。 */
const FW = 100;
const FH = 30;

describe('ゴール前の寄り（D232）', () => {
  it('争っているカモが全員、枠に入るなら、その全員を囲む', () => {
    // 添字0（先頭）・1・2 が横に近く、縦もそろっている。3 は遠く後ろ
    const pts = [
      { x: 300, y: 40 },
      { x: 290, y: 50 },
      { x: 270, y: 60 },
      { x: 100, y: 90 },
    ];
    expect(goalZoomBox(pts, [0, 1, 2, 3], 1, FW, FH)).toEqual({ x0: 270, x1: 300, y0: 40, y1: 60 });
  });

  it('争っているカモが内と外に分かれて、全員は入らないなら、寄らない', () => {
    const pts = [
      { x: 300, y: 20 },
      { x: 295, y: 95 },
      { x: 280, y: 30 },
    ];
    expect(goalZoomBox(pts, [0, 1, 2], 2, FW, FH)).toBeNull();
  });

  it('争う相手がいない（先頭が独走）なら、寄らない', () => {
    const pts = [
      { x: 300, y: 40 },
      { x: 150, y: 40 },
    ];
    expect(goalZoomBox(pts, [0, 1], 0, FW, FH)).toBeNull();
  });

  it('見るカモ（自分のカモ）が争いの外（後ろ）なら、寄らない', () => {
    const pts = [
      { x: 300, y: 40 },
      { x: 295, y: 45 },
      { x: 120, y: 45 },
    ];
    expect(goalZoomBox(pts, [0, 1, 2], 2, FW, FH)).toBeNull();
  });
});
