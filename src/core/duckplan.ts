/**
 * 出走前の3枚の札（決まりの版19。D397。持ち主の「覚えることを少なくしてゲーム性を上げてほしい」）。
 * レース・調教・エサを別々に選ぶのをやめて、「勝ちにいく・きたえる・格上に挑む」から1枚を選ぶ。札の中身（どのレース・調教・エサか）はここで決める。
 * 画面とサーバーが同じ計算をするので、画面は選んだ札の手順（TurnChoice）をそのまま送り、サーバーは同じ中身かを確かめる。
 */
import { paceLine, type Side } from './duckside.ts';
import { autoFood, autoOption, foodKnowledge, FOOD_STREAK_MAX } from './duckauto.ts';
import { starsOf, weakest, type Stars } from './ducknest.ts';
import { DERBY_CUP, isDerby } from './duckyoung.ts';
import { oonigeChecks } from './duckoonige.ts';
import { optionFit, readMemo, trustOf, type Memo } from './duckmemo.ts';
import {
  BASE_FOODS,
  FOOD_SECTION,
  NEW_FOODS_V3,
  SECTIONS,
  finalName,
  G1_LINE,
  advance,
  classIndex,
  foodAvailable,
  hasKamoCupTicket,
  isFront,
  practiceOf,
  raceOptions,
  rulesOf,
  type Career,
  type Course,
  type Food,
  type RaceOption,
  type RaceRecord,
  type Section,
  type Stage,
  type Tactic,
} from './duckrace.ts';
import type { Plan } from './duckplanrules.ts';
import { tailRun } from './streak.ts';
import { hasTrio, trioGrades } from './duckgrades.ts';
import { g1Run, isG1 } from './duckg1run.ts';
import { AIM_RULES, PLAN_RULES, QUALIFY_RULES, SIDE_RULES, TIRED_RULES } from './duckrules.ts';
import { tiredNow, tiredStep } from './ducktired.ts';

/** 出走前の札の1枚。 */
export interface PlanCard {
  plan: Plan;
  /** raceOptions の何番目のレースか。 */
  option: number;
  race: RaceOption;
  training: Section;
  food: Food;
}

/** 札を選ぶときの読みメモ（コツの日に教わった苦手も入れる）。 */
export function memoOf(c: Career): Memo {
  const event = practiceOf(c);
  return readMemo(
    c.races.map((r) => r.clues ?? {}),
    trustOf(c.races),
    event?.kind === 'kotsu' ? event.section : undefined,
  );
}

/** 読みメモの印の順（得意なほうから。まだ分からない区間は、苦手よりは上）。 */
const MARK_ORDER = ['◎', '○', '？', '△'];

/** 今日の速さのために鍛える区間: コースにある区間のうち、読みメモでいちばん得意なもの（同じ印なら、最後のほうの区間）。 */
function raceTraining(race: RaceOption, memo: Memo): Section {
  const rank = (s: Section): number => MARK_ORDER.indexOf(memo.sections[s].grade);
  return race.course.segments
    .map((g) => g.kind)
    .toSorted((a, b) => rank(a) - rank(b))
    .findLast((s, _, on) => rank(s) === rank(on[0]!))!;
}

/** きたえる日のエサ: 調教と同じ区間のいつものエサ（きらいと分かっている・続けすぎてすねそうなら、おまかせのエサ）。 */
function drillFood(c: Career, race: RaceOption, s: Section): Food {
  const match = BASE_FOODS.find((f) => FOOD_SECTION[f] === s)!;
  const { history, disliked } = foodKnowledge(c.races);
  return disliked.has(match) || tailRun(history, match) >= FOOD_STREAK_MAX ? autoFood(c.races, race, rulesOf(c)) : match;
}

