/**
 * 実況の選び直し（D459。辛口レビューの「山場の3秒で、実況が別のレースをしゃべっている」）。画面に出すときだけ使う。
 * レースの計算が出す実況（duckrace.ts）は、性格や気質の手がかりが中心で、直線でも、争いと関係のないカモのひとことが残っていた。そこで、
 * - 直線に入ったら、ほかのカモのひとことをやめ、そのときの順位から「だれが抜いた・だれが並んだ」を言う（自分のカモの話を先に）
 * - 絵と食いちがう行（先頭なのに「前が詰まった」、下がっているのに「追いこんでくる」など）は出さない
 * - 自分のカモが1着でなければ、線を越えたときに着順を言う。1着なら、ゴールの行で喜ぶ
 * - そのカモの事情（最後の大舞台・はじめての1勝）と、レースで起きたことを、スタートとゴールの行に入れる（duckstory.ts）
 * - 自分のカモの様子の行は、はじめに1つ、まんなかで1つまで。ほかのカモの「何も起きていない」行は言わない
 * - 先頭が替わったら、だれのことでも、その時に言う。近い行どうしは大事なほうだけを残し、遅らせて出さない（duckslots.ts。D460）
 * 結果の events は変えない（読みメモの手がかりは、前のまま）。
 */
import { clockSec, PHOTO_FINISH_TICKS, TICKS_PER_SEC } from './duckclock.ts';
import { leadChanges, MOVE_BACK, ownMoves, sceneAt, type Scene } from './duckmoves.ts';
import type { Pace } from './duckpace.ts';
import { hasTrait, SECTIONS, type Ability, type RaceEvent, type RaceResult } from './duckrace.ts';
import { sideOf, type Side } from './duckside.ts';
import { SLOT, spread } from './duckslots.ts';
import { isMishap, openingLine, ownGoal, winAfter, type RunStory } from './duckstory.ts';
import {
  PACE_TALK,
  TALK_BOXED,
  TALK_CLIMB,
  TALK_CLOSE_IN,
  TALK_DROP,
  TALK_DUEL,
  TALK_FLOW,
  TALK_FRONT,
  TALK_GOAL,
  TALK_GOOD_SPOT,
  TALK_HEAVY,
  TALK_HOLD,
  TALK_KOUI,
  TALK_LEAD,
  TALK_LEADING,
  TALK_LEAP,
  TALK_MY_WIN,
  TALK_NARROW,
  TALK_PASSED,
  TALK_PUSH,
  TALK_RISE,
  TALK_SIDE,
  TALK_SPOT,
  TALK_SPURT,
  TALK_STUCK,
  TALK_SURGE,
  TALK_TAIL,
  TALK_UP,
  isHappyLine,
  pickTalk,
} from './ducktalk.ts';
import { TACTIC_LABEL, type Tactic } from './ducktactic.ts';

/** 画面に出す実況の1行。cue は、直線で順位を見て足した行（turn）と、自分のカモのゴールの行（own）。lead は、その行が先頭だと言っているカモ（出すときに先頭が替わっていたら、出さない）。 */
export interface CastEvent extends RaceEvent {
  cue?: 'turn' | 'own';
  /** 順位が動いた、その時の行（上がった・先頭が替わった・先頭から下ろされた は rise、ほかの下がったは fall）。 */
  beat?: 'rise' | 'fall';
  /** 動きのないあいだに、いまの順位だけを言う行。 */
  spot?: true;
  lead?: number;
}
/** 実況を選ぶのに見るもの。 */
type SeenRace = Pick<RaceResult, 'track' | 'finish' | 'order' | 'effects' | 'events' | 'splits'> & Partial<Pick<RaceResult, 'table'>>;
/** 名前を言うのに使う、出走表の1行。 */
interface Runner {
  lane: number;
  name: string;
  isPlayer?: boolean;
  ability?: Pick<Ability, 'quirk' | 'quirk2'>;
}

