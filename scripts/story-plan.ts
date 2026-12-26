/**
 * 動画の「読む → 選ぶ → 勝つ」（D365）で遊ぶカモと手順を探す（開発用。録画は scripts/remotion-rec.ts の s4）。
 * 4回目の5組のレビュー（docs/reviews/2026-12-01-youtube-guide.md）の「走りから読む手がかりが映っていない。答えが後出しに見える」を受けて、
 * 画面に出る手がかりだけで読んで選び、勝つ流れを1羽で見せる:
 * 1戦目は「おまかせで出走」（3タップ）→ 結果の「よかったのは〇〇の区間」が手がかり → 2戦目はおすすめの「ふれあう」で信頼1 →
 * 3戦目は読みメモの「得意」と、レースの札の「合いそう」で選んで1着 → その日のうちに G1 → KAMO CUP の写真判定で優勝 → 引退カードで答え合わせ。
 * レース・調教・エサは画面の「おまかせ」と同じ選び方（src/core/duckauto.ts と trainAdvice）。作戦は、選べるレースではいつも先行
 * （画面のおまかせは出走表から作戦の目安を出すが、ここでは手順を短く決めるため。動画では作戦を選ぶところを見せない）。
 * 本当の能力は、手がかりが答えと合うかを確かめるときと、読んで選ぶ場面のあとの勝ち上がり（動画では選ぶところを見せない）にだけ使う。
 * わざの道具（scripts/waza-odds.ts・waza-power.ts）が使う、おまかせで引退まで育てる raiseCareer もここに置く（D373）。
 */
import { autoFood, autoOption } from '../src/core/duckauto.ts';
import { keySection, optionFit, readMemo, trustOf } from '../src/core/duckmemo.ts';
import { nextDate } from '../src/core/duckevent.ts';
import { trainAdvice } from '../src/core/duckpreptip.ts';
import {
  BASE_FOODS,
  SECTIONS,
  TICKS_PER_SEC,
  bestSection,
  canPickTactic,
  hasKamoCupTicket,
  newCareer,
  practiceOf,
  raceOptions,
  rulesOf,
  tacticsFor,
  type Career,
  type Food,
  type RaceOption,
  type Section,
  type Stage,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn, validChoice, type TurnChoice } from '../src/core/duckturn.ts';
import { PHOTO_FINISH_TICKS } from '../src/core/duckclock.ts';

/** 本当の能力の合いかたの、区間の長さの単位（m）と、得意な天気の点。 */
const FIT_LEN_M = 100;
const FIT_WEATHER = 1.5;
/** 読んで選んで勝つ場面のレース（何戦目か。0 から。1戦目はおまかせ・2戦目はふれあう）。 */
export const READ_RACE = 2;

/** そのカモの読みメモ（画面と同じく、走ったレースの手がかりと信頼、コツの日に教わった苦手から）。 */
export function memoOf(c: Career): ReturnType<typeof readMemo> {
  const event = practiceOf(c);
  return readMemo(
    c.races.map((r) => r.clues ?? {}),
    trustOf(c.races),
    event?.kind === 'kotsu' ? event.section : undefined,
  );
}

/**
 * 本当の能力で読みきったときのレースの札（G1 のクラスでは G1 の札。ほかは、区間の長さ m あたりの能力と得意な天気がいちばん合う札）。
 * scripts/duck-video.ts の読みきった選び方も、これを使う。
 */
export function readAllOption(c: Career, options: readonly RaceOption[]): number {
  if (c.stage === 'kessho')
    return Math.max(
      0,
      options.findIndex((o) => o.grade === 'kessho'),
    );
  let best = 0;
  let bestFit = Number.NEGATIVE_INFINITY;
  for (const [k, o] of options.entries()) {
    let fit = o.weather === c.ability.weather ? FIT_WEATHER : 0;
    for (const g of o.course.segments) fit += (c.ability[g.kind] * g.len) / FIT_LEN_M;
    if (fit > bestFit) [best, bestFit] = [k, fit];
  }
  return best;
}

