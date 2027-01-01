/**
 * レースのある時刻の並びと、自分のカモの順位が動いたところ（D460。辛口レビューの「自分のカモの順位が動いた瞬間に、実況が別の話をしている」）。
 * 実況を選ぶ duckcast.ts が使う。レースの計算と着順には関わらない。
 */

import { SLOT } from './duckslots.ts';

/** ある時刻の並び。order は先頭からの添字、rank は [添字] の順位（0 が先頭）、pos は位置（m）。 */
export interface Scene {
  order: number[];
  rank: number[];
  pos: readonly number[];
}
/** 毎 tick の位置（m）。[tick][出走表の順] */
type Track = readonly (readonly number[])[];

/** その tick の並び。 */
export function sceneAt(track: Track, tick: number): Scene {
  const pos = track[Math.max(0, Math.min(track.length - 1, Math.round(tick)))]!;
  const order = [...pos.keys()].toSorted((a, b) => pos[b]! - pos[a]!);
  const rank = pos.map((_, i) => order.indexOf(i));
  return { order, rank, pos };
}

/** 順位が変わったあと、そのままでいる時間（tick。画面でおよそ0.5秒。並んで走って入れ替わりつづけるのを、いちいち言わない）。 */
const HOLD = 3;
/** すんだ動きにしない時間（tick。画面でおよそ0.7秒）。順位が変わってから、これより長く言えなかったら、もう言わない（D460 の5周目。「ずっと4番手なのに『下がっていく』」）。 */
const FRESH = 5;
/** 何羽かわしたかを数えるとき、くらべる前の時刻（tick。およそ2秒）。 */
export const MOVE_BACK = 16;
/** 1つの入れ替わりでも言う、いちばん下の順位（0 が先頭）。 */
const FRONT = 2;
/** それより後ろで、言うだけの動きにする、変わった順位の数。 */
const BIG_MOVE = 2;

/** 自分のカモの1回の動き（was は、前に言ったときの並び）。 */
export interface Move {
  tick: number;
  was: Scene;
  now: Scene;
}
/** 動きを探すところ。busy は、その時に、もっと大事な行が近くにあるか（あれば、空いたところで、そのときの順位で言う）。 */
interface Watch {
  track: Track;
  me: number;
  from: number;
  to: number;
  busy?: (tick: number, isFall: boolean) => boolean;
}

/** 言うだけの動きか（前の3番手までの入れ替わりか、2つ以上の動き）。 */
const isBig = (before: number, after: number): boolean => Math.min(before, after) <= FRONT || Math.abs(before - after) >= BIG_MOVE;

/** 先頭が替わったところ（before は、それまでの先頭）。 */
interface LeadChange {
  tick: number;
  lead: number;
  before: number;
}
/** 先頭が替わって、そのままになったところを、前から順に。 */
export function leadChanges(track: Track, from: number, to: number): LeadChange[] {
  const found: LeadChange[] = [];
  let before = sceneAt(track, from).order[0]!;
  for (let tick = from + 1; tick < to; tick++) {
    const lead = sceneAt(track, tick).order[0]!;
    if (lead === before || sceneAt(track, tick + HOLD).order[0] !== lead) continue;
    found.push({ tick, lead, before });
    before = lead;
  }
  return found;
}

/** くらべるもとの並び: 前に言ったときか、少し前か、新しいほう（ずっと前に抜いたカモまで「まとめてかわして」と数えない）。少し前から順位が変わっていなければ、前に言ったとき。 */
function recent(track: Track, { me, tick, was, last }: { me: number; tick: number; was: Scene; last: number }): Scene {
  if (tick - last <= MOVE_BACK) return was;
  const near = sceneAt(track, tick - MOVE_BACK);
  const now = sceneAt(track, tick);
  return Math.sign(near.rank[me]! - now.rank[me]!) === Math.sign(was.rank[me]! - now.rank[me]!) ? near : was;
}

/** 自分のカモの順位が動いて、そのままになったところを、前から順に。 */
export function ownMoves({ track, me, from, to, busy }: Watch): Move[] {
  const found: Move[] = [];
  let was = sceneAt(track, from);
  /** くらべるもとの並びの時刻と、最後に言った時刻（言えなかった動きは、次の動きを待たせない）。 */
  let last = -Infinity;
  let told = -Infinity;
  /** いまの動きが始まった時刻（動いていなければ null）。 */
  let since: number | null = null;
  for (let tick = from + 1; tick < to; tick++) {
    const now = sceneAt(track, tick);
    const [before, after, later] = [was.rank[me]!, now.rank[me]!, sceneAt(track, tick + HOLD).rank[me]!];
    const isHeld = Math.sign(before - after) === Math.sign(before - later);
    if (before === after || !isHeld || !isBig(before, after)) {
      since = null;
      continue;
    }
    // 順位がまた動いたら、そこから数えなおす
    if (since === null || sceneAt(track, tick - 1).rank[me] !== after) since = tick;
    if (tick - since <= FRESH) {
      if (tick - told < SLOT || busy?.(tick, after > before && before !== 0)) continue;
      found.push({ tick, was: recent(track, { me, tick, was, last }), now });
      told = tick;
    }
    since = null;
    was = now;
    last = tick;
  }
  return found;
}
