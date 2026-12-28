/**
 * 育てたカモの記録から、実績を決めるための数を数える（D402）。1羽ごとの引退の記録（Career）だけで決まるもの。
 * 条件と名前は ducktitles.ts、記録の読み出しは src/server/kamotitles.ts。
 */
import { GOAL_MARGIN, careerV2, courseById, growthOf, isFront, lookParts, TICKS_PER_SEC, type Career, type RaceRecord, type Waza } from './duckrace.ts';
import { bestG1Run, isG1 } from './duckg1run.ts';
import { QUALIFY_RULES, rulesOf } from './duckrules.ts';
import { DERBY_CUP } from './duckyoung.ts';

/** 育てたカモの記録から数える数。 */
export interface CareerStats {
  /** KAMO CUP（SG）の優勝（夜21時の本戦・10羽そろうたびの昼の組。D215）と、KAMO DERBY の優勝。 */
  cupWins: number;
  derbyWins: number;
  /** 格上のレースで勝った数と、いきなり G1 を勝った数（はじめての G1 で勝ったカモと、版23までの格上の G1 の勝ち。D410）。 */
  upWins: number;
  upG1Wins: number;
  /** 先着した「今日の強敵」の数。 */
  honmeiBeats: number;
  /** 天気・コースの状態ごとの、勝った数（雨・風・晴れ・重）。 */
  rainWins: number;
  windWins: number;
  sunWins: number;
  heavyWins: number;
  /** 1区間だけのコース・前に行く作戦（大逃げ・逃げ）・後ろからの作戦（差し・追い込み）で勝った数。 */
  soloWins: number;
  frontWins: number;
  closerWins: number;
  /** くちばしの差で勝った数・大差で勝った数。 */
  photoWins: number;
  bigWins: number;
  /** 2着の数。 */
  seconds: number;
  /** 会心の調教（版26からは、大化けと覚醒）・併せ鴨の数。 */
  boosts: number;
  awase: number;
  /** あげたサイダー・ケーキの数。 */
  cider: number;
  cake: number;
  /** 覚えたわざの種類。 */
  wazaKinds: number;
  /** 巣の卵から育てた数と、そのうちの星3つ。 */
  nestEggs: number;
  goldEggs: number;
  /** G1 を勝った早熟・晩成のカモの数。 */
  earlyG1: number;
  lateG1: number;
  /** 1羽が走った、いちばん多いレースの数。 */
  longest: number;
  /** 1羽が G1 を続けて勝った、いちばん多い数（D411）。 */
  g1Streak: number;
  /** いちばん多く続けて勝った数。 */
  winStreak: number;
  /** 育てたカモの、羽のもようの種類（もようなしはふくまない）。 */
  patterns: number;
  /** 1日に引退まで育てた、いちばん多い数。 */
  dayDucks: number;
}

/** 巣の卵の、いちばん多い星の数。 */
const GOLD_STARS = 3;

