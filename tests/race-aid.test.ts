/**
 * レースの絵の手助け（D237）のテスト。先頭が画面の右に外れたときの知らせと、同じところにいるカモのずらし。
 */
import { describe, expect, it } from 'vitest';
import { leaderAhead, overlapNudge } from '../src/web/duck/race-aid.ts';

/** 1m を 4画素、カメラは 0。 */
const sx = (m: number) => m * 4;

describe('先頭が見えないときの知らせ（D237）', () => {
  it('先頭が画面の右に外れたら、先頭と、自分のカモから何m 先か', () => {
    expect(leaderAhead([40, 100, 70], 0, sx, 300)).toEqual({ lead: 1, meters: 60 });
  });

  it('先頭が画面の中なら、知らせない', () => {
    expect(leaderAhead([40, 60, 50], 0, sx, 300)).toBeNull();
  });

  it('自分が先頭・見物のレース（自分のカモがいない）なら、知らせない', () => {
    expect(leaderAhead([100, 40], 0, sx, 300)).toBeNull();
    expect(leaderAhead([40, 100], -1, sx, 300)).toBeNull();
  });
});

describe('同じところにいるカモをずらす（D237）', () => {
  it('同じ座標の2羽は、あとから描くほうを下へずらす', () => {
    const d = overlapNudge(
      [
        { x: 50, y: 20 },
        { x: 50, y: 20 },
      ],
      [0, 1],
    );
    expect(d[0]).toBe(0);
    expect(d[1]).toBeGreaterThan(0);
  });

  it('はなれているカモは、ずらさない', () => {
    expect(
      overlapNudge(
        [
          { x: 50, y: 20 },
          { x: 80, y: 20 },
          { x: 50, y: 40 },
        ],
        [0, 1, 2],
      ),
    ).toEqual([0, 0, 0]);
  });

  it('3羽が同じところにいても、3羽とも別の高さになる', () => {
    const pts = [
      { x: 50, y: 20 },
      { x: 50, y: 20 },
      { x: 50, y: 20 },
    ];
    const d = overlapNudge(pts, [0, 1, 2]);
    expect(new Set(d.map((v, i) => pts[i]!.y + v)).size).toBe(3);
  });
});