/** レースの日のエサ: 勝ったあとはケーキ・やる気が下がっていればおかゆ（続けすぎない）・その日のレースに効くとくべつなエサ（前と同じものは続けない）・なければおまかせのエサ。 */
function raceFood(c: Career, race: RaceOption): Food {
  const usual = autoFood(c.races, race, rulesOf(c));
  if (usual === 'cake') return usual;
  const { history, disliked } = foodKnowledge(c.races);
  if (foodAvailable(c, 'okayu') && tailRun(history, 'okayu') < FOOD_STREAK_MAX) return 'okayu';
  const last = c.races.at(-1)?.food;
  const graded = race.grade !== undefined && classIndex(race.grade) >= classIndex('junkessho');
  const timely = NEW_FOODS_V3.find((f) => f !== 'kinomi' && f !== last && (f !== 'donguri' || graded) && foodAvailable(c, f, race.weather));
  return timely && !disliked.has(timely) && c.races.length > 0 ? timely : usual;
}

/** 札の中身をまとめる。 */
function cardOf(c: Career, plan: Plan, option: number, race: RaceOption, memo: Memo): PlanCard {
  const training = plan === 'drill' ? weakest(c.ability) : raceTraining(race, memo);
  return { plan, option, race, training, food: plan === 'drill' ? drillFood(c, race, training) : raceFood(c, race) };
}

/**
 * いま選べる札（並びは、勝ちにいく・きたえる・格上に挑む）。1戦目と、KAMO CUP だけが残っているときは「勝ちにいく」の1枚。
 * KAMO CUP の出走権があるときは、cup で KAMO CUP の札（1枚）か、いつもの札かを選ぶ。
 */
export function planCards(c: Career, key: string, cup = false): PlanCard[] {
  if (rulesOf(c) < PLAN_RULES) return [];
  const all = raceOptions(c, key).map((race, option) => ({ race, option }));
  const memo = memoOf(c);
  const cups = all.filter((x) => x.race.cup !== undefined);
  const races = hasKamoCupTicket(c) && (cup || all.length === cups.length) ? cups : all.filter((x) => x.race.cup === undefined);
  const one = races[0]!;
  if (races.length === 1) return [cardOf(c, 'win', one.option, one.race, memo)];
  // 版24（D410）: G1 に出られるカモは、いつも G2・G3・G1 の3枚（版33からは G3・G2・G1 の順。D447）
  if (hasTrio(rulesOf(c), c.stage)) return trioGrades(rulesOf(c)).map(([plan], k) => cardOf(c, plan, races[k]!.option, races[k]!.race, memo));
  const rank = (x: { race: RaceOption }): number => classIndex(x.race.grade ?? c.stage);
  const up = races.find((x) => x.race.up);
  const level = races.filter((x) => !x.race.up);
  const top = Math.max(...level.map((x) => rank(x)));
  // 勝ちにいく: いまのクラスのレースで、読みメモにいちばん合いそうなもの。きたえる: 残りのレース（G1 のクラスでは、ひとつ下の重賞）
  const main = level.filter((x) => rank(x) === top);
  const win = main[autoOption(main.map((x) => (c.races.length === 0 ? null : optionFit(memo, x.race).mark)))]!;
  const drill = level.find((x) => x !== win && rank(x) < top) ?? level.find((x) => x !== win) ?? win;
  return [
    cardOf(c, 'win', win.option, win.race, memo),
    cardOf(c, 'drill', drill.option, drill.race, memo),
    ...(up ? [cardOf(c, 'up', up.option, up.race, memo)] : []),
  ];
}

/** 「きたえる」の札で、その区間を選んだときの中身（エサも、その区間に合わせる。版25。D415）。 */
export const aimed = (c: Career, card: PlanCard, training: Section): PlanCard => ({ ...card, training, food: drillFood(c, card.race, training) });

/** 札から選べる中身のぜんぶ。版25からの「きたえる」は、陸・水・空の3通り。 */
export const planChoices = (c: Career, cards: readonly PlanCard[]): PlanCard[] =>
  cards.flatMap((d) => (d.plan === 'drill' && rulesOf(c) >= AIM_RULES ? SECTIONS.map((s) => aimed(c, d, s)) : [d]));

