/**
 * 実況の選び直し（D459。辛口レビューの「山場の3秒で、実況が別のレースをしゃべっている」）。画面に出すときだけ使う。
 * レースの計算が出す実況（duckrace.ts）は、性格や気質の手がかりが中心で、直線でも、争いと関係のないカモのひとことが残っていた。そこで、
 * - 直線に入ったら、ほかのカモのひとことをやめ、そのときの順位から「だれが抜いた・だれが並んだ」を言う（自分のカモの話を先に）
 * - 絵と食いちがう行（先頭なのに「前が詰まった」、下がっているのに「追いこんでくる」など）は出さない
 * - 自分のカモが1着でなければ、線を越えたときに着順を言う。1着なら、ゴールの行で喜ぶ
 * - そのカモの事情（最後の大舞台・はじめての1勝）と、レースで起きたことを、スタートとゴールの行に入れる（duckstory.ts）
 * - 自分のカモの様子の行は、はじめに1つ、まんなかで1つまで。ほかのカモの「何も起きていない」行は言わない
 * 結果の events は変えない（読みメモの手がかりは、前のまま）。
 */
import { clockSec, PHOTO_FINISH_TICKS, TICKS_PER_SEC } from './duckclock.ts';
import type { Pace } from './duckpace.ts';
import { SECTIONS, type RaceEvent, type RaceResult } from './duckrace.ts';
import { sideOf, type Side } from './duckside.ts';
import { isMishap, openingLine, ownGoal, winAfter, type RunStory } from './duckstory.ts';
import {
  PACE_TALK,
  TALK_BOXED,
  TALK_CLOSE_IN,
  TALK_DROP,
  TALK_DUEL,
  TALK_FLOW,
  TALK_FRONT,
  TALK_HOLD,
  TALK_KOUI,
  TALK_LEAD,
  TALK_LEAP,
  TALK_MY_WIN,
  TALK_PASSED,
  TALK_PUSH,
  TALK_RISE,
  TALK_SIDE,
  TALK_SPURT,
  TALK_SURGE,
  pickTalk,
} from './ducktalk.ts';
import { TACTIC_LABEL, type Tactic } from './ducktactic.ts';

/** 画面に出す実況の1行。cue は、直線で順位を見て足した行（turn）と、自分のカモのゴールの行（own）。lead は、その行が先頭だと言っているカモ（出すときに先頭が替わっていたら、出さない）。 */
export interface CastEvent extends RaceEvent {
  cue?: 'turn' | 'own';
  lead?: number;
}
/** 実況を選ぶのに見るもの。 */
type SeenRace = Pick<RaceResult, 'track' | 'finish' | 'order' | 'effects' | 'events' | 'splits'> & Partial<Pick<RaceResult, 'table'>>;
/** 名前を言うのに使う、出走表の1行。 */
interface Runner {
  lane: number;
  name: string;
  isPlayer?: boolean;
}

/** 先頭がここまで来たら、ほかのカモのひとことをやめる（全長に対する割合）。 */
const FINAL_AT = 0.72;
/** 順位を見て実況を足すところ（先頭の進み）と、はじめに順位をくらべるもとのところ。 */
const TURN_AT = { enter: 0.76, late: 0.9 } as const;
const COMPARE_FROM = 0.5;
/** まとめてかわした・下がった・うしろから来たとみなす、変わった順位の数。 */
const MOVE = { surge: 3, drop: 2, rise: 2 } as const;
/** 並んだ・差をつめているとみなす、先頭との差（m）。 */
const NEAR = { duel: 1, chase: 5 } as const;
/** 直線でも言う、ほかのカモの出来事（ここより前の順位なら。0 が先頭）。 */
const FRONT_RANK = 2;
/** 追いこんでいるかを見るとき、くらべる前の時刻（tick。およそ0.6秒）。 */
const LOOK_BACK = 10;
/** 「前を追う」と言う、いちばん下の着順。 */
const PUSH_PLACE = 4;
/** 前に言ったことを覚えておく時間（tick。およそ2.5秒）。自分のカモのつらい行のあとは「前を追う」とあおらず、「先頭に立った」は2度言わない。 */
const RECENT = 40;
/** スタートの様子を言う時刻（tick。ここまで）。 */
const START_TICKS = 24;
/** 自分のカモの様子の行を、1つずつにする分かれめ（先頭の進み。ここまでで1つ、ここから直線までで1つ）。 */
const MOOD_SPLIT = 0.35;
/** 線の手前で先頭に立った行を足すのに要る、ゴールまでの時間（tick。これより短いと、ゴールの行に消される）。 */
const LEAD_ROOM = 6;
/** 区間タイムの並びの、空の番号。 */
const FLY = SECTIONS.indexOf('fly');

