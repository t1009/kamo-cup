/**
 * 着順のわけ（D392）: 結果の画面で、カモの力・今日の調子・作戦とペースが、出走したカモの中でどうだったかと、まとめの1行を出す。
 * 着順にいちばん効いている「その日の調子」が画面のどこにも出ていなくて、力のあるカモがわけもなく負けたように見えていた。
 */
import { courseLength } from './duckcourse.ts';
import { ranInstead, sectionRanks, worstSection } from './duckmemo.ts';
import {
  isCloser,
  likesWeather,
  SECTIONS,
  staminaReview,
  trainedSection,
  WEATHER_SPEED,
  type Course,
  type EffectKind,
  type Entrant,
  type Pace,
  type RaceResult,
  type Section,
  type Tactic,
  type Training,
  type Weather,
} from './duckrace.ts';
import { isFront } from './ducktactic.ts';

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
/** 着順のわけ。 */
export interface PlaceReason {
  size: number;
  /** コースにある区間での速さ。 */
  power: ReasonRank;
  /** 出走前の調子（やる気・エサ・休み）と、その日のぶれ・得意な天気。 */
  form: ReasonRank;
  /** 作戦がペースに合ったか。 */
  tactic: ReasonLevel;
  /** 本当に走った作戦（忘れたときは、かわりに走った作戦）。 */
  ran: Tactic;
  pace: Pace;
  /** スタミナのふりかえり（なければ空）。 */
  stamina: string;
  /** まとめの1行。 */
  fact: string;
  /** 負けたときの、次の一手（1つだけ。勝ったときはなし）。 */
  tip?: NextStep;
}

/** よかった・ふつう・悪かったの3つに分ける（6羽なら2羽ずつ、8羽・10羽なら上と下が3羽ずつ）。 */
const LEVELS = 3;

/** まとめの1行に使う文。 */
const FACT = {
  winBoth: '力も調子も上だった',
  winPower: '力で勝った',
  winPowerOnly: '調子が悪くても、力で勝った',
  winForm: '今日は調子のよさで勝てた',
  winTactic: '作戦がペースに合って勝てた',
  winFlow: 'レースの流れをつかんで勝った',
  upForm: '力は足りなくても、調子のよさで上位に入った',
  upFlow: '力は足りなくても、上位に入った',
  lackBoth: '力も調子も足りなかった',
  lackPower: 'まだ力が足りない',
  lackForm: '力は足りていた。今日は調子が悪かった',
  badForm: '今日は調子が悪かった',
  lackFlow: '勝てる力はある。今日はレースの流れが向かなかった',
  middle: '力も調子も、まんなかくらいだった',
  formOnly: '調子はよかった。もう少し力がほしい',
} as const;
type FactKey = keyof typeof FACT;

/** 力が足りていた（まんなかより上の）カモが負けた、レースの中のわけ。 */
const CAUSE = {
  trip: '転んだのが響いた',
  slowed: '途中で足が止まったのが響いた',
  late: '出遅れたのが響いた',
  forgot: '作戦を忘れて、ペースに合わなかった',
  tactic: '作戦がペースに合わなかった',
  faded: '最後にばてた',
  walled: '前が壁になって抜け出せなかった',
  unspent: '仕掛けが遅れて届かなかった',
} as const;
type CauseKey = keyof typeof CAUSE;
/** 力が上のほうだったカモの、わけの前につける。 */
const STRONG_HEAD = '力はあった。';

/** 次の一手（D393。「得意な区間のコースへ」と言っても、得意がまだ「？」で決められなかったので、見えたことから1つだけ名指しする）。 */
const TIP = {
  train: '遅かったのは{s}（{n}位）。次は{t}で伸ばそう',
  avoid: '遅かったのは{s}（{n}位）。次は、{s}が短いか、ないコースへ',
  luck: '調子はレースごとに変わる。次は戻るかも',
  keep: '育て方はこのままで。次は勝てるかも',
  accident: 'ハプニングは、どのカモにもときどき起きる。育て方はこのままで',
  forgot: '「自在」なら、作戦を忘れることがない',
  pace: '次は、予想ペースを見て作戦を選ぼう',
  back: '前で飛ばすと、ばてやすい。次は、後ろから行く作戦も',
  front: '後ろから行くと、届かないことがある。次は「先行」も',
} as const;
type TipKey = keyof typeof TIP;
/** 3枚の札の日（版19。D397）の言いかえ（調教と6つの作戦は選ばないので、札とボタンの名前で言う）。 */
export const PLAN_TIPS: Readonly<Record<string, string>> = {
  [TIP.train]: '遅かったのは{s}（{n}位）。力をつけるなら「きたえる」',
  [TIP.avoid]: '遅かったのは{s}（{n}位）。もう一度「きたえる」か、得意なコースへ',
  [TIP.forgot]: '「まんなか」なら、作戦を忘れることがない',
  [TIP.back]: '前で飛ばすと、ばてやすい。次は「後ろから」も',
  [TIP.front]: '後ろから行くと、届かないことがある。次は「前へ」も',
};