/**
 * 画面の「おまかせ」と同じ選び方の1戦（readAll なら、レースとエサは本当の能力で選ぶ。好物が選べないときは、おまかせのエサ）。
 * ただし作戦を選べるレースは、いつも先行（画面のおまかせは、出走表がそろってから作戦の目安 tacticAdvice で選ぶ。目安どおりに測るときは、
 * prepareTurn の出走表と最後の区間で tacticAdvice を呼んで作戦を差しかえる。D375。説明の動画の筋書きがこの選び方で決まっているので、ここは変えない）。
 */
export function screenPick(c: Career, key: string, readAll = false): TurnChoice {
  const options = raceOptions(c, key);
  const memo = c.races.length > 0 ? memoOf(c) : null;
  const option = readAll ? readAllOption(c, options) : autoOption(options.map((o) => (memo ? optionFit(memo, o).mark : null)));
  const o = options[option]!;
  const last: Training | null = c.races.at(-1)?.training ?? null;
  const training = trainAdvice(o, last, c.motivation, { trust: trustOf(c.races), races: c.races.length, stage: c.stage }).pick;
  const pick: TurnChoice = { option, training, food: autoFood(c.races, o, rulesOf(c)), ...(canPickTactic(c) ? { tactic: 'senko' as const } : {}) };
  const fav = c.ability.fav;
  if (readAll && fav && validChoice(c, key, { ...pick, food: fav })) return { ...pick, food: fav };
  return pick;
}

/**
 * その日の卵を、選び方 pick（なければ画面のおまかせ）で引退まで育てる（わざの出方と強さを測る道具が使う。D373）。
 * 各回の前に、そのカモと選び方で onTurn を呼ぶ。maxTurns 戦で止める（引退しないカモで止まらないように）。
 */
export function raiseCareer(
  day: string,
  key: string,
  maxTurns: number,
  onTurn?: (c: Career, choice: TurnChoice) => void,
  pick: (c: Career, key: string) => TurnChoice = screenPick,
): Career {
  let c = newCareer(day, key);
  for (let turn = 0; c.stage !== 'retired' && turn < maxTurns; turn++) {
    const choice = pick(c, key);
    onTurn?.(c, choice);
    c = playTurn(c, key, choice).career;
  }
  return c;
}

/** start の日から n 日ぶんの日付（start を入れて）。 */
export function daysFrom(start: string, n: number): string[] {
  const out = [start];
  while (out.length < n) out.push(nextDate(out.at(-1)!));
  return out;
}

/** いちばん得意な区間（本当の能力。答え合わせに使う）。 */
const bestOf = (c: Career): Section => bestSection(c.ability);

/** 読んで選んで勝ったか: READ_RACE 戦目の前の読みメモで、本当の得意な区間に「得意」の印があり、選んだ札が「合いそう」で、1着。 */
export function readAndWon(before: Career, key: string, choice: TurnChoice, place: number): boolean {
  const memo = memoOf(before);
  const fit = optionFit(memo, raceOptions(before, key)[choice.option]!);
  return memo.sections[bestOf(before)].grade === '◎' && fit.label === '合いそう' && place === 1;
}

/** 写真判定になる差か（1着と2着の差。秒。レースの絵が写真判定の札を出すのと同じ決まり）。 */
export const isPhoto = (margin: number | undefined): boolean => margin !== undefined && margin * TICKS_PER_SEC < PHOTO_FINISH_TICKS;

/** 見つけた手順。 */
export interface StoryPlan {
  pid: string;
  key: string;
  /** KAMO CUP の前までの手順（最後が G1 の優勝）。 */
  turns: TurnChoice[];
  /** KAMO CUP の手順（札は 0 番）。 */
  cup: TurnChoice;
  /** 1戦目でいちばん順位のよかった区間（手がかり。本当の得意と同じ）。 */
  clue: Section;
  /** 読み当ての答え（いちばん得意な区間・天気・性格）。 */
  quiz: { section: Section; weather: string; trait: string };
  /** レースごとのクラスと着順。録画が同じに走ったかを確かめる（前は「maiden2」の文字列で、g2 のクラスで読みちがえた。6回目のレビュー）。 */
  races: { stage: Stage; place: number }[];
  /** 1戦目の区間の順位（陸・水・空の順。コースにない区間は 0）。字幕の「陸3位・水2位」と合うかを確かめる。 */
  debutRanks: number[];
}

