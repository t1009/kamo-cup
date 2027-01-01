/**
 * 着順のわけ（D392）: 結果の画面で、カモの力・今日の出来・作戦とペースが、出走したカモの中でどうだったかと、まとめの1行を出す。
 * 「今日の出来」は、はじめ「今日の調子」だった。やる気が「絶好調」なのに「調子は8番目」と出て、うそに見えたので、名前を変え、何がよくて何が悪かったかも出す（D418）。
 * 着順にいちばん効いている「その日の調子」が画面のどこにも出ていなくて、力のあるカモがわけもなく負けたように見えていた。
 */
import { courseLength } from './duckcourse.ts';
import { ranInstead, shownRanks, worstSection } from './duckmemo.ts';
import {
  likesWeather,
  SECTION_LABEL,
  SECTIONS,
  staminaReview,
  trainedSection,
  WEATHER_SPEED,
  type Course,
  type EffectKind,
  type Entrant,
  type Motivation,
  type Pace,
  type RaceResult,
  type Section,
  type Tactic,
  type Training,
  type Weather,
} from './duckrace.ts';
import { choiceTip, NO_ADVICE } from './duckchoice.ts';
import { ALMOST_SEC, tableGap } from './duckclock.ts';
import type { Plan } from './duckplanrules.ts';
import { raceStories, type Story } from './duckracestory.ts';
import { CAUSE, FACT, OUTCLASSED, PACE_MISS, SLOWED_BY, STORY, STRONG_HEAD, TIP, type CauseKey, type FactKey, type TipKey } from './duckreasonwords.ts';
import { sprintHold } from './duckpace.ts';
import { SIDE_RULES, STAMINA_RULES } from './duckrules.ts';
import { sideLevel, type Suit } from './ducklean.ts';
import { paceLine, sideOf } from './duckside.ts';
import { isCloser, isFront } from './ducktactic.ts';

/** 出走したカモの中で、よかった・ふつう・悪かった。 */
export type ReasonLevel = 'good' | 'mid' | 'bad';
/** 出走したカモの中の順番（1 がいちばん上）と、その見立て。 */
export interface ReasonRank {
  rank: number;
  level: ReasonLevel;
}
/** 次の一手。text の {s}・{t}・{n} に、区間・その区間の調教・順位を入れる（区間のない文は text だけ）。 */
export interface NextStep {
  text: string;
  section?: Section;
  rank?: number;
}
/** 今日の出来のもと: やる気・エサ・練習の疲れ・得意な天気・G1 の仕上げ・毎回変わる運と、版31の今日の出来事（体が軽い・いい練習・強い相手に燃えた・大化け。D434）。わざの分は、出走前のわざの説明にあるので入れない。 */
export type FormPart = 'mood' | 'food' | 'tired' | 'weather' | 'polish' | 'luck' | EventPart;
/** 今日の出来をよくした出来事。 */
export type EventPart = 'light' | 'practice' | 'fire' | 'bake';
/** 着順のわけ。 */
export interface PlaceReason {
  size: number;
  /** コースにある区間での速さ。 */
  power: ReasonRank;
  /** 出走前の調子（やる気・エサ・休み）と、その日のぶれ・得意な天気。 */
  form: ReasonRank;
  /** スタミナの順番と、育ててつくか（D428）。 */
  staminaRank: ReasonRank;
  staminaGrows: boolean;
  /** 今日の出来のうち、よかったものと悪かったもの（D418）。 */
  parts: { good: FormPart[]; bad: FormPart[] };
  /** 走る前のやる気（-2〜2）。 */
  motivation: Motivation;
  /** 作戦がペースに合ったか。 */
  tactic: ReasonLevel;
  /** 走ったところが、性格に合ったか（版31から。まんなかを走ったときと、前の版では、なし。D435）。 */
  suits?: Suit;
  /** 本当に走った作戦（忘れたときは、かわりに走った作戦）。 */
  ran: Tactic;
  pace: Pace;
  /** 走るところと性格の読み合いの決まりか（版31から）。 */
  sided: boolean;
  /** 選んだ作戦を忘れて、ちがうところを走ったか（D454）。 */
  forgot?: boolean;
  /** 走るところを選ばない1戦目か（D454）。 */
  debut?: boolean;
  /** 短い距離のハイペースで、前が残った割合（0〜1。D425）。 */
  hold: number;
  /** スタミナのふりかえり（なければ空）。 */
  stamina: string;
  /** まとめの1行（力があったのに、転んだ・壁になったなどで負けたときは、STRONG_HEAD ではじまる）。言いかえは vary で選ぶ。 */
  fact: string;
  /** まとめの { } に入れる言葉。 */
  words: Story['words'];
  /** 言いかえを選ぶ種。 */
  seed: number;
  /** 負けたときの、次の一手（1つだけ。勝ったときはなし）。 */
  tip?: NextStep;
}

