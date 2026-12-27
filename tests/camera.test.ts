/**
 * レースの中継のカメラ（D419。持ち主の「レース映像がチープすぎる」→「カメラ切り替えと字幕の見本を作ってください」）のテスト。
 * いつ・だれに寄るかの決まり。時刻は、画面の速さに合わせたカメラの時計（ミリ秒）。
 */
import { describe, expect, it } from 'vitest';
import { closeUp, director, GOAL_HOLD_MS, SHOT_MS, WIDE_MS } from '../src/web/duck/camera.ts';

/** 自分のカモの添字と、先頭のカモの添字。 */
const MINE = 2;
const LEAD = 5;

describe('中継のカメラ', () => {
  it('スタートは自分のカモに寄り、時間がたつと引きにもどる', () => {
    const camera = director(MINE);
    camera.start(0);
    expect(camera.look(1, 0, LEAD)).toEqual({ i: MINE, kind: 'start' });
    expect(camera.look(SHOT_MS.start, 0, LEAD)).toBeNull();
  });

  it('中ほどで、先頭が自分でなければ、1回だけ先頭を映す', () => {
    const camera = director(MINE);
    expect(camera.look(5000, 0.3, LEAD)).toBeNull();
    expect(camera.look(5000, 0.5, LEAD)).toEqual({ i: LEAD, kind: 'lead' });
    expect(camera.look(5000 + SHOT_MS.lead, 0.6, LEAD)).toBeNull();
    expect(camera.look(20_000, 0.7, LEAD)).toBeNull();
  });

  it('自分が先頭なら、先頭を映しに行かない（追いぬかれたら映す）', () => {
    const camera = director(MINE);
    expect(camera.look(5000, 0.5, MINE)).toBeNull();
    expect(camera.look(6000, 0.6, LEAD)).toEqual({ i: LEAD, kind: 'lead' });
  });

  it('自分のカモの実況で寄る。寄ったすぐあとは引きの絵を見せてから。ハプニングは、待たずに寄る', () => {
    const camera = director(MINE);
    camera.event(1000, 0.2, false);
    expect(camera.look(1000, 0.2, LEAD)).toEqual({ i: MINE, kind: 'mine' });
    const wide = 1000 + SHOT_MS.mine + 1;
    camera.event(wide, 0.3, false);
    expect(camera.look(wide, 0.3, LEAD)).toBeNull();
    camera.event(wide + 1, 0.3, true);
    expect(camera.look(wide + 1, 0.3, LEAD)).toEqual({ i: MINE, kind: 'mine' });
    camera.event(wide + SHOT_MS.mine + WIDE_MS + 1, 0.35, false);
    expect(camera.look(wide + SHOT_MS.mine + WIDE_MS + 1, 0.35, LEAD)).toEqual({ i: MINE, kind: 'mine' });
  });

  it('ゴール前は、ただの実況では寄らない（ゴール前の寄りにまかせる）', () => {
    const camera = director(MINE);
    camera.event(9000, 0.85, false);
    expect(camera.look(9000, 0.85, LEAD)).toBeNull();
  });

  it('1着がゴールしても、自分のカモが走っているあいだは引きの絵（自分のゴールを映す）。ゴールしたら、勝ったカモに1回だけ寄る', () => {
    const camera = director(MINE);
    camera.goal(LEAD, 9000, false);
    expect(camera.look(9000, 1, LEAD)).toBeNull();
    camera.goal(LEAD, 9500, true);
    expect(camera.look(9500, 1, LEAD), '自分のゴールの瞬間は、まだ引きの絵').toBeNull();
    const cut = 9500 + GOAL_HOLD_MS;
    camera.goal(LEAD, cut, true);
    expect(camera.look(cut, 1, LEAD)).toEqual({ i: LEAD, kind: 'winner' });
    camera.goal(LEAD, cut + SHOT_MS.winner, true);
    expect(camera.look(cut + SHOT_MS.winner, 1, LEAD)).toBeNull();
  });

  it('自分が1着か、見物のレースなら、すぐに勝ったカモに寄る', () => {
    for (const mine of [LEAD, -1]) {
      const camera = director(mine);
      camera.goal(LEAD, 9000, true);
      expect(camera.look(9000, 1, LEAD)).toEqual({ i: LEAD, kind: 'winner' });
    }
  });

  it('1着がゴールしたら、残っていた寄りをやめ、そのあとのハプニングにも寄らない', () => {
    const camera = director(MINE);
    camera.event(8900, 0.99, true);
    camera.goal(LEAD, 9000, false);
    expect(camera.look(9000, 1, LEAD)).toBeNull();
    camera.event(9100, 1, true);
    expect(camera.look(9100, 1, LEAD)).toBeNull();
  });

  it('見物のレース（自分のカモがいない）は、スタートと実況では寄らず、先頭は映す', () => {
    const camera = director(-1);
    camera.start(0);
    camera.event(10, 0.1, true);
    expect(camera.look(20, 0.1, LEAD)).toBeNull();
    expect(camera.look(5000, 0.5, LEAD)).toEqual({ i: LEAD, kind: 'lead' });
  });
});

describe('寄るときに切り取る場所', () => {
  it('2倍の枠（たて横とも半分）が、絵からはみ出さない', () => {
    for (const [x, y] of [
      [-50, -50],
      [0, 0],
      [96, 56],
      [400, 400],
    ] as const) {
      const box = closeUp(x, y, 192, 112);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x).toBeLessThanOrEqual(96);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeLessThanOrEqual(56);
      expect(Number.isInteger(box.x) && Number.isInteger(box.y)).toBe(true);
    }
  });

  it('カモは枠の左寄りに入り、前が広く見える', () => {
    const box = closeUp(100, 60, 192, 112);
    expect(100 - box.x).toBeGreaterThan(0);
    expect(100 - box.x).toBeLessThan(192 / 4);
  });
});
