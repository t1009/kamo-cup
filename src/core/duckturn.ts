/**
 * KAMO CUP の1レース分の手順（レースを選ぶ → 調教 → エサ → 作戦 → 走る → 記録）を1つの関数にまとめる。
 * 画面とサーバーは同じこの関数を使う。画面は選んだ手順（TurnChoice）だけをサーバーに送り、
 * サーバーは同じ種で再現して結果を決める（画面の計算を信じない。不正対策 R2）。
 */
import { tableGap } from './duckclock.ts';
import {
  advance,
  practiceOf,
  classIndex,
  foodAvailable,
  foodRaceEffect,
  canPickTactic,
  rulesOf,
  WAZA50_RULES,
  FOOD_LIKE_RULES,
  KAMO_CUP_RULES,
  trainedSection,
  LAST_RACE_TITLE,
  CLASS_LABEL,
  CLASS_ORDER,
  finalName,
  GRADE_EARN,
  SEASON_RACES,
  feed,
  kotsuFrom,
  motivationPrep,
  KOTSU_NEED,
  TICKS_PER_SEC,
  type Rival,
  type Waza,
  nextField,
  raceOptions,
  simulateRace,
  traitHint,
  trainingFeel,
  FOOD_LABEL,
  MOTIVATION_SPEED,
  SECTIONS,
  tacticsFor,
  WEATHERS,
  type Career,
  type Entrant,
  type Food,
  type FoodMood,
  type Motivation,
  type Quirk,
  type RaceOption,
  type RaceResult,
  type Section,
  type Stage,
  type Tactic,
  type Training,
  type Weather,
} from './duckrace.ts';
import { ranInstead, sectionRanks, shownRanks, type Clues } from './duckmemo.ts';
import { sideClue } from './ducklean.ts';
import { owesGlad } from './duckglad.ts';
import { isHappyLine } from './ducktalk.ts';
import { cupWinHead } from './duckcup.ts';
import { bestSections } from './duckanswer.ts';
import { bestWinHead, honorHead, MAIDEN_HEAD } from './duckhead.ts';
import { isPlanned } from './duckplan.ts';
import type { Plan } from './duckplanrules.ts';
import { PLAN_RULES, SIDE_RULES, YOUNG_RULES } from './duckrules.ts';
import { polishCond } from './duckgoal.ts';
import { tiredCond } from './ducktired.ts';
import { reachesG1 } from './duckgrades.ts';
import { eventCond, planEvent } from './duckluck.ts';
import { awakens } from './duckwonder.ts';
import type { Course } from './duckrace.ts';

export const TRAININGS: readonly Training[] = ['run', 'swim', 'fly', 'rest', 'fureai'];
export const FOODS: readonly Food[] = Object.keys(FOOD_LABEL) as Food[];

/** 1レースで選ぶもの。option は raceOptions の何番目か。作戦はトーナメントだけ。 */
export interface TurnChoice {
  option: number;
  training: Training;
  food: Food;
  tactic?: Tactic;
  /** 選んだ札（版19から。D397）。レース・調教・エサは、この札の中身と同じ。 */
  plan?: Plan;
  /** 自動マッチングの番号（サーバーが選んだ相手で走ったとき）。 */
  match?: number;
  /** 毎晩21時の G1 の組の番号（サーバーが走らせた組。D125）。 */
  cup?: number;
}

/** 種の文字列ハッシュの掛け数。 */
const SEED_HASH_MUL = 31;