/** わけを選ぶのに使う、出走表と結果にないこと（D400）。 */
export interface ReasonMore {
  /** わけと言いかえを選ぶ種（戦数を足すと、続けて負けても同じ文ばかりにならない）。なければ、いつも基本の文。 */
  seed?: number;
  /** 調子のうち、疲れの分（速さの割合。0 か、マイナス）。 */
  tired?: number;
  /** 走ったあとも疲れが残っているか（版33から。D447）。前の決まりの疲れはその日だけなので、なし。 */
  stillTired?: boolean;
  /** 走る前のやる気（-2〜2）。 */
  motivation?: Motivation;
  /** 今日の出来のうち、エサの分（お祝いケーキは、やる気3段ぶんほど効く）。 */
  foodCond?: number;
  /** 調子のうち、G1 の仕上げでもらった分（D415）。 */
  polish?: number;
  /** 今日の出来をよくした出来事（版31。D434）。 */
  event?: EventPart;
  /** 選んだ札（3枚の札の日だけ。D450）。次の一手を、選び方の採点にする。 */
  plan?: Plan;
  /** 性格の向きが、手がかりから分かっているか（ducklean.ts の leanSeen）。 */
  leanKnown?: boolean;
  /** 自分のクラスより上のレースか。 */
  higher?: boolean;
  /** 決まりの版（短い距離のハイペースで、前が残るか。D425）。なければ、残らない。 */
  rules?: number;
  /** 次も G1 のクラスで走るとき（次の G1 のコースは決まっていて選べないので、「得意なコースへ」とは言わない。D453）。 */
  g1?: G1Next;
  /** 次のレースの引退の予告（lose は着順しだい、last はかならず。D453）。引退が近いときは、遅くなる「きたえる」をすすめない。 */
  risk?: 'lose' | 'last' | null;
  /** 読みメモに「得意」と書いてある区間（次の一手で、遅かった・きたえようとは言わない。D453）。 */
  good?: readonly Section[];
  /** 成長の型が読めていて、いちばん強い1戦だったか（D453）。 */
  peak?: boolean;
  /** 1戦目だったか（D454）。走るところをまだ選んでいないので、その採点はせず、遅かった区間を言う。 */
  debut?: boolean;
  /** 何戦も走ったカモか（D454）。「これは運」を、もうくり返さない。 */
  seasoned?: boolean;
}
/** 次も G1 のクラスで走るときの、カモのようす。 */
interface G1Next {
  /** 「きたえる」と G1 の仕上げになる区間（仕上げがそろったあとは空）。 */
  polish: readonly Section[];
}

/** よかった・ふつう・悪かったの3つに分ける（6羽なら2羽ずつ、8羽・10羽なら上と下が3羽ずつ）。 */
const LEVELS = 3;

/** まとめが今日の出来の悪さなら、出来の話をする。 */
const LUCK_FACTS: ReadonlySet<FactKey> = new Set(['lackForm', 'badForm', 'unlucky', 'othersUp', 'othersUpStrong']);
/** わけがそのまま次の一手につながるもの（きたえた疲れ・やる気）。 */
const DIRECT_TIP: Partial<Record<FactKey, TipKey>> = { tired: 'rest', gloomy: 'cheer' };
/** 力が足りないとまとめたとき（調教か、コースの話をする）。 */
const TRAIN_FACTS: ReadonlySet<FactKey> = new Set(['upForm', 'upPolish', 'upFlow', 'lackBoth', 'lackPower', 'lackFar', 'middle', 'formOnly']);

/** 途中で足が止まる出来事（パンくず・迷子・スリップ・突風）。追い風の突風と、ただの汗は入らない（slowedByEffect）。 */
const SLOWED: ReadonlySet<EffectKind> = new Set(['pan', 'maigo', 'slip', 'gust']);
/** 出遅れの実況（寝ぼけと、くせのない出遅れの両方。絵の出来事には、寝ぼけだけが残る）。 */
const LATE_TALK = '、出遅れた！';
/** 力を使いきれなかったときのふりかえり（staminaReview）に入る言葉。 */
const UNSPENT_TALK = '力が残っ';
/** 最後の直線でうまくいかなかったときのふりかえり（staminaReview）に入る言葉。 */
const BAD_END_TALK = [UNSPENT_TALK, 'ばてた'];

/** 上から何番目かを、よかった・ふつう・悪かったに分ける。 */
function levelOf(rank: number, size: number): ReasonLevel {
  const edge = Math.max(1, Math.round(size / LEVELS));
  if (rank <= edge) return 'good';
  return rank > size - edge ? 'bad' : 'mid';
}

/** values の中で、me 番目が上から何番目か（同じ値は同じ順番）。 */
function rankOf(values: readonly number[], me: number): ReasonRank {
  const mine = values[me] ?? 0;
  const rank = 1 + values.filter((x) => x > mine).length;
  return { rank, level: levelOf(rank, values.length) };
}

/**
 * 作戦がペースに合ったか: スローは前が残り、ハイは後ろが届く（D327 の paceReview と同じ見立て）。自在はどちらでもない。
 * 短い距離のハイペース（hold が 0 より大きい。D425）では、前も残るので、前に行く作戦を悪かったと言わない。後ろが届きやすいのは、hold が 1 になるまで。
 */