/** ある時刻の並び。order は先頭からの添字、rank は [添字] の順位（0 が先頭）、pos は位置（m）。 */
interface Scene {
  order: number[];
  rank: number[];
  pos: readonly number[];
}

/** その tick の並び。 */
function sceneAt(track: SeenRace['track'], tick: number): Scene {
  const pos = track[Math.max(0, Math.min(track.length - 1, Math.round(tick)))]!;
  const order = [...pos.keys()].toSorted((a, b) => pos[b]! - pos[a]!);
  const rank = pos.map((_, i) => order.indexOf(i));
  return { order, rank, pos };
}

/** 直線で言う1行を作るのに見るもの（now はいま、then は前に言ったとき）。 */
interface Turn {
  now: Scene;
  past: Scene;
  me: number;
  /** 自分のカモを「前を追う」と言ってよいか（このあと下がらず、つらい行のすぐあとでもない）。 */
  hopeful: boolean;
  /** 自分のカモを「下がった」と言ってよいか（いま順位を上げている途中でなく、線の手前で後ろのほうにいるのでもない）。 */
  falling: boolean;
  /** ついさっき「先頭に立った」と言ったカモの名前。 */
  told: ReadonlySet<string>;
  name: (i: number) => string;
  /** 言いまわしを選ぶ（場面ごとに1つ）。 */
  pick: <T>(pool: readonly T[], key: string) => T;
}
/** 直線で言う1行（i は、だれの話か）。 */
interface Line {
  i: number;
  text: string;
  lead?: number;
}
/** そのカモが先頭だと言う行。 */
const leads = (i: number, text: string): Line => ({ i, text, lead: i });

/** 自分のカモの動き: まとめてかわした・先頭に立った・先頭からかわされた・下がった。動きがなければ null。 */
function mineMoved({ now, past, me, falling, told, name, pick }: Turn): Line | null {
  if (me === -1) return null;
  const place = now.rank[me]! + 1;
  const gain = past.rank[me]! - now.rank[me]!;
  if (gain >= MOVE.surge) return { i: me, text: pick(TALK_SURGE, 'surge')(name(me), gain, place), ...(place === 1 && { lead: me }) };
  if (gain > 0 && place === 1) return told.has(name(me)) ? null : leads(me, pick(TALK_LEAD, 'lead')(name(me)));
  if (gain < 0 && past.rank[me] === 0) return { i: me, text: pick(TALK_PASSED, 'passed')(name(me), name(now.order[0]!)), lead: now.order[0]! };
  if (gain > -MOVE.drop || !falling) return null;
  // かわしたカモのうち、いちばん前にいるもの
  const rival = now.order.find((i) => past.rank[i]! > past.rank[me]!)!;
  return { i: me, text: pick(TALK_DROP, 'drop')(name(me), name(rival)) };
}

/** 先頭の争い: うしろから一気に先頭・並んだ・先頭が替わった。なければ null。 */
function frontFight({ now, past, told, name, pick }: Turn): Line | null {
  const [lead, second] = now.order as [number, number];
  const gap = now.pos[lead]! - now.pos[second]!;
  const fresh = past.rank[lead]!;
  if (fresh >= MOVE.surge) return leads(lead, pick(TALK_LEAP, 'leap')(name(lead)));
  const before = past.pos[lead]! - past.pos[second]!;
  if (fresh === 0 && gap <= NEAR.duel) return { i: second, text: pick(gap < before ? TALK_DUEL : TALK_SIDE, 'duel')(name(lead), name(second)) };
  return fresh > 0 && !told.has(name(lead)) ? leads(lead, pick(TALK_LEAD, 'lead')(name(lead))) : null;
}

/** 先頭に迫るカモ: うしろから何羽も抜いて前の3羽に来たカモ、なければ、差をつめている2番手。 */
function closing({ now, past, name, pick }: Turn): Line | null {
  const riser = now.order.slice(1, FRONT_RANK + 1).find((i) => past.rank[i]! - now.rank[i]! >= MOVE.rise);
  if (riser !== undefined) return { i: riser, text: pick(TALK_RISE, 'rise')(name(riser)) };
  const [lead, second] = now.order as [number, number];
  const gap = now.pos[lead]! - now.pos[second]!;
  const near = gap <= NEAR.chase && gap < past.pos[lead]! - past.pos[second]!;
  return near ? { i: second, text: pick(TALK_CLOSE_IN, 'close')(name(second), name(lead)), lead } : null;
}