/** その日のそのレースの、調教・エサ・読み当てのくじの種（プレイヤーの鍵・日付・何戦目かで決まる）。 */
export function turnSeed(key: string, c: Career, what: string): number {
  let h = 0;
  for (const ch of `${key}:${c.date}:${c.races.length}:${what}`) h = (h * SEED_HASH_MUL + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** 選んだ手順が正しい形か（サーバーで受け取ったものを確かめる）。 */
export function validChoice(c: Career, key: string, x: unknown): x is TurnChoice {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  const n = raceOptions(c, key).length;
  return (
    Number.isInteger(o.option) &&
    (o.option as number) >= 0 &&
    (o.option as number) < n &&
    TRAININGS.includes(o.training as Training) &&
    FOODS.includes(o.food as Food) &&
    foodAvailable(c, o.food as Food, raceOptions(c, key)[o.option as number]?.weather) &&
    (o.tactic === undefined || tacticsFor(rulesOf(c)).includes(o.tactic as Tactic)) &&
    (o.match === undefined || (Number.isInteger(o.match) && (o.match as number) > 0)) &&
    (o.cup === undefined || (Number.isInteger(o.cup) && (o.cup as number) > 0)) &&
    (rulesOf(c) < PLAN_RULES ? o.plan === undefined : isPlanned(c, key, o))
  );
}

/** 出走前に決まること（調教の手ごたえ・性格のかけら・エサの反応・やる気・出走表）。画面の途中の表示にも使う。 */
export interface Prep {
  option: RaceOption;
  feel: { section: Section; mark: '◎' | '○' | '△' } | null;
  feelText: string;
  trait: { trait: Quirk; text: string } | null;
  mood: FoodMood;
  foodText: string;
  loveSection: Section | null;
  /** そのエサが好物だった・きらいだった（版5だけ。D277）。 */
  foodLike: 'love' | 'dislike' | null;
  motivation: Motivation;
  motivationNotes: string[];
  field: Entrant[];
  /** 調教でつかんだコツ（とその数）と、コツがそろって覚えたわざ。 */
  kotsu: { waza: Waza; count: number } | null;
  learnedNow: Waza | null;
  /** コツとわざを足したカモ（このレースは、これで走る）。 */
  ready: Career;
}

/** 調教でつかんだコツ（あれば）と、それを足したカモ。画面とサーバーで同じものを使う。 */
export interface KotsuStep {
  kotsu: { waza: Waza; count: number } | null;
  learnedNow: Waza | null;
  ready: Career;
}

/** 調教のコツを足す。同じわざのコツが KOTSU_NEED つそろったら、そのわざを覚える。 */
export function trainKotsu(c: Career, key: string, t: Training, mark: '◎' | '○' | '△'): KotsuStep {
  const kw = kotsuFrom(c, t, mark, turnSeed(key, c, 'kotsu'));
  if (!kw) return { kotsu: null, learnedNow: null, ready: c };
  const count = (c.kotsu?.[kw] ?? 0) + 1;
  if (count >= KOTSU_NEED) {
    // 覚えたわざのコツだけを除く（ほかのコツは並びもそのまま残す）
    const rest: Partial<Record<Waza, number>> = Object.fromEntries(Object.entries(c.kotsu ?? {}).filter(([w]) => w !== kw));
    return { kotsu: { waza: kw, count }, learnedNow: kw, ready: { ...c, waza: [...(c.waza ?? []), kw], kotsu: rest } };
  }
  return { kotsu: { waza: kw, count }, learnedNow: null, ready: { ...c, kotsu: { ...(c.kotsu ?? {}), [kw]: count } } };
}

/** 札と疲れ（版33。D447）・G1 の仕上げ・今日の出来事（版31。D434）で、その1戦だけ変わる調子（画面の出走表の下見と、サーバーで同じ）。 */
export function planTurnCond(c: Career, option: RaceOption, choice: Pick<TurnChoice, 'plan' | 'training'>): number {
  return tiredCond(c, choice.plan) + dayCond(c, option, choice);
}

/** そのうち、その日だけの強み（G1 の仕上げと、今日の出来事）。人の相手として残す記録からは引く（サーバー）。 */
export function dayCond(c: Career, option: RaceOption, { plan, training }: Pick<TurnChoice, 'plan' | 'training'>): number {
  const event = planEvent(c, practiceOf(c), { training, ...(plan ? { plan } : {}), ...(option.cup === undefined ? {} : { cup: option.cup }) });
  return polishCond(c, option) + eventCond(event, plan);
}

/** 走る前の準備をまとめて決める（調教の手ごたえ・性格のひとこと・エサの反応・やる気・出走表・コツ）。種は手順から作るので、画面とサーバーで同じになる。 */
export function prepareTurn(c: Career, key: string, choice: TurnChoice, rivals: readonly Rival[] = []): Prep {
  const option = raceOptions(c, key)[choice.option]!;
  const t = choice.training;
  const f = trainingFeel(c.ability, t, turnSeed(key, c, 'train'));
  const trait = traitHint(c.ability, turnSeed(key, c, 'trait'));
  const foodHistory = c.races.map((r) => r.food).filter((x): x is Food => !!x);
  const fed = feed(c.ability, choice.food, foodHistory, turnSeed(key, c, 'food'), rulesOf(c));
  const lastTraining = c.races.length ? c.races[c.races.length - 1]!.training : null;
  const mot = motivationPrep(c.motivation, t, rulesOf(c) >= PLAN_RULES ? null : lastTraining, fed.mood, choice.food, c.ability, rulesOf(c));
  const tactic = canPickTactic(c) ? (choice.tactic ?? 'jizai') : 'jizai';
  // 調教のコツ: そろえば、その場でわざを覚えて、このレースから効く
  const { ready, kotsu, learnedNow } = trainKotsu(c, key, t, f.mark);
  // とくべつなエサ（D158）: その1戦だけの調子と気質（ケーキで重く、ごちそうで気が強く）
  const fx = foodRaceEffect(ready.ability, choice.food, rulesOf(c));
  const sec = trainedSection(t);
  // 版11（D372）: 調子で効くわざ（逆境の星）は、このレースのやる気で決める
  const racer = { ...ready, ability: fx.ability, ...(rulesOf(c) >= WAZA50_RULES ? { motivation: mot.m } : {}) };
  const cond = mot.m * MOTIVATION_SPEED + fx.cond + planTurnCond(c, option, choice);
  const { field } = nextField(racer, key, t, option, cond, tactic, rivals);
  return {
    option,
    feel: sec ? { section: sec, mark: f.mark } : null,
    feelText: f.text,
    trait,
    mood: fed.mood,
    foodText: fed.text,
    loveSection: fed.hint,
    foodLike: rulesOf(c) >= FOOD_LIKE_RULES ? (fed.dislike ? 'dislike' : fed.mood === 'love' ? 'love' : null) : null,
    motivation: mot.m,
    motivationNotes: mot.notes,
    field,
    kotsu,
    learnedNow,
    ready,
  };
}

export interface TurnOutcome {
  prep: Prep;
  result: RaceResult;
  /** 出走表での自分の添字と、着順。 */
  me: number;
  place: number;
  /** このレースで見えた性格（実況＋調教のかけら）。 */
  seenTraits: Quirk[];
  /** 勝ったほかの人のカモ（ゴースト）の数。 */
  beat: number;
  /** 走ったあとのカモ（勝ち上がり・引退も反映）。 */
  career: Career;
}

/**
 * サーバーが走らせた組（毎晩21時の G1。D125）。出走表・種・コース・天気が決まっていて、自分は me 番目。
 * 画面とサーバーは、これで同じレースを再現する（自分の分の調教・エサ・やる気・コツは、いつもどおり手順から計算する）。
 */
export interface FixedRace {
  field: Entrant[];
  me: number;
  seed: number;
  course: Course;
  weather: Weather;
  /** KAMO CUP の組の番号（0 が本戦）。メインレース（人が足りない夜の G1）なら undefined。 */
  cup?: number;
  /** レース名の番号（メインレースは MAIN_TITLE）。 */
  title?: number;
}

/** 結果の表で見せた、自分と相手（1着、勝ったなら2着）の差（D460。お別れの画面で、同じ数を言う）。1羽だけのレースと、表のない古いレースでは、なし。 */
function gapOf({ table }: RaceResult, me: number, rival: number | undefined): { gap?: number } {
  const [mine, other] = [table[me], rival === undefined ? undefined : table[rival]];
  return mine && other ? { gap: Math.abs(tableGap(mine, other)) } : {};
}

/** 1レースを走らせて、記録を足したカモを返す。record はレースの絵のための位置の記録。fixed はサーバーが走らせた組（D125）。 */
export function playTurn(c: Career, key: string, choice: TurnChoice, record = false, rivals: readonly Rival[] = [], fixed?: FixedRace): TurnOutcome {
  const prep0 = prepareTurn(c, key, choice, rivals);
  const prep: Prep = fixed
    ? {
        ...prep0,
        option: { ...prep0.option, course: fixed.course, weather: fixed.weather, seed: fixed.seed },
        field: fixed.field.map((e, i) => ({ ...e, isPlayer: i === fixed.me })),
      }
    : prep0;
  const { option, field } = prep;
  // 決まった組のレース（夜の KAMO CUP など）はサーバーが版1で走らせているので、ここも版1。育成レースはカモの日付の版（D198）
  // 覚醒する1戦（D418）と、必ず天気を楽しそうにする1戦（D462）の印は、走らせるときだけつける（走る前の出走表につけると、覚醒がオッズに出てしまう）
  const marks = fixed ? {} : { ...(awakens(c) && { awake: true }), ...(owesGlad(c, option.weather) && { glad: true }) };
  const racers = field.map((entrant) => (entrant.isPlayer ? { ...entrant, ...marks } : entrant));
  const result = simulateRace(racers, option.seed, option.course, option.weather, record, fixed ? 'ryo' : (option.going ?? 'ryo'), fixed ? 1 : rulesOf(c));
  const me = field.findIndex((e) => e.isPlayer);
  const place = result.order.indexOf(me) + 1;
  const seenTraits = [
    ...new Set<Quirk>([...result.events.filter((e) => e.i === me && e.trait).map((e) => e.trait!), ...(prep.trait ? [prep.trait.trait] : [])]),
  ];
  const beat = result.order.slice(place).filter((i) => field[i]!.owner).length;
  // 今日の強敵がいたレースは、先着した数も残す（肩書きと実績に使う。KAMO DERBY の強い CPU は、今日の強敵ではない。D402）
  const favorites = rulesOf(c) >= YOUNG_RULES && option.cup === undefined && field.some((duck) => duck.favorite);
  const honmei = result.order.slice(place).filter((i) => field[i]!.favorite).length;
  const seenStats = result.events.filter((e) => e.i === me && e.stat && e.dir).map((e) => ({ stat: e.stat!, dir: e.dir! }));
  const event = option.cup === undefined ? practiceOf(c) : null;
  const ran = rulesOf(c) >= SIDE_RULES ? sideClue(field[me]!.ability, ranInstead(result, me) ?? field[me]!.tactic) : undefined;
  const clues: Clues = {
    ...(ran ? { ran } : {}),
    ...(event?.kind === 'kotsu' ? { weak: event.section } : {}),
    feel: prep.feel,
    loveSection: prep.loveSection,
    ...(prep.foodLike ? { liked: prep.foodLike } : {}),
    sectionRanks: sectionRanks(result, me, option.course),
    ...(result.table[me] ? { tableRanks: shownRanks(result, me, option.course) } : {}),
    size: field.length,
    weather: option.weather,
    place,
    ...(result.events.some(({ text }) => isHappyLine(text, `${String(field[me]!.lane)}番 ${field[me]!.name}`)) && { happy: true as const }),
    traits: seenTraits,
    stats: seenStats,
  };
  // わざの覚え方に使う: 着差（秒）と、最初・最後の区間のタイムがいちばん速かったか
  const winner = result.order[0]!;
  const margin = (place === 1 ? result.finish[result.order[1]!]! - result.finish[me]! : result.finish[me]! - result.finish[winner]!) / TICKS_PER_SEC;
  const ranks = sectionRanks(result, me, option.course);
  const segs = option.course.segments;
  const rankOfKind = (k: Section) => ranks[SECTIONS.indexOf(k)]!;
  const raced = advance(
    prep.ready,
    {
      stage: option.grade ?? c.stage,
      ...(fixed ? (fixed.title !== undefined ? { title: fixed.title } : {}) : option.title !== undefined ? { title: option.title } : {}),
      ...(fixed?.cup !== undefined ? { cup: fixed.cup } : option.cup !== undefined ? { cup: option.cup } : {}),
      place,
      training: choice.training,
      ...(choice.plan ? { plan: choice.plan } : {}),
      splits: result.splits[me]!,
      course: option.course.id,
      weather: option.weather,
      food: choice.food,
      clues,
      ...(!fixed && option.going && option.going !== 'ryo' ? { going: option.going } : {}),
      motivation: prep.motivation,
      tactic: canPickTactic(c) ? (choice.tactic ?? 'jizai') : undefined,
      beat,
      ...(favorites ? { honmei } : {}),
      ...(result.effects.some((x) => x.kind === 'awake') ? { awake: true as const } : {}),
      margin,
      ...gapOf(result, me, place === 1 ? result.order[1] : winner),
      firstBest: rankOfKind(segs[0]!.kind) === 1,
      lastBest: rankOfKind(segs[segs.length - 1]!.kind) === 1,
      firstRank: rankOfKind(segs[0]!.kind),
      lastRank: rankOfKind(segs[segs.length - 1]!.kind),
      // 版11（D372）: ペースも残す（わざの覚え方に使う）
      ...(rulesOf(c) >= WAZA50_RULES && result.pace ? { pace: result.pace } : {}),
    },
    !prep.learnedNow,
  );
  // 調教のコツで覚えたわざも、このレースで覚えたわざとして記録に残す
  let career = raced;
  if (prep.learnedNow) {
    const races = [...raced.races];
    const last = races[races.length - 1]!;
    races[races.length - 1] = { ...last, learned: [prep.learnedNow, ...(last.learned ?? [])] };
    career = { ...raced, races };
  }
  return { prep, result, me, place, seenTraits, beat, career };
}

/** 引退の前の読み当ての答え。 */
export interface QuizAnswer {
  section: Section;
  weather: Weather;
  trait: Quirk;
}

/** 送られた読み当ての答えが、正しい形か（得意な区間・天気・性格がそろっているか）を確かめる。 */
export function validQuiz(x: unknown): x is QuizAnswer {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return SECTIONS.includes(o.section as Section) && WEATHERS.includes(o.weather as Weather) && typeof o.trait === 'string';
}

/** 読み当ての当たった数（0〜3）。 */
export function quizHits(c: Career, q: QuizAnswer): number {
  const a = c.ability;
  // いちばん得意な区間が並んでいたら、どれを答えても当たり
  return (bestSections(a).includes(q.section) ? 1 : 0) + (q.weather === a.weather ? 1 : 0) + (q.trait === a.quirk || q.trait === a.quirk2 ? 1 : 0);
}

/** 引退カードのひとことを決める線（戦数・着順・回数）。 */
const TAG_LINE = {
  /** G1 優勝（完走）までの戦数がこれ以内なら「〇戦で頂点」。 */
  fastTop: 5,
  /** この数以上の連勝で「〇連勝」。 */
  streak: 3,
  /** 3着。 */
  third: 3,
  /** 最下位とみる着順（これ以下から次に1着で「大逆転」。この着の回数で「しんがり職人」）。 */
  last: 6,
  /** 未勝利で2着か3着がこの回数以上なら「コレクター」。 */
  collector: 3,
  /** 未勝利で2着と3着を合わせてこの回数以上なら「善戦マン」。 */
  zensen: 4,
  /** 最下位がこの回数以上なら「しんがり職人」。 */
  shingari: 4,
  /** 未勝利でどのレースもこの着順以下なら「のびしろしかない」。 */
  offBoard: 4,
} as const;

/**
 * 引退カードの「ひとこと」（D109。弱くても貼りたくなるように、その週の走りから1つ）。戦績（クラスと着順）だけで決まるので、サーバーの OGP の絵にも同じものが出る。
 * 当てはまるものがなければ null。
 */
export function careerTag(races: readonly { stage: Stage; place: number; title?: number }[], endReason: Career['endReason'], rules: number): string | null {
  const places = races.map((r) => r.place);
  const n = places.length;
  if (!n) return null;
  const wins = places.filter((p) => p === 1).length;
  const count = (p: number) => places.filter((x) => x === p).length;
  let streak = 0;
  let best = 0;
  for (const p of places) {
    streak = p === 1 ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  let debut = 0;
  while (debut < n && places[debut] === 1) debut++;
  // 最後のレースで上のクラスへ上がったか（未勝利戦・L は1着、重賞は収得賞金を数えなおす。D112）
  let earn = 0;
  let reached = false;
  let promotedLast = false;
  let upTo = '';
  for (const [k, r] of races.entries()) {
    let up = false;
    if ((r.stage === 'maiden' || r.stage === 'yosen') && r.place === 1) {
      up = true;
      upTo = CLASS_LABEL[CLASS_ORDER[classIndex(r.stage) + 1]!];
    } else if (r.stage === 'junkessho' || r.stage === 'g2') {
      const before = reached;
      earn += GRADE_EARN[r.stage][r.place - 1] ?? 0;
      reached ||= reachesG1(rules, earn, r.stage, r.place);
      if (!before && reached) {
        up = true;
        upTo = 'G1';
      }
    }
    if (k === n - 1) promotedLast = up;
  }
  const last = races[n - 1]!;
  if (endReason === 'kanso' && n <= TAG_LINE.fastTop) return `${n}戦で頂点`;
  // 毎晩のファイナルレース（D130）を勝って、L をとばして重賞へ
  if (races.some((r) => r.title === LAST_RACE_TITLE && r.place === 1)) return 'ファイナルで一発逆転';
  if (debut >= 2) return `デビュー${debut}連勝`;
  if (best >= TAG_LINE.streak) return `${best}連勝`;
  if (wins === 1 && last.place === 1 && n >= SEASON_RACES) return '最終戦で初勝利';
  if (promotedLast && n >= SEASON_RACES && last.stage !== 'kessho') return `最終戦で${upTo}へ`;
  if (places.some((p, k) => p >= TAG_LINE.last && places[k + 1] === 1)) return '最下位から大逆転';
  if (wins === 0 && count(2) >= TAG_LINE.collector) return 'シルバーコレクター';
  if (wins === 0 && count(TAG_LINE.third) >= TAG_LINE.collector) return 'ブロンズコレクター';
  if (wins === 0 && count(2) + count(TAG_LINE.third) >= TAG_LINE.zensen) return '善戦マン';
  if (count(TAG_LINE.last) >= TAG_LINE.shingari) return 'しんがり職人';
  if (places[0] === 1) return 'デビュー勝ち';
  if (wins === 0 && places.every((p) => p >= TAG_LINE.offBoard)) return 'のびしろしかない';
  return null;
}

/** 引退の見出し（「未勝利のまま引退」「Lまで」「重賞まで」「G2 勝ち」「G1 2着」「G1 優勝」。D112）。G1 と KAMO CUP の4着以下は、着順を出さない（duckhead.ts。D423）。 */
export function careerHead(c: Career): string {
  const last = c.races[c.races.length - 1];
  if (c.endReason === 'mishori' || !last) return MAIDEN_HEAD;
  // KAMO CUP の優勝は、組の名前つき（本戦なら「KAMO CUP 優勝」。D125）。版2は KAMO CUP（SG）のあとも走るので、最後のレースでなくても見る（D215）
  if (c.endReason === 'kanso') {
    const cupWin = c.races.find((r) => r.cup !== undefined && r.place === 1);
    if (cupWin?.cup !== undefined) return cupWinHead(cupWin.cup);
    // 版3（D227）: KAMO CUP を走って負けた（最後の1戦）
    const cupRun = rulesOf(c) >= KAMO_CUP_RULES ? c.races.find((r) => r.cup !== undefined) : undefined;
    return cupRun?.cup === undefined ? 'G1 優勝' : honorHead(`${finalName(cupRun.cup)} ${cupRun.place}着`, c.races);
  }
  // シーズン（7戦）を走りきった: G1 に出ていれば、いちばんよい着順。出ていなければ、いちばん上まで行ったクラス（7戦目で上がった分もふくむ）
  const finals = c.races.filter((r) => r.stage === 'kessho').map((r) => r.place);
  // 重賞を勝っていれば、いちばん上の格の勝ち（版22からは、格上の G1 で負けただけなら、こちらが先。D402）
  const won = bestWinHead(c.races);
  const triedOnly = rulesOf(c) >= YOUNG_RULES && (c.peak ?? 0) < classIndex('kessho') && won !== null;
  if (finals.length && !triedOnly) return honorHead(`G1 ${Math.min(...finals)}着`, c.races);
  if (won !== null) return won;
  // 版22からは、格上に挑んだだけのクラスは入れない（D456。L のカモのカードに「重賞まで」と出ていた）
  const top = Math.max(c.peak ?? 0, ...(rulesOf(c) >= YOUNG_RULES ? [] : c.races.map((r) => classIndex(r.stage))));
  return `${CLASS_LABEL[CLASS_ORDER[top] ?? 'maiden']}まで`;
}