/** まとめが調子の悪さなら、調子の話をする。 */
const LUCK_FACTS: ReadonlySet<FactKey> = new Set(['lackForm', 'badForm']);
/** 力が足りないとまとめたとき（調教か、コースの話をする）。 */
const TRAIN_FACTS: ReadonlySet<FactKey> = new Set(['upForm', 'upFlow', 'lackBoth', 'lackPower', 'middle', 'formOnly']);

/** 出うるまとめと、ひとこと（英語があるかを確かめるため）。 */
export const PLACE_FACTS: readonly string[] = [...Object.values(FACT), ...Object.values(CAUSE).flatMap((cause) => [cause, `${STRONG_HEAD}${cause}`])];
export const PLACE_TIPS: readonly string[] = Object.values(TIP);

/** 途中で足が止まる出来事（パンくず・迷子・スリップ・突風）。追い風の突風と、ただの汗は入らない（slowedByEffect）。 */
const SLOWED: ReadonlySet<EffectKind> = new Set(['pan', 'maigo', 'slip', 'gust']);
/** 出遅れの実況（寝ぼけと、くせのない出遅れの両方。絵の出来事には、寝ぼけだけが残る）。 */
const LATE_TALK = '、出遅れた！';
/** 力を使いきれなかったときのふりかえり（staminaReview）に入る言葉。 */
const UNSPENT_TALK = '力が残っ';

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

/** 作戦がペースに合ったか: スローは前が残り、ハイは後ろが届く（D327 の PACE_REVIEW と同じ見立て）。自在はどちらでもない。 */
function tacticLevel(tactic: Tactic, pace: Pace): ReasonLevel {
  if (pace === 'mid') return 'mid';
  if (isFront(tactic)) return pace === 'slow' ? 'good' : 'bad';
  if (isCloser(tactic)) return pace === 'high' ? 'good' : 'bad';
  return 'mid';
}

/** 力で勝ったときの、調子ごとのまとめ。 */
const WIN_BY_POWER: Record<ReasonLevel, FactKey> = { good: 'winBoth', mid: 'winPower', bad: 'winPowerOnly' };

/** 勝ったわけ。 */
function winFact(power: ReasonLevel, form: ReasonLevel, tactic: ReasonLevel): FactKey {
  if (power === 'good') return WIN_BY_POWER[form];
  if (form === 'good') return 'winForm';
  return tactic === 'good' ? 'winTactic' : 'winFlow';
}

/** 力が足りないカモのわけ（上位に入れたら、足りないとだけは言わない）。 */
function weakFact(form: ReasonLevel, place: ReasonLevel): FactKey {
  if (place === 'good') return form === 'good' ? 'upForm' : 'upFlow';
  return form === 'bad' ? 'lackBoth' : 'lackPower';
}

/** 力がまんなかより上のカモの、調子ごとのまとめ（レースの中のわけがないとき）。 */
const LOSE_BY_FORM: Record<'good' | 'mid', Record<ReasonLevel, FactKey>> = {
  good: { good: 'lackFlow', mid: 'lackFlow', bad: 'lackForm' },
  mid: { good: 'formOnly', mid: 'middle', bad: 'badForm' },
};

/** 負けたわけ（力と調子から）。 */
const loseFact = (power: ReasonLevel, form: ReasonLevel, place: ReasonLevel): FactKey => (power === 'bad' ? weakFact(form, place) : LOSE_BY_FORM[power][form]);

/** その出来事で、足が止まったか。 */
const slowedByEffect = (x: RaceResult['effects'][number]): boolean => x.slowed === true || (SLOWED.has(x.kind) && !x.helped);