/** 人のカモの相手をさがすクラス（札のレースのクラス。G2 は重賞）。 */
export function fieldStage(c: Career, race: RaceOption): Stage {
  const stage = race.grade ?? c.stage;
  return stage === 'g2' ? 'junkessho' : stage;
}

/** 送られた手順が、いま選べる札のどれかと同じ中身か（サーバーで確かめる）。 */
export function isPlanned(c: Career, key: string, x: { plan?: unknown; option?: unknown; training?: unknown; food?: unknown }): boolean {
  const cards = [...planCards(c, key), ...(hasKamoCupTicket(c) ? planCards(c, key, true) : [])];
  return planChoices(c, cards).some((d) => d.plan === x.plan && d.option === x.option && d.training === x.training && d.food === x.food);
}

/** 札の損得: 勝ったときのごほうびと、「きたえる」の疲れ（画面の札に出す）。 */
export interface CardGain {
  /** 上がるクラス（上がらなければ null）。 */
  to: Stage | null;
  /** 重賞で G1 に届かないとき、あといくつ賞金がいるか。 */
  left: number | null;
  /** 上のクラスへ上がれる、いちばん下の着順（1着だけなら1。上がらなければ null）。 */
  within: number | null;
  /** 勝つと G1 の何連勝になるか（G1 でないか、連勝していなければ null。D411）。 */
  run: number | null;
  /** 出走権がとれる最後の1戦（KAMO DERBY か KAMO CUP。とれなければ null）。 */
  ticket: string | null;
  /** 新しくつく、次の卵の星の数（増えなければ null）。 */
  star: Stars | null;
  /** 最後の1戦の、優勝の賞金（pt。ほかのレースは null。D426）。 */
  prize: number | null;
  /** 走ると、スタミナもつくか（着順にはよらない。D428）。 */
  stamina: boolean;
  /** 「きたえる」の疲れで、勝つ見こみがどれだけ下がるか。D429）。 */
  tired: Tired;
}

/** 「きたえる」の疲れで、勝つ見こみがどれだけ下がるか: 少し・半分くらい・半分以下。 */
export type Tired = 'little' | 'half' | 'below';
/**
 * クラスごとの、きたえる日の勝つ見こみ（D429）。「勝ちにいく」と「きたえる」を同じ場面で走らせた勝率から（docs/sample/d429/gap.mts。相手の強さや疲れを変えたら、測り直す）。
 * 版32: 重賞 25% → 10%・G1 のクラス 17% → 16%（言葉は同じでよい）。
 * 版31: 未勝利 45% → 26%・L 29% → 15%・重賞 27% → 11%・G1 のクラス 21% → 16%（言葉は版29と同じでよい）。版29: 未勝利 45% → 24%・L 35% → 16%・重賞 35% → 14%・G1 のクラス 30% → 22%。版24: 41% → 20%・38% → 11%・29% → 9%・26% → 14%。
 */
const TIRED: Partial<Record<Stage, Tired>> = { maiden: 'half', yosen: 'half', junkessho: 'below', kessho: 'little' };
const TIRED_V24: Partial<Record<Stage, Tired>> = { maiden: 'half', yosen: 'below', junkessho: 'below', kessho: 'half' };
/**
 * 版33から（D447）: いまの疲れ（なし・疲れぎみ・くたくた）ごと。同じ場面で「勝ちにいく」と「きたえる」を走らせた勝率から:
 * 未勝利 44→31・33→18・26→9%、L 24→16・22→13・20→13%、重賞 20→11・21→9・17→7%、G1 のクラス 30→8・31→6・28→6%（G3 と G2 の差もふくむ）。
 */