/** G1 の1着か（KAMO CUP・KAMO DERBY もふくむ）。 */
export const wonG1 = (r: RaceRecord): boolean => r.stage === 'kessho' && r.place === 1;
/** 格上のレースで勝ったか。版24の「G1 に挑む」は、もう G1 に出られるカモの札なので、格上に数えない（D410）。 */
export const wonAbove = (rules: number, r: RaceRecord): boolean => r.place === 1 && r.plan === 'up' && !(rules >= QUALIFY_RULES && r.stage === 'kessho');
/** 大逃げ・逃げで走ったか（先行はふくまない）。 */
export const ledAll = (r: RaceRecord): boolean => isFront(r.tactic) && r.tactic !== 'senko';
/** 差し・追い込みで走ったか。 */
export const cameFromBehind = (r: RaceRecord): boolean => r.tactic === 'sashi' || r.tactic === 'oikomi';
/** 区間が1つだけのコースか。 */
export const isSolo = (r: RaceRecord): boolean => r.course !== undefined && courseById(r.course)?.segments.length === 1;
/** くちばしの差で勝ったか。 */
export const wonByBill = (r: RaceRecord): boolean => r.place === 1 && r.margin !== undefined && r.margin * TICKS_PER_SEC < GOAL_MARGIN.close;
/** 大差で勝ったか。 */
export const wonByFar = (r: RaceRecord): boolean => r.place === 1 && r.margin !== undefined && r.margin * TICKS_PER_SEC > GOAL_MARGIN.big;
/** いちばん多く続けて勝った数。 */
export function bestStreak(races: readonly RaceRecord[]): number {
  let [best, run] = [0, 0];
  for (const r of races) {
    run = r.place === 1 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** 当てはまるレースの数。 */
const count = (xs: readonly RaceRecord[], f: (r: RaceRecord) => boolean): number => xs.filter((r) => f(r)).length;

/** いちばん多く出てくる値の数。 */
function most(xs: readonly string[]): number {
  const n = new Map<string, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return Math.max(0, ...n.values());
}

/** 引退したカモの記録から数える。 */
export function careerStats(ducks: readonly Career[]): CareerStats {
  const races = ducks.flatMap((c) => c.races);
  const wins = races.filter((r) => r.place === 1);
  /** その成長の型で、G1 を勝ったカモの数。 */
  const g1Of = (type: 'soujuku' | 'bansei'): number => ducks.filter((c) => c.races.some((r) => wonG1(r)) && careerV2(c) && growthOf(c) === type).length;
  return {
    cupWins: count(wins, (r) => wonG1(r) && r.cup === 0),
    derbyWins: count(wins, (r) => r.cup === DERBY_CUP),
    upWins: ducks.reduce((n, c) => n + count(c.races, (r) => wonAbove(rulesOf(c), r)), 0),
    upG1Wins: ducks.reduce(
      (n, c) =>
        n +
        Math.max(
          Number(c.races.find((r) => isG1(r))?.place === 1),
          count(c.races, (r) => isG1(r) && wonAbove(rulesOf(c), r)),
        ),
      0,
    ),
    honmeiBeats: races.reduce((n, r) => n + (r.honmei ?? 0), 0),
    rainWins: count(wins, (r) => r.weather === 'ame'),
    windWins: count(wins, (r) => r.weather === 'kaze'),
    sunWins: count(wins, (r) => r.weather === 'hare'),
    heavyWins: count(wins, (r) => r.going === 'omo'),
    soloWins: count(wins, isSolo),
    frontWins: count(wins, ledAll),
    closerWins: count(wins, cameFromBehind),
    photoWins: count(wins, wonByBill),
    bigWins: count(wins, wonByFar),
    seconds: count(races, (r) => r.place === 2),
    boosts: count(races, (r) => r.boost === true || r.bake === true || r.awake === true || r.lucky !== undefined),
    awase: count(races, (r) => r.practice === 'awase'),
    cider: count(races, (r) => r.food === 'cider'),
    cake: count(races, (r) => r.food === 'cake'),
    wazaKinds: new Set<Waza>(ducks.flatMap((c) => c.waza ?? [])).size,
    nestEggs: ducks.filter((c) => c.lineage?.nest).length,
    goldEggs: ducks.filter((c) => c.lineage?.nest?.stars === GOLD_STARS).length,
    earlyG1: g1Of('soujuku'),
    lateG1: g1Of('bansei'),
    longest: Math.max(0, ...ducks.map((c) => c.races.length)),
    g1Streak: Math.max(0, ...ducks.map((c) => bestG1Run(c.races))),
    winStreak: Math.max(0, ...ducks.map((c) => bestStreak(c.races))),
    patterns: new Set(ducks.map((c) => lookParts(c.look).pattern).filter((p) => p > 0)).size,
    dayDucks: most(ducks.map((c) => c.date)),
  };
}