function tacticLevel(tactic: Tactic, pace: Pace, hold: number): ReasonLevel {
  if (pace === 'mid' || (pace === 'high' && hold >= 1)) return 'mid';
  if (isFront(tactic)) {
    if (pace === 'slow') return 'good';
    return hold > 0 ? 'mid' : 'bad';
  }
  if (isCloser(tactic)) return pace === 'high' ? 'good' : 'bad';
  return 'mid';
}

/** 力で勝ったときの、調子ごとのまとめ。 */
const WIN_BY_POWER: Record<ReasonLevel, FactKey> = { good: 'winBoth', mid: 'winPower', bad: 'winPowerOnly' };

/** 勝ったわけ。 */
function winFact(power: ReasonLevel, form: ReasonLevel, { tactic, suits }: Pick<PlaceReason, 'tactic' | 'suits'>): FactKey {
  if (power === 'good') return WIN_BY_POWER[form];
  if (form === 'good') return 'winForm';
  if (tactic !== 'good') return 'winLuck';
  return suits === 1 ? 'winSuited' : 'winTactic';
}

/** 力が足りないカモのわけ（上位に入れたら、足りないとだけは言わない）。 */
function weakFact(form: ReasonLevel, place: ReasonLevel): FactKey {
  if (place === 'good') return form === 'good' ? 'upForm' : 'upFlow';
  return form === 'bad' ? 'lackBoth' : 'lackPower';
}

/** 力がまんなかより上のカモの、調子ごとのまとめ（レースの中のわけがないとき）。 */
const LOSE_BY_FORM: Record<'good' | 'mid', Record<ReasonLevel, FactKey>> = {
  good: { good: 'lackLuck', mid: 'lackLuck', bad: 'lackForm' },
  mid: { good: 'formOnly', mid: 'middle', bad: 'badForm' },
};

/** 負けたわけ（力と調子から）。 */
const loseFact = (power: ReasonLevel, form: ReasonLevel, place: ReasonLevel): FactKey => (power === 'bad' ? weakFact(form, place) : LOSE_BY_FORM[power][form]);

/** その出来事で、足が止まったか。 */
const slowedByEffect = (x: RaceResult['effects'][number]): boolean => x.slowed === true || (SLOWED.has(x.kind) && !x.helped);

/** その区間のタイムが、出走したカモの中でどうだったか（at は何番目の区間か。-1 は最後）。タイムの表がない古いレースと、区間が1つだけ・同じ区間が2回あるコース（表は種類ごとの合計）では分からないので undefined。 */
function sectionLevel({ result: { table }, me, course }: Lost, at: number): ReasonLevel | undefined {
  const kinds = course.segments.map((x) => x.kind);
  const segment = course.segments.at(at);
  if (!table || !segment || kinds.length < 2 || new Set(kinds).size < kinds.length) return undefined;
  const column = SECTIONS.indexOf(segment.kind);
  return rankOf(
    table.map((row) => -(row[column] ?? 0)),
    me,
  ).level;
}

/** 1着との差のうち、出遅れたはじめの区間でついた分が、これより小さければ、出遅れのせいにしない（割合）。 */
const LATE_SHARE = 0.5;
/** 出遅れが響いたか: はじめの区間がおそく（D427）、1着との差の半分より多くが、そこでついた（D456）。区間のタイムから分からないレースは、響いたと見る。 */
function lateHurt(lost: Lost): boolean {
  const {
    result: { table, order },
    me,
    course,
  } = lost;
  const level = sectionLevel(lost, 0);
  const [mine, first] = [table?.[me], table?.[order[0]!]];
  if (level === undefined || !mine || !first) return true;
  const column = SECTIONS.indexOf(course.segments[0]!.kind);
  return level !== 'good' && mine[column]! - first[column]! >= tableGap(mine, first) * LATE_SHARE;
}

/** スタートのわけ: 寝ぼけた・出遅れた。なければ undefined。 */
function startCause(lost: Lost): CauseKey | undefined {
  const { result, me } = lost;
  const late = result.events.some((x) => x.i === me && x.text.includes(LATE_TALK));
  if (!late || !lateHurt(lost)) return undefined;
  return result.effects.some((x) => x.i === me && x.kind === 'zzz') ? 'slept' : 'late';
}

/** レースの中のわけを、画面で見えた順（転んだ・足が止まった・出遅れた → 作戦 → 最後の直線）に探す。なければ undefined。出遅れても、そこで差がついていなければ、出遅れのせいにはしない（lateHurt）。 */
function findCause(lost: Lost): CauseKey | undefined {
  const {
    result,
    me,
    base: { tactic, stamina, suits, forgot },
  } = lost;
  const mine = result.effects.filter((x) => x.i === me);
  if (mine.some((x) => x.kind === 'trip')) return 'trip';
  if (mine.some((x) => slowedByEffect(x))) return 'slowed';
  const start = startCause(lost);
  if (start) return start;
  if (tactic === 'bad') {
    if (suits === -1) return forgot ? 'forgotSuit' : 'unsuited';
    return forgot ? 'forgot' : 'tactic';
  }
  if ((result.spentAt?.[me] ?? -1) >= 0) return 'faded';
  if (!stamina.includes(UNSPENT_TALK)) return undefined;
  return (result.walled?.[me] ?? 0) > 0 ? 'walled' : 'unspent';
}

