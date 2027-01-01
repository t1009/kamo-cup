/**
 * ゴールの線を越えたあとのカモ（D459。辛口レビューの「ゴールのあと、だれもいない」）。
 * 前は、同じ速さのまま画面の外へ走りぬけ、空の走路だけが1秒以上映っていた。線の先で足をゆるめて、着順に並んで歩く。
 */

/** 線を越えるときの速さ（1 tick に m）。 */
const SPEED = 1.1;
/** 1着が止まるところ（線からドット）と、着順ごとに手前へずらす幅・いちばん後ろのカモが線から離れる幅。 */
const ROOM = { first: 58, step: 12, last: 8 } as const;
/** 足をゆるめたあとに歩く速さ（1 tick にドット。止まると、絵がかたまって見えた）。 */
const STROLL = 0.35;
/** 足をゆるめたあとの、足ぶみの速さ（1 tick に切りかえる回数。走っているときは 1.5〜4）。 */
export const STROLL_BEAT = 1;
/** 止まったとみなす、止まるところまでの近さ（割合）。 */
const HALT = 0.97;

/** その着順のカモが止まるところ（線からドット）。place は 0 が1着。 */
function restDots(place: number, ducks: number): number {
  const step = Math.min(ROOM.step, (ROOM.first - ROOM.last) / Math.max(1, ducks - 1));
  return ROOM.first - place * step;
}

/** 線を越えて ticks たったときの、線からの進み（m）と、止まったか。 */
export function runOut(ticks: number, place: number, ducks: number, dotsPerM: number): { metres: number; halted: boolean } {
  const room = restDots(place, ducks) / dotsPerM;
  const share = 1 - Math.exp((-SPEED * ticks) / room);
  return { metres: room * share + (STROLL * ticks * share) / dotsPerM, halted: share >= HALT };
}

/** ゴールのあと、線の先に見せる広さ（ドット）。絵の半分まで見せて、止まったカモを全員入れる。 */
export const afterGoal = (width: number): number => Math.round(width / 2);

/** 写真判定で止める長さ（ミリ秒）。 */
const PHOTO_MS = 1600;
/** 写真判定で止める長さ（ミリ秒）: 自分のカモが争っているか、見物のレース（me が -1）だけ。よその2羽の判定では止めない。 */
export const photoPause = (pair: readonly number[], me: number): number => (me === -1 || pair.includes(me) ? PHOTO_MS : 0);

/** 結果の画面へうつりはじめるまでの、ゴールからの長さ（tick）: 全員が入ってからと、負けた自分のカモが入ってから。 */
const END_TICKS = { all: 6, mine: 10 } as const;
/** レースを終わりにする時刻（tick）。me は自分のカモ（見物なら -1）。負けたら、自分の着順を読めるだけ見せて、ほかのカモは待たない。 */
export function endTick(finish: readonly number[], me: number): number {
  const all = Math.max(...finish) + END_TICKS.all;
  const mine = finish[me];
  return mine === undefined || mine === Math.min(...finish) ? all : Math.min(all, mine + END_TICKS.mine);
}

/** 勝ったカモが跳ねる高さ（ドット）と、1回跳ねる長さ（tick）。 */
const GLAD = { dots: 6, ticks: 7 } as const;
/** 勝ってから ticks たったときの、跳ねている高さ（ドット）。 */
export const gladHop = (ticks: number): number => Math.round(GLAD.dots * Math.abs(Math.sin((Math.PI * ticks) / GLAD.ticks)));
