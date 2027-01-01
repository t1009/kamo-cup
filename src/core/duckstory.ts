/**
 * 実況で言う「そのカモの話」（D459 の5周目。辛口レビューの「8冊とも、最後のページが同じ文でした」）。画面に出すときだけ使う。
 * 最後の大舞台・はじめての G1・まだ勝ちのないカモは、スタートで事情を言い、ゴールの一言に、そのレースで起きたことを入れる。
 * 選び直した実況（duckcast.ts）から呼ぶ。レースの計算と着順には関わらない。
 */
import type { EffectKind } from './duckrace.ts';
import { TALK_LATE_PASS, TALK_LED_GOAL, TALK_OWN_GOAL } from './ducktalk.ts';

/** 自分のカモの事情。run は何戦目か、wins はこのレースの前までの勝ちの数。 */
export interface RunStory {
  run: number;
  wins: number;
  /** 最後の大舞台の名前（KAMO CUP・KAMO DERBY）。 */
  last?: string;
  /** はじめての G1。 */
  firstG1?: boolean;
}
/** 成績の1行のうち、ここで見るもの。 */
interface StoryRace {
  place: number;
  stage: string;
  cup?: number;
}
/** ゴールの一言に入れるハプニング。 */
type Mishap = Extract<EffectKind, 'trip' | 'slip' | 'pan' | 'maigo'>;

/** まだ勝ちのないことを言いはじめる戦数（それまでは、勝っていなくてふつう）。 */
const MAIDEN_RUNS = 5;
/** 「あと少し」「それでも〇着」と言う、いちばん下の着順。 */
const NEAR_PLACE = 3;
/** ハプニングがあっても、の言い方。 */
const DESPITE: Record<Mishap, string> = { trip: 'ころんでも', slip: 'すべっても', pan: 'パンくずに寄り道しても', maigo: '迷子になっても' };

/** 話に入れるハプニングか。 */
export const isMishap = (kind: EffectKind): kind is Mishap => Object.hasOwn(DESPITE, kind);

/** 成績（このレースまで）から、そのカモの事情を作る。title は、このレースの名前。 */
export function storyOf(races: readonly StoryRace[], title: string): RunStory {
  const before = races.slice(0, -1);
  const now = races.at(-1);
  const story = { run: races.length, wins: before.filter((race) => race.place === 1).length };
  if (now?.cup !== undefined) return { ...story, last: title };
  const first = now?.stage === 'kessho' && before.every((race) => race.stage !== 'kessho');
  return first ? { ...story, firstG1: true } : story;
}

/** まだ勝ちがなく、そのことを言うカモか。 */
const winless = (story: RunStory): boolean => story.wins === 0 && story.run >= MAIDEN_RUNS;

/** スタートで言う、そのカモの事情。特別なことがなければ null（コースと天気を言う）。 */
export function openingLine(name: string, story: RunStory): string | null {
  const run = String(story.run);
  if (story.last !== undefined) return `${name}、最後のレース。${run}戦目の ${story.last}、スタート！`;
  if (story.firstG1) return `${name}、はじめての G1。いざ、スタート！`;
  return winless(story) ? `${name}、${run}戦目。はじめての1勝をめざして、スタート！` : null;
}

/** ゴールの一言を作るのに見るもの。tie は、1着と同じタイムか。late は、線の手前でかわして順位を上げたか。led は、線の手前まで先頭だったか。 */
interface Goal {
  name: string;
  place: number;
  story?: RunStory;
  hap?: Mishap;
  tie?: boolean;
  late?: boolean;
  led?: boolean;
}

/** 勝てなかった自分のカモの、ゴールの一言。 */
export function ownGoal({ name, place, story, hap, tie = false, late = false, led = false }: Goal): string {
  const at = String(place);
  if (story?.last !== undefined) return `${name}、${story.last} は${at}着。最後まで走りきった！`;
  if (tie) return `${name}、1着と同じタイムの${at}着！`;
  const near = place <= NEAR_PLACE;
  if (led && near) return TALK_LED_GOAL(name, place);
  if (late && near && (story === undefined || !winless(story))) return TALK_LATE_PASS(name, place);
  if (hap !== undefined && near) return `${name}、${DESPITE[hap]}${at}着！`;
  if (story === undefined || !winless(story)) return TALK_OWN_GOAL(name, place);
  return near ? `${name}、${at}着！ はじめての1勝まで、あと少し！` : `${name}、${at}着。はじめての1勝に、とどかなかった`;
}

/** 途中でハプニングがあったカモが勝ったときの、ゴールの行。close は、2着と同じタイムか。 */
export const winAfter = (name: string, hap: Mishap, close = false): string => `${name}、${DESPITE[hap]}${close ? '、くちばしの差で' : ''}1着！`;