/** 先頭がここまで来たら、ほかのカモのひとことをやめる（全長に対する割合）。 */
const FINAL_AT = 0.72;
/** 順位を見て実況を足すところ（先頭の進み）。 */
const TURN_AT = { enter: 0.76, late: 0.9 } as const;
/** 何番手に上がったかを言う、いちばん下の順位と、2番手。 */
const CLIMB_PLACE = 3;
const SECOND = 2;
/** 「ぐんと伸びる」と言うのに要る、つまった先頭との差（m）と、見る時間（tick。画面でおよそ2秒）。 */
const GROW = { metres: 1.5, ticks: 14 } as const;
/** ゴールの一言に「ゴール前でかわして」を入れる、線の手前の時間（tick）。 */
const LATE_PASS = 8;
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
/** 自分のカモの行が続けて出ないようにあける時間（tick）。 */
const ROOM = 6;
/** 動きのないときに、自分のカモの順位を言うところ（先頭の進み）と、近くに自分のカモの行があれば言わない時間（tick。画面でおよそ1.5秒）。 */
const SPOT_AT = { first: 0.24, early: 0.38, middle: 0.52, late: 0.66 } as const;
const SPOT_ROOM = 12;
/** 「先頭を守りきれず」と言うのに見る、自分のカモのゴールの前の時間（tick。画面でおよそ1.5秒）。 */
const LED_BACK = 11;
/** 「先頭を守りきれず」と言うのに要る、先頭でいた時間（tick）。 */
const LED_TICKS = 3;
/** 区間タイムの並びの、空の番号。 */
const FLY = SECTIONS.indexOf('fly');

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

/** 自分のカモが下がった行（後ろのほうで1つ下がっただけなら null）。 */
function fallen({ now, past, me, name, pick }: Pick<Turn, 'now' | 'past' | 'me' | 'name' | 'pick'>): Line | null {
  const isSmall = past.rank[me]! - now.rank[me]! > -MOVE.drop && past.rank[me]! > FRONT_RANK;
  // かわしたカモのうち、いちばん前にいるもの
  const rival = now.order.find((i) => past.rank[i]! > past.rank[me]!)!;
  return isSmall ? null : { i: me, text: pick(TALK_DROP, 'drop')(name(me), name(rival)) };
}