/** 着順のわけに使う、レースの結果。 */
type ReasonResult = Pick<RaceResult, 'order' | 'pace' | 'effects' | 'events' | 'forgot' | 'forgotAs' | 'staminaLeft' | 'spentAt' | 'walled'> &
  Partial<Pick<RaceResult, 'splits' | 'table'>>;

/** 最後の直線のわけ。 */
const END_CAUSES: ReadonlySet<CauseKey> = new Set(['faded', 'walled', 'unspent']);
/** ハプニングのあとの、次の一手: 性格に合わないところを走った日は、「選び方のせいではない」と言わない（D456）。 */
function accidentTip(cause: CauseKey, { ran, suits, sided, forgot }: Pick<PlaceReason, 'ran' | 'suits' | 'sided' | 'forgot'>): TipKey {
  // 選んだところを忘れて走った日に、自分で選んだところをすすめ直さない
  if (sided && suits === -1 && forgot) return 'forgot';
  if (sided && suits === -1) return isFront(ran) ? 'suitBack' : 'suitFront';
  return cause === 'slept' ? 'slept' : 'accident';
}

/** レースの中のわけごとの、次の一手（最後の直線のわけは、走った作戦の逆のほうをすすめる）。 */
function causeTip(cause: CauseKey, { ran, suits, sided, forgot }: Pick<PlaceReason, 'ran' | 'suits' | 'sided' | 'forgot'>): TipKey {
  if (cause === 'forgot' || cause === 'forgotSuit') return 'forgot';
  if (cause === 'unsuited') return isFront(ran) ? 'suitBack' : 'suitFront';
  if (cause === 'tactic') return sided ? 'crowd' : 'pace';
  // 性格に合うところを走ったのに、逆をすすめない（版31）
  if (suits === 1 && END_CAUSES.has(cause)) return 'keep';
  if (cause === 'faded') return isFront(ran) ? 'back' : 'keep';
  if (cause === 'walled' || cause === 'unspent') return isCloser(ran) ? 'front' : 'keep';
  return accidentTip(cause, { ran, suits, sided, forgot });
}

/** わけの1行で「{s}の区間で離された」と言った区間（言っていなければ undefined）。 */
const gapSection = (story: Story | undefined): Section | undefined =>
  story && (story.text === STORY.gap || story.text === FACT.peakGap) ? SECTIONS.find((s) => SECTION_LABEL[s] === story.words.s) : undefined;

/** 遅かった区間と、その順位。 */
type Slow = Required<Pick<NextStep, 'section' | 'rank'>>;
/**
 * 次も G1 のクラスのときの一手（D453）: 遅かった区間 slow が次の G1 に出るなら、「きたえる」と言う（仕上げにもなる）。
 * 仕上げがそろったあとは、遅くなる「きたえる」をすすめない。told は、わけの1行で、もうその区間のことを言ったか。
 */
function g1Step({ polish }: G1Next, { good = [], plan }: ReasonMore, slow: Slow, told: boolean): NextStep | undefined {
  if (polish.length === 0) return plan === 'drill' ? { text: TIP.ready } : undefined;
  if (good.includes(slow.section) || !polish.includes(slow.section)) return { text: TIP.polish };
  return { text: told ? TIP.drillOnly : TIP.drill, ...slow };
}

/** いちばん遅かった区間を伸ばす調教。いま鍛えたばかりの区間なら、続けるとあきるので、その区間が短いコースをすすめる。区間のタイムがなければ undefined。story は、わけの1行に使うこと。 */
function slowestStep({ result, me, course, training, more }: Lost, story?: Story): NextStep | undefined {
  if (more.risk === 'lose') return { text: TIP.risky };
  if (more.risk === 'last' || !result.splits) return undefined;
  const ranks = shownRanks(result, me, course);
  const told = more.g1 || more.debut ? gapSection(story) : undefined;
  const section = told ?? worstSection(ranks);
  const rank = section ? (ranks[SECTIONS.indexOf(section)] ?? 0) : 0;
  if (!section || rank <= 1) return undefined;
  // 上のほうの順位だった区間を「遅かった」と言わない（D460。「遅かったのは水（2位）」）
  const isFast = levelOf(rank, result.order.length) === 'good';
  const quiet = told !== undefined || isFast;
  if (more.g1) return g1Step(more.g1, more, { section, rank }, quiet);
  if (more.debut) return { text: quiet ? TIP.drillOnly : TIP.drill, section, rank };
  if (isFast || more.good?.includes(section)) return undefined;
  return { text: training && trainedSection(training) === section ? TIP.avoid : TIP.train, section, rank };
}

/** 種で1つ選ぶ（種が 0 なら、はじめのもの）。 */
const pick = <T>(list: readonly T[], seed: number): T => list[seed % list.length]!;

