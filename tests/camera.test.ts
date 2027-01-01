/**
 * レースの中継のカメラ（D419 → D424。持ち主の「ズームが多すぎて目が痛い」「寄り方にも工夫してほしい」）のテスト。
 * いつ・だれに寄るかの決まりと、寄り方（見ているカモの場所を動かさずに、その場で1段だけ大きくする）。
 */
import { describe, expect, it } from 'vitest';
import { closeUp, director, SHOT_MS } from '../src/web/duck/camera.ts';

/** 自分のカモの添字と、勝ったカモの添字。 */
const MINE = 2;
const WINNER = 5;
/** 絵の大きさ（ドット。390px のスマホ）と、1ドットの大きさ（画素）。 */
const [WIDTH, HEIGHT, SCALE] = [194, 112, 2];

describe('中継のカメラ（いつ寄るか）', () => {
  it('自分のカモのハプニングに、1レースに1回だけ寄る', () => {
    const camera = director(MINE);
    camera.mishap(1000, 0.2);
    expect(camera.look(1000)).toEqual({ i: MINE, kind: 'mine' });
    expect(camera.look(1000 + SHOT_MS.mine)).toBeNull();
    camera.mishap(9000, 0.6);
    expect(camera.look(9000)).toBeNull();
  });

  it('スタートと、何もないあいだは引きの絵', () => {
    const camera = director(MINE);
    for (const now of [0, 100, 5000]) expect(camera.look(now)).toBeNull();
  });

  it('ゴール前のハプニングには寄らない（ゴールの寄りと続けて2回にならないように）', () => {
    const camera = director(MINE);
    camera.mishap(9000, 0.85);
    expect(camera.look(9000)).toBeNull();
  });

  it('よその子が勝ったら、ゴールのあとも寄らない（D459。止まったカモが全員見える引きの絵のまま。寄ると、自分のカモが絵の外に切れた）', () => {
    const camera = director(MINE);
    for (const now of [9000, 9500, 12_000]) {
      camera.goal(WINNER, now, true);
      expect(camera.look(now)).toBeNull();
    }
  });

  it('勝ったカモがもう絵の外なら寄らない。ゴール前にもう寄っていても寄らない', () => {
    const away = director(WINNER);
    away.goal(WINNER, 9000, false);
    away.goal(WINNER, 9100, true);
    expect(away.look(9100)).toBeNull();
    const close = director(WINNER);
    close.closeFinish();
    close.goal(WINNER, 9000, true);
    expect(close.look(9000)).toBeNull();
  });

  it('自分が1着か、見物のレースなら、すぐに勝ったカモに寄る', () => {
    for (const mine of [WINNER, -1]) {
      const camera = director(mine);
      camera.goal(WINNER, 9000, true);
      expect(camera.look(9000)).toEqual({ i: WINNER, kind: 'winner' });
      expect(camera.look(9000 + SHOT_MS.winner)).toBeNull();
    }
  });

  it('1着がゴールしたら、残っていた寄りをやめる', () => {
    const camera = director(MINE);
    camera.mishap(8000, 0.79);
    camera.goal(WINNER, 8100, true);
    expect(camera.look(8100)).toBeNull();
    camera.mishap(8200, 0.5);
    expect(camera.look(8200)).toBeNull();
  });

  it('見物のレース（自分のカモがいない）は、ハプニングに寄らない', () => {
    const camera = director(-1);
    camera.mishap(10, 0.1);
    expect(camera.look(20)).toBeNull();
  });
});

/** 絵の中の点（ドット）が、寄ったときに画面のどこに映るか（画素）。 */
const seen = (box: ReturnType<typeof closeUp>, x: number, y: number) => ({ x: x * box.dot + box.left, y: y * box.dot + box.top });

describe('寄り方', () => {
  it('1ドットを1画素だけ大きくする（スマホは2から3へ。半端な倍率にしない）', () => {
    const box = closeUp({ x: 90, y: 60 }, WIDTH, HEIGHT, SCALE);
    expect(box.dot).toBe(SCALE + 1);
    expect(Number.isInteger(box.left) && Number.isInteger(box.top)).toBe(true);
  });

  it('見ているカモは、引きの絵とほとんど同じ場所に映る（目で追いなおさなくてよい）', () => {
    for (const x of [30, 60, 97, 130, 160])
      for (const y of [30, 56, 90]) {
        const at = seen(closeUp({ x, y }, WIDTH, HEIGHT, SCALE), x, y);
        expect(Math.abs(at.x - x * SCALE), `${String(x)},${String(y)}`).toBeLessThanOrEqual(16);
        expect(Math.abs(at.y - y * SCALE), `${String(x)},${String(y)}`).toBeLessThanOrEqual(16);
      }
  });

  it('絵の外を映さない。はしのカモも、体が切れない', () => {
    for (const x of [-20, 0, 10, 97, 186, 230])
      for (const y of [0, 12, 56, 102, 130]) {
        const box = closeUp({ x, y }, WIDTH, HEIGHT, SCALE);
        expect(box.left).toBeLessThanOrEqual(0);
        expect(box.top).toBeLessThanOrEqual(0);
        expect(WIDTH * box.dot + box.left).toBeGreaterThanOrEqual(WIDTH * SCALE);
        expect(HEIGHT * box.dot + box.top).toBeGreaterThanOrEqual(HEIGHT * SCALE);
      }
    for (const y of [8, 104]) {
      const box = closeUp({ x: 97, y }, WIDTH, HEIGHT, SCALE);
      expect(seen(box, 97, y - 8).y).toBeGreaterThanOrEqual(0);
      expect(seen(box, 97, y + 8).y).toBeLessThanOrEqual(HEIGHT * SCALE);
    }
  });
});