/** 大きな動きがないとき: 自分のカモが前にいれば自分の話、いなければ先頭の話。 */
function steady({ now, me, hopeful, name, pick }: Turn): Line {
  const lead = now.order[0]!;
  const place = me === -1 ? Infinity : now.rank[me]! + 1;
  if (place === 1) return leads(me, pick(TALK_HOLD, 'hold')(name(me)));
  if (place <= PUSH_PLACE && hopeful) return { i: me, text: pick(TALK_PUSH, 'push')(name(me)) };
  return leads(lead, pick(TALK_FRONT, 'front')(name(lead)));
}

/** その行の言いまわしが、言いまわしの束 pool のどれかか。 */
const says = (event: RaceEvent, pool: readonly ((name: string) => string)[]): boolean => pool.some((line) => event.text.endsWith(line('')));

/** 空の行（体が重い・軽い）が、そのカモの空の速さ（出走したカモの中での順）と食いちがうか。 */
function wrongInSky({ i, dir: heavy }: RaceEvent, { splits, table = [] }: SeenRace): boolean {
  // 細かいタイムの表があれば、それで（splits は粗く丸めてあり、9番目でも「速いほう」になることがあった）
  const times = table[i!]?.[FLY] ? table : splits;
  const mine = times[i!]?.[FLY];
  if (!mine) return false;
  const faster = times.filter((row) => row[FLY]! < mine).length;
  const quick = faster < times.length / 2;
  return heavy === 1 ? quick : !quick;
}

/** 絵と食いちがう行か。 */
function untrue(event: RaceEvent, race: SeenRace): boolean {
  const { i, tick } = event;
  if (i === undefined) return false;
  const rankAt = (at: number): number => sceneAt(race.track, at).rank[i]!;
  const rank = rankAt(tick);
  const rises = race.order.indexOf(i) < rank;
  if (event.trait === 'oikomi') return rank >= rankAt(tick - LOOK_BACK);
  if (event.trait === 'makezugirai') return rank === 0;
  // 「気合十分の飛び出し」「おっとりしたスタート」は、前の半分か、後ろの半分かと合うときだけ
  if (event.stat === 'temper' && tick <= START_TICKS) return event.dir === 1 ? rank >= race.order.length / 2 : rank < race.order.length / 2;
  if (event.stat === 'weight' && /[空飛]/.test(event.text)) return wrongInSky(event, race);
  if (says(event, TALK_BOXED)) return rank === 0 || rankAt(tick + LOOK_BACK) === 0;
  return (says(event, TALK_KOUI) || says(event, TALK_SPURT)) && !rises;
}

/** ハプニングの行に、だれのことか（i）がなければ、同じ時刻の絵から足す（水たまり・突風は、だれの話かが入っていない）。 */
function withOwner(event: RaceEvent, effects: SeenRace['effects']): CastEvent {
  if (event.i !== undefined || event.hap === undefined) return event;
  const owner = effects.find((effect) => effect.kind === event.hap && effect.from === event.tick)?.i;
  return owner === undefined ? event : { ...event, i: owner };
}

/** 選び直しに使うもの: レースと、自分のカモの添字（いなければ -1）・1着のゴールの時刻・先頭の進みから時刻を出す関数・名前。 */
interface Cast {
  race: SeenRace;
  me: number;
  goal: number;
  tickAt: (share: number) => number;
  name: (i: number) => string;
  pick: (key: string) => <T>(pool: readonly T[]) => T;
}