/** レースの中のわけの、くわしい言い方（足が止まった出来事・ペースに合わなかった作戦。なければ空）。 */
function causeDetail(cause: CauseKey, result: ReasonResult, me: number, pace: Pace): string[] {
  if (cause === 'tactic' && pace !== 'mid') return [PACE_MISS[pace]];
  if (cause !== 'slowed') return [];
  const kind = result.effects.find((x) => x.i === me && slowedByEffect(x))?.kind;
  const said = kind && SLOWED_BY[kind];
  return said ? [said] : [];
}

/** 調子が悪かったわけが分かっているとき（きたえた疲れ・やる気の低さ）。疲れた分をもどしても悪いままなら、疲れのせいにはしない。 */
function formFact({ more, forms, me }: Pick<Lost, 'more' | 'forms' | 'me'>): FactKey | undefined {
  if (rankOf(forms, me).level !== 'bad') return undefined;
  const rested = forms.with(me, (forms[me] ?? 0) - (more.tired ?? 0));
  if (more.tired && rankOf(rested, me).level !== 'bad') return 'tired';
  return (more.motivation ?? 0) < 0 ? 'gloomy' : undefined;
}

/** 1着から、「あと少し」とは言えないほど離されたか。区間のタイムがないレースでは false。 */
function isFar({ table, order }: Pick<ReasonResult, 'table' | 'order'>, me: number): boolean {
  const [mine, first] = [table?.[me], table?.[order[0]!]];
  return mine !== undefined && first !== undefined && tableGap(mine, first) > ALMOST_SEC;
}

/** 力は上のほうだったのに、大きく離されて負けた日は、「あと一歩」と言わない（D457）。区間のタイムがないレースは、そのまま。 */
const farFact = (key: FactKey, { result, me }: Lost): FactKey => (key === 'lackLuck' && isFar(result, me) ? 'lackFar' : key);

/** 出来が悪かったのが、運のせいか、まわりがよかったせいか（D418。運が悪くないのに、運のせいにしない）。 */
function luckFact(key: FactKey, { parts, motivation }: Lost['base']): FactKey {
  if (key !== 'lackForm' && key !== 'badForm') return key;
  if (!parts.bad.includes('luck')) return key === 'lackForm' ? 'othersUpStrong' : 'othersUp';
  return motivation > 0 ? 'unlucky' : key;
}

/** 運がよかった・悪かったと言う、みんなの平均との差（速さの割合。やる気1段は 0.035）。 */
const LUCK_SHOWN = 0.05;

/** 今日の出来のうち、よかったものと悪かったもの。 */
function formParts(field: readonly Entrant[], me: number, weather: Weather, more: ReasonMore): PlaceReason['parts'] {
  const mine = field[me]!;
  const luck = (mine.swing ?? 0) - field.reduce((sum, duck) => sum + (duck.swing ?? 0), 0) / field.length;
  const { motivation: mood = 0, foodCond: food = 0 } = more;
  const found: [FormPart, boolean, boolean][] = [
    ['mood', mood > 0, mood < 0],
    ['food', food > 0, food < 0],
    // いい練習や大化けの日は、疲れよりずっと速くなっている（D434）
    ['tired', false, (more.tired ?? 0) < 0 && !more.event],
    ['weather', likesWeather(mine.ability, weather), false],
    ['polish', (more.polish ?? 0) > 0, false],
    ['luck', luck > LUCK_SHOWN, luck < -LUCK_SHOWN],
  ];
  if (more.event) found.unshift([more.event, true, false]);
  return { good: found.filter((x) => x[1]).map((x) => x[0]), bad: found.filter((x) => x[2]).map((x) => x[0]) };
}

/** 調子が上のほうだったのは、G1 の仕上げのおかげか（仕上げの分を引くと、上のほうではなくなるか）。 */
function byPolish({ more, forms, me }: Pick<Lost, 'more' | 'forms' | 'me'>): boolean {
  if (!more.polish || rankOf(forms, me).level !== 'good') return false;
  return rankOf(forms.with(me, (forms[me] ?? 0) - more.polish), me).level !== 'good';
}

/** 負けたわけを探すのに使うもの。 */
interface Lost {
  field: readonly Entrant[];
  result: ReasonResult;
  me: number;
  course: Course;
  training: Training | null;
  more: ReasonMore;
  /** 出走表の順の、このコースでの力。 */
  powers: readonly number[];
  /** 出走表の順の、今日の調子。 */
  forms: readonly number[];
  base: Omit<PlaceReason, 'fact' | 'tip'>;
}
/** わけと次の一手。 */
type Found = Pick<PlaceReason, 'fact' | 'tip'> & Partial<Pick<PlaceReason, 'words'>>;

/** 力が上のほうなのに負けたときの、わけの前につける言葉。 */
const headOf = (power: ReasonRank): string => (power.level === 'good' ? STRONG_HEAD : '');