/** 自分のカモの動き: まとめてかわした・先頭に立った・先頭からかわされた・下がった。動きがなければ null。 */
function mineMoved({ now, past, me, falling, told, name, pick }: Turn): Line | null {
  if (me === -1) return null;
  const place = now.rank[me]! + 1;
  const gain = past.rank[me]! - now.rank[me]!;
  if (gain === 0) return null;
  if (gain < 0 && past.rank[me] === 0) return { i: me, text: pick(TALK_PASSED, 'passed')(name(me), name(now.order[0]!)), lead: now.order[0]! };
  if (gain < 0) return falling ? fallen({ now, past, me, name, pick }) : null;
  if (gain >= MOVE.surge) return { i: me, text: pick(TALK_SURGE, 'surge')(name(me), gain, place), ...(place === 1 && { lead: me }) };
  if (place === 1) return told.has(name(me)) ? null : leads(me, pick(TALK_LEAD, 'lead')(name(me)));
  if (place <= CLIMB_PLACE) return { i: me, text: pick(TALK_CLIMB[place === SECOND ? 'second' : 'third'], 'climb')(name(me)) };
  // かわされたカモのうち、いちばん前にいるもの
  const rival = now.order.find((i) => i !== me && past.rank[i]! < past.rank[me]! && now.rank[i]! > now.rank[me]!)!;
  return { i: me, text: pick(TALK_UP, 'up')(name(me), name(rival)) };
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

/** その時から、読んでいるあいだも先頭か。 */
const staysAhead = ({ i = -1, tick }: RaceEvent, race: SeenRace): boolean => [tick, tick + ROOM].every((at) => sceneAt(race.track, at).rank[i] === 0);

/** 「気合十分の飛び出し」「おっとりしたスタート」は、前の半分か、後ろの半分かと合うときだけ。 */
const wrongStart = ({ dir: toward }: RaceEvent, isAhead: boolean): boolean => (toward === 1) !== isAhead;

/** そのカモが、このあと伸びるか: 下がらずに、順位が上がるか、先頭との差がつまる（D460 の5周目。「『ぐんと伸びる』の字が出たまま、下がっている」）。 */
function grows({ track, finish }: SeenRace, i: number, tick: number): boolean {
  const end = Math.min(tick + GROW.ticks, Math.floor(Math.min(...finish)) - 1);
  const [now, later] = [sceneAt(track, tick), sceneAt(track, end)];
  const isKept = Array.from({ length: Math.max(0, end - tick) }, (_, k) => sceneAt(track, tick + k).rank[i]!).every((rank) => rank <= now.rank[i]!);
  const gap = ({ pos }: Scene): number => Math.max(...pos) - pos[i]!;
  return isKept && (later.rank[i]! < now.rank[i]! || gap(now) - gap(later) >= GROW.metres);
}

/** 絵と食いちがう行か。 */
function untrue(event: RaceEvent, race: SeenRace): boolean {
  const { i, tick } = event;
  if (i === undefined) return false;
  const rankAt = (at: number): number => sceneAt(race.track, at).rank[i]!;
  const rank = rankAt(tick);
  const rises = race.order.indexOf(i) < rank;
  if (event.trait === 'ochoshi') return !staysAhead(event, race);
  if (event.trait === 'oikomi') return rank >= rankAt(tick - LOOK_BACK);
  // 「抜かれて火がついた」は、ほんとうに抜かれたあとだけ（順位を上げている最中にも言っていた。D460）
  if (event.trait === 'makezugirai') return rank <= rankAt(tick - LOOK_BACK);
  // 「ひるんだ」「体が重い」のすぐあとに順位を上げるなら、言わない
  if (event.who === 'kitsune' && event.stat === 'grit') return rankAt(tick + LOOK_BACK) < rank;
  if (event.stat === 'temper' && tick <= START_TICKS) return wrongStart(event, rank < race.order.length / 2);
  if (event.stat === 'weight' && /[空飛]/.test(event.text)) return wrongInSky(event, race);
  if (says(event, TALK_BOXED)) return rank === 0 || rankAt(tick + LOOK_BACK) === 0;
  return (says(event, TALK_KOUI) && !rises) || (says(event, TALK_SPURT) && !grows(race, i, tick));
}

/** ハプニングの行と、天気を楽しんでいる行に、だれのことか（i）がなければ、同じ時刻の絵と、行のはじめの名前から足す（水たまり・突風は、だれの話かが入っていない）。 */
function withOwner(event: RaceEvent, effects: SeenRace['effects'], names: readonly string[]): CastEvent {
  const happy = event.i === undefined ? names.findIndex((name) => isHappyLine(event.text, name)) : -1;
  if (happy !== -1) return { ...event, i: happy };
  if (event.i !== undefined || event.hap === undefined) return event;
  const owner = effects.find((effect) => effect.kind === event.hap && effect.from === event.tick)?.i;
  return owner === undefined ? event : { ...event, i: owner };
}

/** 選び直しに使うもの: レースと、自分のカモの添字（いなければ -1）・1着のゴールの時刻・先頭の進みから時刻を出す関数・名前。 */
interface Cast {
  race: SeenRace;
  field: readonly Runner[];
  me: number;
  goal: number;
  tickAt: (share: number) => number;
  name: (i: number) => string;
  pick: (key: string) => <T>(pool: readonly T[]) => T;
}

/** 作戦を忘れた行にある言葉。 */
const FORGOT = 'を忘れて、';
/** 同じ文ばかりにしない: 自分のカモの様子は、はじめとまんなかで1つずつ。ほかのカモの性格の行は、同じ性格を1回まで。 */
function thin(events: readonly CastEvent[], { me, tickAt }: Cast): CastEvent[] {
  const split = tickAt(MOOD_SPLIT);
  const seen = new Set<string>();
  return events.filter((event) => {
    const mine = event.i === me;
    // 「いつもどおりの、安定した走り」は、何も起きていないと言うだけなので、ほかのカモでは言わない
    if (!mine && event.trait === 'majime') return false;
    // 作戦を忘れたのは、着順のわけになるので、いつも言う（D460）
    if (mine && event.text.includes(FORGOT)) return true;
    const mood = event.hap === undefined && (event.stat !== undefined || event.trait !== undefined);
    const key = mine ? `mine:${String(event.tick > split)}` : event.trait;
    if (key === undefined || (mine && !mood)) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 「先頭に立った」の行か。 */
const isLeadLine = ({ text }: RaceEvent, { race, name }: Cast): boolean => race.order.some((i) => TALK_LEAD.some((say) => say(name(i)) === text));
/** そのカモの性格と、逆に読める行か（負けずぎらいなのに「ひるんでしまった」）。 */
function outOfCharacter({ i, stat, dir: toward }: RaceEvent, { field }: Cast): boolean {
  const ability = i === undefined ? undefined : field[i]?.ability;
  return stat === 'grit' && toward === -1 && ability !== undefined && hasTrait(ability as Ability, 'makezugirai');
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
    // 先頭が替わった行は、絵の順位から作りなおす（leadLines）
    if (isLeadLine(event, cast)) return false;
    return event.tick <= goal && !untrue(event, race) && !outOfCharacter(event, cast) && (event.tick < finalFrom || inFinal(event));
  });
  // 作戦を忘れた行は、スタートの行のすぐあとで言う（計算は4tick目に出すので、近すぎて、一度も画面に出ていなかった）
  const lines = thin(shown, cast).map((event) => (event.i === me && event.text.includes(FORGOT) ? { ...event, tick: Math.max(event.tick, SLOT) } : event));
  // 天気を楽しんでいる行は、いつ言ってもよい話なので、自分のカモの大事な行から離して置く（読みの手がかりを、画面から落とさない）
  const urgent = lines.filter((event) => event.i === me && (event.hap !== undefined || event.text.includes(FORGOT))).map((event) => event.tick);
  const clear = (from: number): number => {
    const near = urgent.find((tick) => Math.abs(tick - from) < SLOT);
    return near === undefined ? from : clear(near + SLOT);
  };
  return lines.map((event) => (event.i === me && isHappyLine(event.text, cast.name(me)) ? { ...event, tick: clear(event.tick) } : event));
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

/** 素直なカモの様子の行は、走るところを忘れた話ではないので、そう言わない（「作戦を忘れて、まっすぐ走っている」のあと、結果はその話をせず、すぐ「まっすぐ走れず、ふらふら」とも出た。D460 の5周目）。 */
const plainMood = <T extends RaceEvent>(event: T): T => ({
  ...event,
  text: event.text.replace('作戦を忘れて、まっすぐ走っている', 'わき目もふらず、まっしぐら'),
});

/** 内を通る行は、柵のない空や水の区間でも出るので、「ラチ」と言わない（D460）。 */
const plainInside = (text: string): string => text.replace('ラチ沿いの内につけた', '内につけた').replace('内のラチぎわをするする進む', '内をするする進む');

/** わずかな差の1着の行: 先頭を守ったか、線の手前でかわしたか（「くちばしの差」は、写真判定になる差だけ。計算のほうは、もう少し広い差でも言う。D460）。 */
function narrowWin({ race, goal, name, pick }: Cast): string {
  const [winner, second] = race.order as [number, number];
  const before = sceneAt(race.track, goal - LATE_PASS).order[0]!;
  return before === winner ? pick('narrow')(TALK_NARROW.kept)(name(winner), name(second)) : pick('narrow')(TALK_NARROW.passed)(name(winner), name(before));
}

/** スタート・ペース・1着のゴール・作戦を忘れた行を、そのレースの話に言いかえる。 */
function retell(event: CastEvent, cast: Cast, story: RunStory | undefined): CastEvent {
  const { race, me, goal, name, pick } = cast;
  // 「空では体が重い」は、走るたびに言いかえる
  if (event.i !== undefined && event.text === TALK_HEAVY[0]!(name(event.i))) return { ...event, text: pick('heavy')(TALK_HEAVY)(name(event.i)) };
  if (event.i !== undefined) return { ...event, text: plainInside(plainSides(event.text)) };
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
  const close = race.finish[race.order[1]!]! - race.finish[winner]! < PHOTO_FINISH_TICKS;
  const isNarrow = !close && TALK_GOAL.close.some((say) => say(name(winner)) === event.text);
  const plain = isNarrow ? narrowWin(cast) : event.text;
  const text = hap === undefined ? plain : winAfter(name(winner), hap, close);
  return { ...event, text: winner === me ? TALK_MY_WIN(text) : text };
}

/** 直線で言う1行の、自分のカモの見方: 前を追うと言ってよいか・下がったと言ってよいか。 */
function moodAt(
  { race, me, tickAt }: Cast,
  { tick, now, isMove }: { tick: number; now: Scene; isMove: boolean },
  weary: boolean,
): Pick<Turn, 'hopeful' | 'falling'> {
  if (me === -1) return { hopeful: false, falling: false };
  const rank = now.rank[me]!;
  const rising = sceneAt(race.track, tick - LOOK_BACK).rank[me]! > rank;
  const inSight = tick < tickAt(TURN_AT.late) || rank < PUSH_PLACE;
  return { hopeful: !weary && race.order.indexOf(me) <= rank, falling: (isMove || !rising) && inSight };
}

/** 順位を見て足す行（自分のカモの順位が動いたところと、直線の決めたところ。D460）。 */
function turns(cast: Cast, kept: readonly CastEvent[]): CastEvent[] {
  const { race, me, goal, tickAt, name, pick } = cast;
  const worth = (event: CastEvent): number => WORTH.indexOf(kindOf(event, cast));
  /** その時の近くに、自分のカモの動きより大事な行があるか。 */
  const busy = (tick: number, isFall: boolean): boolean =>
    kept.some((event) => Math.abs(event.tick - tick) < SLOT && worth(event) > WORTH.indexOf(isFall ? 'fall' : 'rise'));
  const moves = me === -1 ? [] : ownMoves({ track: race.track, me, from: START_TICKS, to: goal - LEAD_ROOM, busy });
  const checks = Object.values(TURN_AT).map((share) => ({ was: null, tick: tickAt(share), now: sceneAt(race.track, tickAt(share)) }));
  const added: CastEvent[] = [];
  // くらべるもと: 前に言った時か、およそ2秒前か、新しいほう（ずっと前に上がったカモを「うしろから来た」と言わない）
  let before = 0;
  for (const [nth, { tick, now, was }] of [...moves, ...checks].toSorted((a, b) => a.tick - b.tick).entries()) {
    const isMove = was !== null;
    // 自分のカモの動きを言ったばかりなら、決めたところの行は足さない
    if (!isMove && now.rank[me]! < PUSH_PLACE && added.some((event) => event.i === me && tick - event.tick < ROOM)) continue;
    const recent = kept.filter((event) => event.tick <= tick + ROOM && event.tick > tick - RECENT);
    // つらい行のすぐあとと、「ぐんと伸びる」と言ったあとに、「ここから伸びるか」と言わない
    const weary = recent.some((event) => event.i === me && (event.who === 'kitsune' || says(event, TALK_SPURT)));
    const told = new Set(race.order.map((i) => name(i)).filter((who) => recent.some((event) => TALK_LEAD.some((say) => say(who) === event.text))));
    // 言いまわしは、回ごとに1つずらす（同じ場面が2回つづいても、同じ文にならない）
    const turn: Turn = {
      now,
      past: was ?? sceneAt(race.track, Math.max(before, tick - MOVE_BACK)),
      me,
      ...moodAt(cast, { tick, now, isMove }, weary),
      told,
      name,
      pick: (pool, key) => pick(key)([...pool.slice(nth % pool.length), ...pool.slice(0, nth % pool.length)]),
    };
    const mine = mineMoved(turn);
    before = tick;
    if (isMove && !mine) continue;
    added.push({
      tick,
      who: 'kuma',
      cue: 'turn',
      ...(was && { beat: now.rank[me]! < was.rank[me]! || was.rank[me] === 0 ? 'rise' : 'fall' }),
      ...(mine ?? frontFight(turn) ?? closing(turn) ?? steady(turn)),
    });
  }
  return added;
}

/** 先頭が替わったところ（自分のカモが立った・かわされたところは、turns が言う）。 */
function leadLines({ race, me, goal, name, pick }: Cast): CastEvent[] {
  const found = leadChanges(race.track, START_TICKS, goal - LEAD_ROOM).filter(({ lead, before }) => lead !== me && before !== me);
  return found.map(({ tick, lead }, k) => {
    const isLeap = sceneAt(race.track, tick - MOVE_BACK).rank[lead]! >= MOVE.surge;
    const say = pick(`lead${String(k)}`)(isLeap ? TALK_LEAP : TALK_LEAD);
    return { tick, who: 'kuma', cue: 'turn', beat: 'rise', i: lead, lead, text: say(name(lead)) };
  });
}

/** 飛び立つのをためらって自分のカモの足が止まったのに、行がないとき（こわがりの行は、1レースに1回しか出ない）に足す。着順のわけになる。 */
function hesitations({ race, me, name }: Cast): CastEvent[] {
  return race.effects
    .filter(({ i, slowed }) => i === me && slowed)
    .filter(({ from }) => !race.events.some(({ i, hap, tick }) => i === me && hap === 'sweat' && Math.abs(tick - from) <= ROOM))
    .map(({ from }) => ({ tick: from, who: 'kitsune', i: me, hap: 'sweat', text: `${name(me)}、飛び立つのをためらった……` }));
}

/**
 * 行の種類を、大事でないほうから順に（近い行どうしは、大事なほうを残す）: ほかのカモのひとこと・自分の気分・前のほうのカモの出来事とペース・決めたところの争い・いまの自分の順位・
 * 自分の様子・自分が下がった・線の手前の争いと先頭が替わった・前のほうのカモのハプニング・自分が上がった・先頭のカモのハプニング・着順のわけになること・自分のハプニング・覚醒・スタートとゴール。
 */
const WORTH = ['rest', 'mood', 'front', 'check', 'spot', 'mine', 'fall', 'lead', 'rise', 'crash', 'cause', 'mishap', 'awake', 'frame'] as const;
type Kind = (typeof WORTH)[number];
/** 自分のカモの行（順位の動きのほか）の種類。 */
function ownKind(event: CastEvent, who: string): Kind {
  if (event.hap) return 'mishap';
  // 天気の読みの手がかりになるので、画面から落とさない（読みメモの「楽しそうだった日」に入る）
  if (isHappyLine(event.text, who)) return 'cause';
  if (event.text.includes(FORGOT)) return 'frame';
  if (says(event, TALK_BOXED)) return 'cause';
  if (event.spot) return 'spot';
  return (event.stat ?? event.trait) ? 'mood' : 'mine';
}
/** 順位を見て足した行の種類。 */
function turnKind(event: CastEvent, { me, tickAt }: Cast): Kind {
  if (event.beat === 'fall') return 'fall';
  if (event.beat) return event.i === me ? 'rise' : 'lead';
  return event.tick >= tickAt(TURN_AT.late) ? 'lead' : 'check';
}
/** その行の種類。 */
function kindOf(event: CastEvent, cast: Cast): Kind {
  if (event.tick === 0) return 'frame';
  if (event.hap === 'awake') return 'awake';
  if (event.cue === 'turn') return turnKind(event, cast);
  if (event.i === undefined) return 'front';
  if (event.i === cast.me) return ownKind(event, cast.name(cast.me));
  const rank = sceneAt(cast.race.track, event.tick).rank[event.i]!;
  const isFront = rank <= FRONT_RANK;
  // 前のほうのカモのハプニングは、レースの流れを変える。先頭のカモなら、なおさら（「先頭争いのカモがひっくり返ったのに、ふれない」）
  if (event.hap && rank === 0) return 'crash';
  if (event.hap) return isFront ? 'lead' : 'front';
  return isFront ? 'front' : 'rest';
}

/** いまの順位の言い方: いい位置・いちばん後ろ・このあと上がる・上がらないまま。 */
function spotPool({ race, me }: Cast, rank: number): typeof TALK_SPOT {
  if (rank <= FRONT_RANK) return TALK_GOOD_SPOT;
  const isLast = rank === race.order.length - 1;
  if (race.order.indexOf(me) < rank - 1) return isLast ? TALK_TAIL : TALK_SPOT;
  return isLast ? TALK_TAIL.slice(0, 1) : TALK_STUCK;
}

/** tick から少しうしろまでで、大事な行（前のほうのカモの話から上）と近くないところ。なければ、tick のまま。 */
function freeTick(cast: Cast, told: readonly CastEvent[], tick: number): number {
  const front = WORTH.indexOf('front');
  const busy = told.filter((event) => WORTH.indexOf(kindOf(event, cast)) >= front).map((event) => event.tick);
  return Array.from({ length: SPOT_ROOM }, (_, late) => tick + late).find((at) => busy.every((other) => Math.abs(other - at) >= SLOT)) ?? tick;
}

/** 動きのないあいだに言う、自分のカモのいまの順位（まんなかの決めたところで、近くに自分のカモの行がなく、しばらく順位が変わらないとき。D460）。 */
function spots(cast: Cast, told: readonly CastEvent[]): CastEvent[] {
  const { race, me, tickAt, name, pick } = cast;
  if (me === -1) return [];
  return Object.values(SPOT_AT).flatMap((share, k): CastEvent[] => {
    const tick = freeTick(cast, told, tickAt(share));
    const { rank: ranks, order } = sceneAt(race.track, tick);
    const rank = ranks[me]!;
    const isNear = told.some((event) => event.i === me && Math.abs(event.tick - tick) < SPOT_ROOM);
    // 読んでいるあいだに変わる順位は、言わない
    const isHeld = Array.from({ length: SLOT }, (_, late) => sceneAt(race.track, tick + late + 1).rank[me]).every((later) => later === rank);
    if (isNear || !isHeld) return [];
    const say = <T>(pool: readonly T[]): T => pick('spot')([...pool.slice(k), ...pool.slice(0, k)]);
    const base = { tick, who: 'kuma', i: me, spot: true } as const;
    if (rank === 0) return [{ ...base, text: say(TALK_LEADING)(name(me)), lead: me }];
    return [{ ...base, text: say(spotPool(cast, rank))(name(me), rank + 1, name(order[rank - 1]!)) }];
  });
}

/** 線の手前で、ほかのカモをかわして順位を上げたか。 */
const passedLate = (race: SeenRace, i: number): boolean => race.order.indexOf(i) < sceneAt(race.track, race.finish[i]! - LATE_PASS).rank[i]!;

/** 自分のカモが、線の手前（1着のゴールの、画面でおよそ1.5秒前から）で、少しのあいだ先頭だったか（1着がゴールしたあとは、線の上で止まった並びになるので、見ない）。 */
const ledLate = (race: SeenRace, i: number): boolean => {
  const goal = Math.floor(Math.min(...race.finish));
  const ranks = Array.from({ length: LED_BACK }, (_, back) => sceneAt(race.track, goal - 1 - back).rank[i]);
  return ranks.filter((rank) => rank === 0).length >= LED_TICKS;
};

/** 1着と同じタイムか（結果の画面の、レースの時計で）。 */
function tied(race: SeenRace, i: number): boolean {
  const shown = (at: number): number => clockSec(race.finish[at]! / TICKS_PER_SEC);
  return shown(i) === shown(race.order[0]!);
}

/** 読める間をあけて並べる。ゴールの行は、近くても、どちらも残す。 */
function spaced(lines: readonly CastEvent[], cast: Cast): CastEvent[] {
  const isGoal = (event: CastEvent): boolean => event.cue === 'own' || event.tick >= cast.goal;
  const running = spread(
    lines.filter((event) => !isGoal(event)),
    (event) => WORTH.indexOf(kindOf(event, cast)),
  );
  return [...running, ...lines.filter((event) => isGoal(event))].toSorted((a, b) => a.tick - b.tick);
}

/** 画面に出す実況を選び直す。metres はコースの全長（m）、story は自分のカモの事情（自分のレースのときだけ）。 */
export function castEvents(race: SeenRace, field: readonly Runner[], metres: number, seed: number, story?: RunStory): CastEvent[] {
  const names = field.map(({ lane, name }) => `${String(lane)}番 ${name}`);
  const all = race.events.map((event) => plainMood(withOwner(event, race.effects, names)));
  if (race.track.length === 0 || field.length <= 1) return all;
  const fronts = race.track.map((row) => Math.max(...row) / metres);
  const cast: Cast = {
    race: { ...race, events: all },
    field,
    me: field.findIndex((duck) => duck.isPlayer === true),
    goal: Math.ceil(Math.min(...race.finish)),
    tickAt: (share) => fronts.findIndex((front) => front >= share),
    name: (i) => names[i]!,
    pick: (key) => (pool) => pickTalk(pool, seed, key),
  };
  const { me } = cast;
  const kept = keep(all, cast);
  const told = [...kept, ...leadLines(cast), ...(me === -1 ? [] : hesitations(cast))];
  const moved = spaced([...told, ...turns(cast, told)], cast);
  const lines = spaced([...moved, ...spots(cast, moved)], cast).map((event) => (event.cue === undefined ? retell(event, cast, story) : event));
  const place = me === -1 ? 1 : race.order.indexOf(me) + 1;
  if (place > 1) {
    const hap = mishapOf(race, me);
    const text = ownGoal({
      name: cast.name(me),
      place,
      tie: tied(race, me),
      late: passedLate(race, me),
      led: ledLate(race, me),
      ...(story && { story }),
      ...(hap && { hap }),
    });
    lines.push({ tick: Math.ceil(race.finish[me]!), who: 'kuma', cue: 'own', i: me, text });
  }
  return lines.toSorted((a, b) => a.tick - b.tick);
}
