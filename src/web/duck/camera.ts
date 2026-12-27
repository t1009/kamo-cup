/**
 * レースの中継のカメラ（D419）: いつ・だれに寄るか。ふだんは引きの絵で、見せ場だけ2倍に切りかえる。
 * 絵を切り取って映すのは race-view.ts。ゴール前の寄り（zoom.ts）は、ここより先に使う。
 */

/** 寄りのわけ（スタート・自分のカモの出来事・先頭・勝ったカモ）。 */
export type ShotKind = 'start' | 'mine' | 'lead' | 'winner';
/** 1つの寄り。i は映すカモ（出走表の添字）。 */
export interface Shot {
  i: number;
  kind: ShotKind;
}

/** 寄っている長さ（ミリ秒）。 */
export const SHOT_MS: Record<ShotKind, number> = { start: 1300, mine: 1500, lead: 1400, winner: 4500 };
/** 寄りと寄りのあいだに、引きの絵を見せておく長さ（ミリ秒。すぐ切りかわると、位置が分からなくなる）。 */
export const WIDE_MS = 1100;
/** 自分のカモがゴールしてから、勝ったカモに切りかえるまで（ミリ秒。自分のゴールの瞬間を見せる）。 */
export const GOAL_HOLD_MS = 500;
/** 先頭を映しに行く進み（全長に対する割合）と、ふつうの寄りをやめる進み（ゴール前は、ゴール前の寄りにまかせる）。 */
const LEAD_AT = 0.45;
const LAST_AT = 0.8;
/** 寄ったとき、カモを枠のどこに入れるか（絵の幅・高さに対する割合。前を広く見せる）。 */
const FRAME_AT = { x: 0.2, y: 0.24 } as const;

/** 0〜max に収めた、整数の位置。 */
const inside = (value: number, max: number): number => Math.round(Math.max(0, Math.min(max, value)));

/** 寄るときに切り取る、2倍の枠（たて横とも絵の半分）の左上。x・y はカモのまんなか（画素）。 */
export function closeUp(x: number, y: number, width: number, height: number): { x: number; y: number } {
  return { x: inside(x - width * FRAME_AT.x, width / 2), y: inside(y - height * FRAME_AT.y, height / 2) };
}

/** カメラ係。now はカメラの時計（ミリ秒。2倍で見るときは2倍で進む）、prog は先頭の進み（0〜1）。 */
export interface Director {
  start: (now: number) => void;
  /** 自分のカモの実況が出た。big はハプニング（待たずに寄る）。 */
  event: (now: number, prog: number, big: boolean) => void;
  /** 1着がゴールしたあと、毎コマ呼ぶ。mineDone（自分のカモがゴールした。見物なら true）になって少ししたら、勝ったカモ i に1回だけ寄る。それまでは引きの絵で、自分のゴールを映す。 */
  goal: (i: number, now: number, mineDone: boolean) => void;
  /** いまの寄り（引きの絵なら null）。 */
  look: (now: number, prog: number, leader: number) => Shot | null;
}

/** カメラ係を作る。mine は自分のカモ（見物のレースは -1）。 */
export function director(mine: number): Director {
  let shot: (Shot & { to: number }) | null = null;
  let freeAt = 0;
  let leadDone = false;
  /** 1着がゴールしたか・自分のカモがゴールした時刻・勝ったカモに寄ったか。 */
  const goal = { over: false, mineAt: Infinity, cut: false };
  const cut = (i: number, kind: ShotKind, now: number): void => {
    shot = { i, kind, to: now + SHOT_MS[kind] };
    freeAt = shot.to + WIDE_MS;
  };
  return {
    start: (now) => {
      if (mine !== -1) cut(mine, 'start', now);
    },
    event: (now, prog, big) => {
      if (goal.over) return;
      if (mine !== -1 && (big || (now >= freeAt && prog < LAST_AT))) cut(mine, 'mine', now);
    },
    goal: (i, now, mineDone) => {
      if (!goal.over) shot = null;
      goal.over = true;
      if (mineDone) goal.mineAt = Math.min(goal.mineAt, now);
      const hold = mine === -1 || mine === i ? 0 : GOAL_HOLD_MS;
      if (goal.cut || now < goal.mineAt + hold) return;
      goal.cut = true;
      cut(i, 'winner', now);
    },
    look: (now, prog, leader) => {
      if (!leadDone && leader !== mine && prog >= LEAD_AT && prog < LAST_AT && now >= freeAt) {
        leadDone = true;
        cut(leader, 'lead', now);
      }
      if (shot && now >= shot.to) shot = null;
      return shot && { i: shot.i, kind: shot.kind };
    },
  };
}