/** 力も調子も悪くないのに負けたときの、レースの中のわけ（転んだ・作戦・最後の直線）。なければ undefined。 */
function causeReason(lost: Lost): Found | undefined {
  const { result, me, base, more } = lost;
  const { power, form, pace, seed } = base;
  if (power.level === 'bad' || form.level === 'bad') return undefined;
  const cause = findCause(lost);
  if (!cause) return undefined;
  const key = causeTip(cause, base);
  const train = key === 'keep' && (more.debut || power.level !== 'good') ? slowestStep(lost) : undefined;
  return {
    fact: headOf(power) + pick([CAUSE[cause], ...causeDetail(cause, result, me, pace)], seed),
    tip: train ?? (key === 'accident' && more.seasoned ? undefined : { text: TIP[key] }),
  };
}

/** レースで起きたこと（区間のタイムと、勝ったカモの力から）。 */
function storiesOf({ field, result, me, course, powers }: Lost): Story[] {
  const winner = result.order[0]!;
  const names = field.map((x) => x.name);
  const stories = result.table ? raceStories({ table: result.table, order: result.order }, me, course, names) : [];
  if (powers[winner] === Math.max(...powers) && powers[winner] > (powers[me] ?? 0)) stories.push({ text: OUTCLASSED, words: { name: names[winner] ?? '' } });
  return stories;
}

/** スタミナの差が出たと言う、相手の平均との差の下限。 */
const STAMINA_GAP = 2;
/** 相手よりスタミナがずっと低く、最後の区間が遅かったら、そのこと（D427。カモの力の順番は区間の速さだけなので、スタミナの差が見えない）。なければ undefined。力が残ったまま負けたときは、くわしくの行と食いちがうので言わない。 */
function staminaStory(lost: Lost): Story | undefined {
  const { field, me, course, base } = lost;
  const last = course.segments.at(-1);
  const rivals = field.filter((_, i) => i !== me);
  const mean = rivals.reduce((sum, duck) => sum + duck.ability.stamina, 0) / rivals.length;
  const short = mean - (field[me]?.ability.stamina ?? mean) >= STAMINA_GAP;
  if (!last || !short || base.stamina.includes(UNSPENT_TALK) || sectionLevel(lost, -1) !== 'bad') return undefined;
  return { text: STORY.stamina, words: { s: SECTION_LABEL[last.kind] } };
}

/** 疲れのせいで負けたときの、次の一手: 前の決まりは、その日だけ。版33からは、まだ残っているか、もう抜けたか。 */
function restTip({ stillTired }: ReasonMore): TipKey {
  if (stillTired === undefined) return 'rest';
  return stillTired ? 'recover' : 'rested';
}

/** いちばん強い日の負けの、レースで起きたことごとの言い方（D453）。 */
const PEAK_STORY: Readonly<Record<string, string>> = { [STORY.gap]: FACT.peakGap, [STORY.close]: FACT.peakClose };
/** いちばん強い日に負けたわけ: まんなかくらいだった・運が悪かったとは言わず、あと何秒だったか・どこで離されたかを言う（D453）。 */
function peakStory(lost: Lost): Story {
  const story = storiesOf(lost).find((x) => PEAK_STORY[x.text]);
  return story ? { ...story, text: PEAK_STORY[story.text]! } : { text: FACT.peakLost, words: {} };
}

/** 区間のタイムがいちばん速かった区間の言葉（{s}）。区間が1つだけのコース・同じ速さのカモがいる・タイムの表がないなら undefined（D460）。 */
function fastest({ table }: ReasonResult, me: number, course: Course): Story['words'] | undefined {
  const kinds = [...new Set(course.segments.map(({ kind }) => kind))];
  const mine = table?.[me];
  if (!mine || kinds.length < 2) return undefined;
  const best = kinds.find((kind) => {
    const column = SECTIONS.indexOf(kind);
    return table.every((row, i) => i === me || row[column]! > mine[column]!);
  });
  return best ? { s: SECTION_LABEL[best] } : undefined;
}
/** いちばん速かった区間の話を、先に言うまとめ（力・出来・運だけの、どのレースにも言える文）。 */
const BEST_FIRST: ReadonlySet<FactKey> = new Set(['upForm', 'upFlow', 'lackPower', 'lackFar', 'middle', 'formOnly']);
/** いちばん速かった区間があるのに負けた日の、その話。なければ undefined。 */
function bestStory({ result, me, course }: Lost, key: FactKey): Story | undefined {
  const words = BEST_FIRST.has(key) ? fastest(result, me, course) : undefined;
  return words && { text: STORY.lostBest, words };
}

/** レースで起きたことから1つ選ぶ。力の話をする日は undefined。1戦目は、見たままのこと（どこで離されたか）が言えるなら、力の話より先に言う（D454）。 */
function seenStory(lost: Lost, short: Story | undefined): Story | undefined {
  const all = [short, ...storiesOf(lost)];
  const known = lost.more.debut ? all.filter((x) => x !== undefined) : [];
  return pick(known.length > 0 ? known : all, lost.base.seed);
}