/** レースの中のわけを、画面で見えた順（転んだ・足が止まった・出遅れた → 作戦 → 最後の直線）に探す。なければ undefined。 */
function findCause(result: ReasonResult, me: number, tactic: ReasonLevel, stamina: string): CauseKey | undefined {
  const mine = result.effects.filter((x) => x.i === me);
  if (mine.some((x) => x.kind === 'trip')) return 'trip';
  if (mine.some((x) => slowedByEffect(x))) return 'slowed';
  if (result.events.some((x) => x.i === me && x.text.includes(LATE_TALK))) return 'late';
  if (tactic === 'bad') return ranInstead(result, me) ? 'forgot' : 'tactic';
  if ((result.spentAt?.[me] ?? -1) >= 0) return 'faded';
  if (!stamina.includes(UNSPENT_TALK)) return undefined;
  return (result.walled?.[me] ?? 0) > 0 ? 'walled' : 'unspent';
}

/** 着順のわけに使う、レースの結果。 */
type ReasonResult = Pick<RaceResult, 'order' | 'pace' | 'effects' | 'events' | 'forgot' | 'forgotAs' | 'staminaLeft' | 'spentAt' | 'walled'> &
  Partial<Pick<RaceResult, 'splits'>>;

/** レースの中のわけごとの、次の一手（最後の直線のわけは、走った作戦の逆のほうをすすめる）。 */
function causeTip(cause: CauseKey, ran: Tactic): TipKey {
  if (cause === 'forgot') return 'forgot';
  if (cause === 'tactic') return 'pace';
  if (cause === 'faded') return isFront(ran) ? 'back' : 'keep';
  if (cause === 'walled' || cause === 'unspent') return isCloser(ran) ? 'front' : 'keep';
  return 'accident';
}

/** いちばん遅かった区間を伸ばす調教。いま鍛えたばかりの区間なら、続けるとあきるので、その区間が短いコースをすすめる。区間のタイムがなければ undefined。 */
function slowestStep(result: ReasonResult, me: number, course: Course, training: Training | null): NextStep | undefined {
  if (!result.splits) return undefined;
  const ranks = sectionRanks({ splits: result.splits }, me, course);
  const section = worstSection(ranks);
  const rank = section ? (ranks[SECTIONS.indexOf(section)] ?? 0) : 0;
  if (!section || rank <= 1) return undefined;
  return { text: training && trainedSection(training) === section ? TIP.avoid : TIP.train, section, rank };
}

/** 自分（出走表の me 番目）の着順のわけ。training は、このレースの前の調教。 */
export function placeReason(
  field: readonly Entrant[],
  result: ReasonResult,
  me: number,
  course: Course,
  weather: Weather,
  training: Training | null = null,
): PlaceReason {
  const total = courseLength(course);
  const size = field.length;
  const power = rankOf(
    field.map((duck) => course.segments.reduce((sum, g) => sum + (duck.ability[g.kind] * g.len) / total, 0)),
    me,
  );
  const form = rankOf(
    field.map((duck) => duck.cond + (duck.swing ?? 0) + (likesWeather(duck.ability, weather) ? WEATHER_SPEED.fav : 0)),
    me,
  );
  const ran = ranInstead(result, me) ?? field[me]?.tactic ?? 'jizai';
  const pace = result.pace ?? 'mid';
  const tactic = tacticLevel(ran, pace);
  const place = result.order.indexOf(me) + 1;
  const stamina = staminaReview(result.staminaLeft?.[me] ?? 0, result.spentAt?.[me] ?? -1, place, (result.walled?.[me] ?? 0) > 0);
  const base = { size, power, form, tactic, ran, pace, stamina };
  if (place === 1) return { ...base, fact: FACT[winFact(power.level, form.level, tactic)] };
  // 力も調子も悪くないのに負けたら、レースの中のわけを探す
  const cause = power.level !== 'bad' && form.level !== 'bad' ? findCause(result, me, tactic, stamina) : undefined;
  if (cause) return { ...base, fact: `${power.level === 'good' ? STRONG_HEAD : ''}${CAUSE[cause]}`, tip: { text: TIP[causeTip(cause, ran)] } };
  const key = loseFact(power.level, form.level, levelOf(place, size));
  if (LUCK_FACTS.has(key)) return { ...base, fact: FACT[key], tip: { text: TIP.luck } };
  return { ...base, fact: FACT[key], tip: (TRAIN_FACTS.has(key) ? slowestStep(result, me, course, training) : undefined) ?? { text: TIP.keep } };
}