/** KAMO CUP で、写真判定で1着になる手順（調教・エサ・作戦。サーバーが受けつける手順だけ。見つからなければ null）。 */
function cupWin(c: Career, key: string): TurnChoice | null {
  const trainings: Training[] = [screenPick(c, key).training, 'run', 'swim', 'fly', 'rest'];
  const foods: Food[] = [c.ability.fav ?? BASE_FOODS[0]!, ...BASE_FOODS];
  for (const training of trainings)
    for (const food of foods)
      for (const tactic of ['senko' as const, ...tacticsFor(rulesOf(c))]) {
        const cup: TurnChoice = { option: 0, training, food, tactic };
        if (!validChoice(c, key, cup)) continue;
        const out = playTurn(c, key, cup);
        if (out.place === 1 && isPhoto(out.career.races.at(-1)?.margin)) return cup;
      }
  return null;
}

/** 手がかりがはっきりしていると見る、いちばんよい区間とほかの区間の順位の差（位。6回目のレビュー: 「陸3位・水2位」は差が1つで読めない）。 */
const CLEAR_GAP = 3;

/** 1戦目の区間の順位で、いちばんよい区間（結果の画面の「よかったのは〇〇の区間」）が、ほかのどの区間より CLEAR_GAP 位以上よいか（くらべる区間がなければ、はっきりしない）。 */
export function clearClue(ranks: readonly number[]): boolean {
  const key = keySection(ranks);
  if (!key) return false;
  const top = ranks[SECTIONS.indexOf(key)]!;
  const others = ranks.filter((r, i) => r > 0 && SECTIONS[i] !== key);
  return others.length > 0 && others.every((r) => r - top >= CLEAR_GAP);
}

/** 1戦目の区間の順位（陸・水・空の順。コースにない区間は 0。まだ走っていなければ空）。 */
const debutRanksOf = (c: Career): number[] => c.races[0]?.clues?.sectionRanks ?? [];

/** k 戦目（0 から）が物語の途中の条件に合うか: 1戦目の手がかりが本当の得意と同じで、はっきりしている・2戦目はふれあう・READ_RACE 戦目は読んで選んで勝つ。 */
function storyStep(k: number, before: Career, after: Career, key: string, t: TurnChoice, place: number): boolean {
  if (k === 0) return keySection(debutRanksOf(after)) === bestOf(after) && clearClue(debutRanksOf(after));
  if (k === 1) return t.training === 'fureai';
  if (k === READ_RACE) return readAndWon(before, key, t, place);
  return true;
}

/**
 * 物語になるカモと手順を探す。pids はプレイヤーの番号の候補、keyOf はその鍵（サーバーと同じ作り方）。
 * 1戦目の手がかりが本当の得意と同じ（最後の読み当ての答えとも同じ）で、READ_RACE 戦目に読んで選んで勝ち、maxTurns 戦までに KAMO CUP の出走権をとり、
 * KAMO CUP を写真判定で勝つ。雨の日の G1 と KAMO CUP はさける（雨すじで見づらい。D353）。
 */
export function findStoryPlan(day: string, name: string, pids: Iterable<string>, keyOf: (pid: string) => string, maxTurns: number): StoryPlan | null {
  for (const pid of pids) {
    const key = keyOf(pid);
    let c: Career = { ...newCareer(day, key, 0), name };
    const turns: TurnChoice[] = [];
    let story = true;
    while (story && !hasKamoCupTicket(c) && c.stage !== 'retired' && turns.length < maxTurns) {
      const t = screenPick(c, key, turns.length > READ_RACE);
      const out = playTurn(c, key, t);
      story = validChoice(c, key, t) && storyStep(turns.length, c, out.career, key, t, out.place);
      turns.push(t);
      c = out.career;
    }
    const debutRanks = debutRanksOf(c);
    const clue = keySection(debutRanks);
    if (!story || !clue || clue !== bestOf(c) || !hasKamoCupTicket(c) || turns.length <= READ_RACE) continue;
    if (c.races.at(-1)?.weather === 'ame' || raceOptions(c, key)[0]!.weather === 'ame') continue;
    const cup = cupWin(c, key);
    if (cup)
      return {
        pid,
        key,
        turns,
        cup,
        clue,
        quiz: { section: bestOf(c), weather: c.ability.weather, trait: c.ability.quirk },
        races: c.races.map((r) => ({ stage: r.stage, place: r.place })),
        debutRanks,
      };
  }
  return null;
}