/** 同じ文ばかりにしない: 自分のカモの様子は、はじめとまんなかで1つずつ。ほかのカモの性格の行は、同じ性格を1回まで。 */
function thin(events: readonly CastEvent[], { me, tickAt }: Cast): CastEvent[] {
  const split = tickAt(MOOD_SPLIT);
  const seen = new Set<string>();
  return events.filter((event) => {
    const mine = event.i === me;
    // 「いつもどおりの、安定した走り」は、何も起きていないと言うだけなので、ほかのカモでは言わない
    if (!mine && event.trait === 'majime') return false;
    const mood = event.hap === undefined && (event.stat !== undefined || event.trait !== undefined);
    const key = mine ? `mine:${String(event.tick > split)}` : event.trait;
    if (key === undefined || (mine && !mood)) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** レースの計算が出した行から、画面に出す行を選ぶ。 */
function keep(all: readonly CastEvent[], cast: Cast): CastEvent[] {
  const { race, me, goal, tickAt } = cast;
  const finalFrom = tickAt(FINAL_AT);
  const lineFrom = tickAt(TURN_AT.late);
  /** 直線で残す行か: 自分のカモの行と、前のほうのカモのハプニング（線の手前では、自分のカモの行だけ）。 */
  const inFinal = (event: CastEvent): boolean => {
    if (event.i === undefined) return false;
    return event.i === me || (event.tick < lineFrom && event.hap !== undefined && sceneAt(race.track, event.tick).rank[event.i]! <= FRONT_RANK);
  };
  const shown = all.filter((event) => {
    // スタートとゴールの行（だれの話でもない行）は、いつも残す
    if (event.i === undefined && (event.tick === 0 || event.tick === goal)) return true;
    return event.tick <= goal && !untrue(event, race) && (event.tick < finalFrom || inFinal(event));
  });
  return thin(shown, cast);
}

/** そのカモに、レースの途中でおきたハプニング（ゴールの一言に入れるもの）。 */
const mishapOf = (race: SeenRace, i: number) =>
  race.effects
    .filter((effect) => effect.i === i)
    .map((effect) => effect.kind)
    .find((kind) => isMishap(kind));

/** 作戦の呼び名（差し・自在など）から、走るところの言葉（作戦を選ぶ画面と同じ）へ。 */
const SIDE_OF_LABEL = new Map((Object.keys(TACTIC_LABEL) as Tactic[]).map((tactic) => [TACTIC_LABEL[tactic], sideOf(tactic)]));
/** 走るところの言葉: 選んだもの・走ったもの。 */
const SIDE_TALK: Record<Side, { plan: string; ran: string }> = {
  front: { plan: '前へ行く作戦', ran: '前へ行っている' },
  middle: { plan: 'まんなかの作戦', ran: 'まんなかを走っている' },
  back: { plan: '後ろからの作戦', ran: '後ろを走っている' },
};
/** 作戦を忘れた行（「差し」「自在」は、作戦を選ぶ画面に出てこない言葉なので、走るところで言う）。 */
function plainSides(text: string): string {
  return text.replace(/作戦（([^）]+)）を忘れて、(.+)で走っている$/, (whole, plan: string, ran: string) => {
    const [from, to] = [SIDE_OF_LABEL.get(plan), SIDE_OF_LABEL.get(ran)];
    return from && to ? `${SIDE_TALK[from].plan}を忘れて、${SIDE_TALK[to].ran}` : whole;
  });
}

/** スタート・ペース・1着のゴール・作戦を忘れた行を、そのレースの話に言いかえる。 */
function retell(event: CastEvent, { race, me, goal, name, pick }: Cast, story: RunStory | undefined): CastEvent {
  const ahead = race.order.find((i) => TALK_LEAD.some((say) => say(name(i)) === event.text));
  if (ahead !== undefined) return { ...event, lead: ahead };
  if (event.i !== undefined) return { ...event, text: plainSides(event.text) };
  const pace = (Object.keys(PACE_TALK) as Pace[]).find((key) => PACE_TALK[key] === event.text);
  if (pace) {
    const lead = sceneAt(race.track, event.tick).order[0]!;
    return { ...event, text: pick('flow')(TALK_FLOW[pace])(name(lead)), lead };
  }
  if (event.tick === 0) {
    const opening = me !== -1 && story && event === race.events[0] ? openingLine(name(me), story) : null;
    return opening === null ? event : { ...event, text: opening };
  }
  if (event.tick !== goal) return event;
  const winner = race.order[0]!;
  const hap = mishapOf(race, winner);
  const text = hap === undefined ? event.text : winAfter(name(winner), hap, race.finish[race.order[1]!]! - race.finish[winner]! < PHOTO_FINISH_TICKS);
  return { ...event, text: winner === me ? TALK_MY_WIN(text) : text };
}

/** 先頭の自分のカモが、from から to までのあいだに先頭を明けわたした時刻と、その並び（明けわたさなければ null）。 */
function lostLead(race: SeenRace, me: number, from: number, to: number): { tick: number; scene: Scene } | null {
  for (let tick = from; tick < to; tick++) {
    const scene = sceneAt(race.track, tick);
    if (scene.rank[me] !== 0) return { tick, scene };
  }
  return null;
}

/** 直線で、そのときの順位を見て足す行（決めたところで1つずつと、線の手前で自分のカモが先頭に立ったとき）。 */
function turns({ race, me, goal, tickAt, name, pick }: Cast, kept: readonly CastEvent[]): CastEvent[] {
  const added: CastEvent[] = [];
  let past = sceneAt(race.track, tickAt(COMPARE_FROM));
  // 線の手前で「先頭へ！」を探しはじめる時刻
  let from = tickAt(TURN_AT.late);
  for (const [nth, share] of Object.values(TURN_AT).entries()) {
    const tick = tickAt(share);
    const now = sceneAt(race.track, tick);
    const recent = kept.filter((event) => event.tick <= tick && event.tick > tick - RECENT);
    const weary = recent.some((event) => event.i === me && event.who === 'kitsune');
    const told = new Set(race.order.map((i) => name(i)).filter((who) => recent.some((event) => TALK_LEAD.some((say) => say(who) === event.text))));
    const hopeful = me !== -1 && !weary && race.order.indexOf(me) <= now.rank[me]!;
    const rising = me !== -1 && sceneAt(race.track, tick - LOOK_BACK).rank[me]! > now.rank[me]!;
    const falling = !rising && (share !== TURN_AT.late || now.rank[me]! < PUSH_PLACE);
    // 言いまわしは、回ごとに1つずらす（同じ場面が2回つづいても、同じ文にならない）
    const turn: Turn = { now, past, me, hopeful, falling, told, name, pick: (pool, key) => pick(key)([...pool.slice(nth), ...pool.slice(0, nth)]) };
    added.push({ tick, who: 'kuma', cue: 'turn', ...(mineMoved(turn) ?? frontFight(turn) ?? closing(turn) ?? steady(turn)) });
    past = now;
    // 次に順位を見るまでに先頭を明けわたしたら、その場で言う（「まだ先頭！」が残らないように）
    const until = share === TURN_AT.late ? goal - LEAD_ROOM : tickAt(TURN_AT.late);
    const lost = now.rank[me] === 0 ? lostLead(race, me, tick, until) : null;
    if (!lost) continue;
    past = lost.scene;
    from = Math.max(from, lost.tick);
    const taker = lost.scene.order[0]!;
    added.push({ tick: lost.tick, who: 'kuma', cue: 'turn', i: me, text: pick('lost')(TALK_PASSED)(name(me), name(taker)), lead: taker });
  }
  if (me === -1 || past.rank[me] === 0) return added;
  const led = race.track.slice(from, goal - LEAD_ROOM).findIndex((_, k) => sceneAt(race.track, from + k).rank[me] === 0);
  return led === -1 ? added : [...added, { tick: from + led, who: 'kuma', cue: 'turn', ...leads(me, pick('last')(TALK_LEAD)(name(me))) }];
}

/** 1着と同じタイムか（結果の画面の、レースの時計で）。 */
function tied(race: SeenRace, i: number): boolean {
  const shown = (at: number): number => clockSec(race.finish[at]! / TICKS_PER_SEC);
  return shown(i) === shown(race.order[0]!);
}

/** 画面に出す実況を選び直す。metres はコースの全長（m）、story は自分のカモの事情（自分のレースのときだけ）。 */
export function castEvents(race: SeenRace, field: readonly Runner[], metres: number, seed: number, story?: RunStory): CastEvent[] {
  const all = race.events.map((event) => withOwner(event, race.effects));
  if (race.track.length === 0 || field.length <= 1) return all;
  const fronts = race.track.map((row) => Math.max(...row) / metres);
  const cast: Cast = {
    race: { ...race, events: all },
    me: field.findIndex((duck) => duck.isPlayer === true),
    goal: Math.ceil(Math.min(...race.finish)),
    tickAt: (share) => fronts.findIndex((front) => front >= share),
    name: (i) => `${String(field[i]!.lane)}番 ${field[i]!.name}`,
    pick: (key) => (pool) => pickTalk(pool, seed, key),
  };
  const { me } = cast;
  const kept = keep(all, cast);
  const lines = [...kept.map((event) => retell(event, cast, story)), ...turns(cast, kept)];
  const place = me === -1 ? 1 : race.order.indexOf(me) + 1;
  if (place > 1) {
    const hap = mishapOf(race, me);
    const text = ownGoal({ name: cast.name(me), place, tie: tied(race, me), ...(story && { story }), ...(hap && { hap }) });
    lines.push({ tick: Math.ceil(race.finish[me]!), who: 'kuma', cue: 'own', i: me, text });
  }
  return lines.toSorted((a, b) => a.tick - b.tick);
}