const TIRED_V33: Partial<Record<Stage, readonly Tired[]>> = {
  maiden: ['little', 'half', 'below'],
  yosen: ['half', 'half', 'half'],
  junkessho: ['half', 'below', 'below'],
  kessho: ['below', 'below', 'below'],
};
/** そのカモが、きたえる日の勝つ見こみ。 */
function tiredOf(c: Career): Tired {
  if (rulesOf(c) >= TIRED_RULES) return TIRED_V33[c.stage]?.[tiredStep(tiredNow(c))] ?? 'half';
  return (rulesOf(c) >= AIM_RULES ? TIRED : TIRED_V24)[c.stage] ?? 'half';
}

/** 合いそう度の印の、よい順。 */
const FIT_ORDER = ['◎', '○', '△'];
/** 「勝ちにいく」が3枚の中でいちばん勝ちやすいと言えるか。コースの合い方が、ほかの札より悪いとき（測ると、勝率に差がない）は言わない（D429）。 */
export function winsMost(cards: readonly PlanCard[], memo: Memo): boolean {
  const [win, ...others] = cards.map((card) => FIT_ORDER.indexOf(optionFit(memo, card.race).mark));
  return win !== undefined && others.length === 2 && others.every((mark) => mark === -1 || win <= mark);
}

/** 札のレースに勝ったら何がもらえるか（レースのあとの決まりと同じ計算で確かめるので、画面とずれない）。 */
export function cardGain(c: Career, card: PlanCard): CardGain {
  const { race, plan, training } = card;
  const rec: RaceRecord = { stage: race.grade ?? c.stage, place: 1, training, splits: [], plan, ...(race.cup === undefined ? {} : { cup: race.cup }) };
  const after = advance(c, rec, false);
  /** その着順なら、上のクラスへ上がるか。 */
  const ups = (place: number): boolean => {
    const { stage } = advance(c, { ...rec, place }, false);
    return stage !== 'retired' && classIndex(stage) > classIndex(c.stage);
  };
  const up = ups(1);
  const lowest = ups(2) ? 2 : 1;
  const run = isG1(rec) ? g1Run(after.races) : 0;
  const star = starsOf(after.races);
  const won = hasKamoCupTicket(after) && !hasKamoCupTicket(c);
  const cup = isDerby(rulesOf(c), after.races.length) ? DERBY_CUP : 0;
  return {
    to: up ? after.stage : null,
    left: !up && after.stage === 'junkessho' && rulesOf(c) < QUALIFY_RULES ? G1_LINE - (after.earn ?? 0) : null,
    within: up ? lowest : null,
    run: run > 1 ? run : null,
    ticket: won ? finalName(cup) : null,
    star: star > starsOf(c.races) ? star : null,
    prize: race.cup === undefined ? null : after.prize - c.prize,
    stamina: after.ability.stamina > c.ability.stamina,
    tired: tiredOf(c),
  };
}

/** 作戦のボタン: 前へ・まんなか・後ろから。 */
export interface TacticChoice {
  side: Side;
  tactic: Tactic;
}

/**
 * 作戦のボタン（6つの作戦から、場面に合うものを3つに）。大逃げは、残る条件が3つともそろったときだけ、いちばん前に足す（版31からは出さない。どこを走るとよいかを、相手の並びと性格から自分で読む。D435）。
 * @param rivals 自分のほかのカモの作戦
 */
export function tacticChoices(rivals: readonly (Tactic | undefined)[], course: Course, rules: number): TacticChoice[] {
  const fronts = rivals.filter((t) => isFront(t)).length;
  const dash = rules < SIDE_RULES && oonigeChecks(rivals, course).every(Boolean);
  return [
    ...(dash ? [{ side: 'front', tactic: 'oonige' } as const] : []),
    { side: 'front', tactic: fronts === 0 ? 'nige' : 'senko' },
    { side: 'middle', tactic: 'jizai' },
    { side: 'back', tactic: fronts >= paceLine(rules, rivals.length + 1).highMin ? 'oikomi' : 'sashi' },
  ];
}