/** 運の悪さで負けたわけ。1戦目は、運だけだと次に何をすればいいか分からないので、伸ばせる区間を言う（D454）。 */
function luckReason(lost: Lost, key: FactKey, peak: Story | undefined): Found {
  const said = peak ? { fact: peak.text, words: peak.words } : { fact: FACT[key] };
  return { ...said, tip: (lost.more.debut ? slowestStep(lost) : undefined) ?? { text: TIP.luck } };
}

/** 力と調子からのわけ。調子のせいでなければ、レースで起きたことからも選ぶ（D400）。 */
function stateReason(lost: Lost): Found {
  const { result, me, base, more } = lost;
  const { power, form } = base;
  const place = levelOf(result.order.indexOf(me) + 1, base.size);
  const plain = (power.level === 'bad' ? undefined : formFact(lost)) ?? loseFact(power.level, form.level, place);
  const key = plain === 'upForm' && byPolish(lost) ? 'upPolish' : farFact(luckFact(plain, base), lost);
  const direct = LUCK_FACTS.has(key) ? 'luck' : DIRECT_TIP[key];
  const peak = more.peak ? peakStory(lost) : undefined;
  if (direct === 'luck') return luckReason(lost, key, peak);
  // きたえた疲れ・やる気の低さは、いちばん強い日でも、そのことを言う
  if (direct) return { fact: FACT[key], tip: { text: TIP[direct === 'rest' ? restTip(more) : direct] } };
  const short = staminaStory(lost);
  const best = short ? undefined : bestStory(lost, key);
  const story = peak ?? best ?? seenStory(lost, short);
  const tip = (more.debut || TRAIN_FACTS.has(key) ? slowestStep(lost, story) : undefined) ?? { text: TIP.keep };
  const next = story && story === short && base.staminaGrows ? { text: TIP.stamina } : tip;
  return story ? { fact: story.text, words: story.words, tip: next } : { fact: FACT[key], tip };
}

/**
 * 作戦とペースの行（見立てと、スタミナのふりかえり）。2つが食いちがわないようにする（D400）:
 * はじめから前に行く作戦に「力が残ったまま、届かなかった」とは言わない。最後の直線でうまくいかなかったら「合った」とは言わない。
 */
function tacticRow(
  result: ReasonResult,
  me: number,
  { place, ran, level }: { place: number; ran: Tactic; level: ReasonLevel },
): Pick<PlaceReason, 'tactic' | 'stamina'> {
  const walled = (result.walled?.[me] ?? 0) > 0;
  const said = staminaReview(result.staminaLeft?.[me] ?? 0, result.spentAt?.[me] ?? -1, place, walled);
  // 勝ったレースでは、うまくいかなかった話（ばてた など）をしない（D403）
  const won = place === 1 && BAD_END_TALK.some((x) => said.includes(x));
  const stamina = won || (isFront(ran) && !walled && said.includes(UNSPENT_TALK)) ? '' : said;
  const failed = place > 1 && BAD_END_TALK.some((x) => stamina.includes(x));
  return { stamina, tactic: level === 'good' && failed ? 'mid' : level };
}

/** 覚醒したと言って「あと少し届かなかった」と言う、いちばん下の着順。 */
const CLOSE_PLACE = 3;
/** 覚醒したレースのわけ（D418）。far は、1着から大きく離されたか（D457）。 */
function awakeReason(place: number, far: boolean): Found {
  if (place === 1) return { fact: FACT.winAwake };
  return { fact: place <= CLOSE_PLACE && !far ? FACT.upAwake : FACT.farAwake, tip: { text: TIP.keep } };
}

/** 勝ったけれど、力の差とは言わない、2着との差（レースの時計の 0.1秒が単位）。 */
const CLOSE_WIN_TENTHS = 3;
/** 0.1秒の単位に丸める（小数の誤差で、同じ差がちがって見えないように）。 */
const TENTHS_PER_SEC = 10;
/** 2着と、わずかの差で勝ったか（区間のタイムがない古いレースでは false）。 */
function wonClose({ table, order }: ReasonResult): boolean {
  const [first, second] = order.map((i) => table?.[i]);
  return first !== undefined && second !== undefined && Math.round(tableGap(second, first) * TENTHS_PER_SEC) <= CLOSE_WIN_TENTHS;
}
/** 勝ったわけ: わずかの差なら、「力の差」「文句なし」とは言わない（D450）。 */
function wonReason(result: ReasonResult, polished: boolean, key: FactKey): string {
  if (polished) return FACT.winPolish;
  return (key === 'winBoth' || key === 'winPower') && wonClose(result) ? FACT.winClose : FACT[key];
}

/** 出来や運だけの勝ちに、決め手の区間があれば、そのことを言う（D460）。 */
function wonStory(fact: string, result: ReasonResult, me: number, course: Course): Pick<PlaceReason, 'fact'> & Partial<Pick<PlaceReason, 'words'>> {
  const words = fact === FACT.winForm || fact === FACT.winLuck ? fastest(result, me, course) : undefined;
  return words ? { fact: STORY.wonBest, words } : { fact };
}

