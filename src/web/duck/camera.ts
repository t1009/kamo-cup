/**
 * レースの中継のカメラ（D419 → D424）: いつ・だれに寄るかと、寄り方。
 * D419 は平均3.5回、映像の4割を2倍に寄せていて、持ち主の「ズームが多すぎて目が痛い」。D424 から、寄るのは自分のカモのハプニングに1回と、ゴールに1回まで。
 * 寄り方は、見ているカモの場所を動かさずに、その場で1段（1ドットを1画素）だけ大きくする。ゴール前の寄り（zoom.ts）も、同じ寄り方。
 */

/** 寄りのわけ（自分のカモのハプニング・勝ったカモ）。 */
export type ShotKind = 'mine' | 'winner';
/** 1つの寄り。i は映すカモ（出走表の添字）。 */
export interface Shot {
  i: number;
  kind: ShotKind;
}

/** 寄っている長さ（ミリ秒）。 */
export const SHOT_MS: Record<ShotKind, number> = { mine: 1800, winner: 4500 };
/** 自分のカモがゴールしてから、勝ったカモに切りかえるまで（ミリ秒。自分のゴールの瞬間を見せる）。 */
export const GOAL_HOLD_MS = 500;
/** ハプニングに寄るのをやめる進み（全長に対する割合）。ゴールの寄りと続けて2回にならないように。 */
const LAST_AT = 0.8;
/** 絵のはしから、カモの体の半分とすこし（ドット）。これより外は切れないように、はしに合わせて寄る。 */
const EDGE = 16;

/** 寄った絵の映し方。dot は1ドットの大きさ（画素）、left・top は絵の左上を置く場所（画素。0 以下）。 */
export interface CloseUp {
  dot: number;
  left: number;
  top: number;
}

/** 寄るときに動かさない点（0〜size）。まんなかでは見ている点のまま、はしに近いときは、はしに合わせる。 */
const anchor = (at: number, size: number): number => Math.max(0, Math.min(1, (at - EDGE) / (size - EDGE * 2))) * size;

/** 見ている点 at（ドット）の場所を動かさずに、1ドットを scale 画素から1画素だけ大きくした映し方。 */
export function closeUp(at: { x: number; y: number }, width: number, height: number, scale: number): CloseUp {
  return { dot: scale + 1, left: -Math.round(anchor(at.x, width)), top: -Math.round(anchor(at.y, height)) };
}

/** カメラ係。now はカメラの時計（ミリ秒。2倍で見るときは2倍で進む）、prog は先頭の進み（0〜1）。 */
export interface Director {
  /** 自分のカモにハプニングが起きた（1レースに1回だけ寄る）。 */
  mishap: (now: number, prog: number) => void;
  /** ゴール前に寄った（zoom.ts）。ゴールのあとは、もう寄らない。 */
  closeFinish: () => void;
  /** 1着がゴールしたあと、毎コマ呼ぶ。mineDone（自分のカモがゴールした。見物なら true）になって少ししたら、勝ったカモ i に1回だけ寄る。それまでは引きの絵で、自分のゴールを映す。そのとき勝ったカモがもう絵の外（inView が false）なら、寄らない。 */
  goal: (i: number, now: number, mineDone: boolean, inView: boolean) => void;
  /** いまの寄り（引きの絵なら null）。 */
  look: (now: number) => Shot | null;
}

/** カメラ係を作る。mine は自分のカモ（見物のレースは -1）。 */
export function director(mine: number): Director {
  let shot: (Shot & { to: number }) | null = null;
  let mishapDone = false;
  /** 1着がゴールしたか・自分のカモがゴールした時刻・ゴールの寄りがすんだか。 */
  const goal = { over: false, mineAt: Infinity, done: false };
  const cut = (i: number, kind: ShotKind, now: number): void => {
    shot = { i, kind, to: now + SHOT_MS[kind] };
  };
  return {
    mishap: (now, prog) => {
      if (mine === -1 || mishapDone || goal.over || prog >= LAST_AT) return;
      mishapDone = true;
      cut(mine, 'mine', now);
    },
    closeFinish: () => {
      goal.done = true;
    },
    goal: (i, now, mineDone, inView) => {
      if (!goal.over) shot = null;
      goal.over = true;
      if (mineDone) goal.mineAt = Math.min(goal.mineAt, now);
      const hold = mine === -1 || mine === i ? 0 : GOAL_HOLD_MS;
      if (goal.done || now < goal.mineAt + hold) return;
      goal.done = true;
      if (inView) cut(i, 'winner', now);
    },
    look: (now) => {
      if (shot && now >= shot.to) shot = null;
      return shot && { i: shot.i, kind: shot.kind };
    },
  };
}