/** 次の一手を、選び方の採点にする（走るところと性格の読み合いがある、3枚の札の日だけ。D450）。 */
function graded(found: Found, { field, result, me, course, more, base }: Lost): Found {
  if (!more.plan || more.debut || !base.sided || !found.tip) return found;
  const { ran, pace, power } = base;
  const text = choiceTip(found.tip.text, {
    plan: more.plan,
    ran,
    pace,
    ability: field[me]!.ability,
    course,
    lengthM: courseLength(course),
    fronts: field.filter((duck, i) => isFront(ranInstead(result, i) ?? duck.tactic)).length,
    line: paceLine(more.rules ?? 0, field.length),
    forgot: base.forgot ?? false,
    // 前か後ろを走ったレースでは、合ったかどうかが「くわしく」で分かる
    leanKnown: (more.leanKnown ?? false) || base.suits !== undefined,
    walled: (result.walled?.[me] ?? 0) > 0,
    wallTold: found.fact.includes(CAUSE.walled),
    tired: more.event ? 0 : (more.tired ?? 0),
    power: power.level,
    unlucky: base.parts.bad.includes('luck'),
    higher: more.higher ?? false,
    polished: (more.polish ?? 0) > 0,
    risky: Boolean(more.risk),
  });
  // 次がかならず最後のレースなら、「この調子で」「力をつけるだけ」とは言わない
  if (more.risk === 'last' && NO_ADVICE.has(text ?? found.tip.text)) return { ...found, tip: undefined };
  return text === undefined ? found : { ...found, tip: { text } };
}

/** 1着から遠かったと言う、まとめ。 */
const FAR_FACTS: ReadonlySet<string> = new Set([FACT.lackFar, FACT.farAwake]);
/** 「大きく離された」「前が遠すぎた」と言った日は、「この調子で」「次は勝てるかも」と続けない（D457）。 */
const unpraised = (found: Found): Found => (FAR_FACTS.has(found.fact) && found.tip && NO_ADVICE.has(found.tip.text) ? { ...found, tip: undefined } : found);

/** 選んだ作戦を忘れて、ちがうところを走ったか。走るところを選ぶ日（sided）は、選んだ作戦と同じところなら、忘れたうちに入れない（「後ろから」の2つの作戦が入れかわっただけ。D454）。 */
function ranElsewhere(field: readonly Entrant[], result: ReasonResult, me: number, sided: boolean): boolean {
  const ran = ranInstead(result, me);
  return ran !== undefined && !(sided && sideOf(ran) === sideOf(field[me]?.tactic));
}

/** 自分（出走表の me 番目）の着順のわけ。training は、このレースの前の調教。 */
export function placeReason(
  field: readonly Entrant[],
  result: ReasonResult,
  me: number,
  course: Course,
  weather: Weather,
  training: Training | null = null,
  more: ReasonMore = {},
): PlaceReason {
  const total = courseLength(course);
  const powers = field.map((duck) => course.segments.reduce((sum, g) => sum + (duck.ability[g.kind] * g.len) / total, 0));
  const forms = field.map((duck) => duck.cond + (duck.swing ?? 0) + (likesWeather(duck.ability, weather) ? WEATHER_SPEED.fav : 0));
  const [power, form] = [rankOf(powers, me), rankOf(forms, me)];
  const ran = ranInstead(result, me) ?? field[me]?.tactic ?? 'jizai';
  const pace = result.pace ?? 'mid';
  const place = result.order.indexOf(me) + 1;
  const motivation = more.motivation ?? 0;
  // 版31（D435）: 短い距離で前が残る決まりは、走るところと性格の読み合いに置きかわった
  const sided = (more.rules ?? 0) >= SIDE_RULES;
  const hold = sided ? 0 : sprintHold(more.rules ?? 0, total);
  const run = sided ? sideLevel({ ran, pace, ability: field[me]!.ability, course, lengthM: total }) : { level: tacticLevel(ran, pace, hold) };
  const base = {
    size: field.length,
    power,
    form,
    staminaRank: rankOf(
      field.map((duck) => duck.ability.stamina),
      me,
    ),
    staminaGrows: (more.rules ?? 0) >= STAMINA_RULES,
    parts: formParts(field, me, weather, more),
    motivation,
    ...tacticRow(result, me, { place, ran, level: run.level }),
    ...('suits' in run ? { suits: run.suits } : {}),
    sided,
    forgot: ranElsewhere(field, result, me, sided),
    debut: more.debut ?? false,
    ran,
    pace,
    hold,
    words: {},
    seed: more.seed ?? 0,
  };
  // 覚醒したレースは、いつもそのことを言う（D418）
  if (result.effects.some((x) => x.i === me && x.kind === 'awake')) return { ...base, stamina: '', ...unpraised(awakeReason(place, isFar(result, me))) };
  if (place === 1)
    return { ...base, ...wonStory(wonReason(result, byPolish({ more, forms, me }), winFact(power.level, form.level, base)), result, me, course) };
  const lost: Lost = { field, result, me, course, training, more, powers, forms, base };
  return { ...base, ...unpraised(graded(causeReason(lost) ?? stateReason(lost), lost)) };
}
