/**
 * 着順のわけ（D392）: 結果の画面で、カモの力・今日の調子・作戦とペースが、出走したカモの中でどうだったかと、まとめの1行を出す。
 * 着順にいちばん効いている「その日の調子」が画面のどこにも出ていなくて、力のあるカモがわけもなく負けたように見えていた。
 */
import { courseLength } from './duckcourse.ts';
import { ranInstead } from './duckmemo.ts';
import {
  isCloser,
  likesWeather,
  staminaReview,
  WEATHER_SPEED,
  type Course,
  type EffectKind,
  type Entrant,
  type Pace,
  type RaceResult,
  type Tactic,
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
  /** 次のレースへのひとこと（なければ空）。 */
  tip: string;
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

/** 次のレースへのひとこと。 */
const TIP = {
  train: '調教で力を伸ばすか、得意な区間のコースへ',
  luck: '調子はレースごとに変わる。次は戻るかも',
  pace: '次は、予想ペースを見て作戦を選ぼう',
} as const;
const TIP_OF: Partial<Record<FactKey, keyof typeof TIP>> = {
  upForm: 'train',
  upFlow: 'train',
  lackBoth: 'train',
  lackPower: 'train',
  middle: 'train',
  formOnly: 'train',
  lackForm: 'luck',
  badForm: 'luck',
};

/** 出うるまとめと、ひとこと（英語があるかを確かめるため）。 */
export const PLACE_FACTS: readonly string[] = [...Object.values(FACT), ...Object.values(CAUSE).flatMap((cause) => [cause, `${STRONG_HEAD}${cause}`])];
export const PLACE_TIPS: readonly string[] = Object.values(TIP);

/** 途中で足が止まる出来事（パンくず・迷子・スリップ・突風）。追い風の突風と、ただの汗は入らない（slowedByEffect）。 */
const SLOWED: ReadonlySet<EffectKind> = new Set(['pan', 'maigo', 'slip', 'gust']);
/** 出遅れの実況（寝ぼけと、くせのない出遅れの両方。絵の出来事には、寝ぼけだけが残る）。 */
const LATE_TALK = '、出遅れた！';
/** 脚を余したときのふりかえり（staminaReview）に入る言葉。 */
const UNSPENT_TALK = '脚を余し';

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
type ReasonResult = Pick<RaceResult, 'order' | 'pace' | 'effects' | 'events' | 'forgot' | 'forgotAs' | 'staminaLeft' | 'spentAt' | 'walled'>;

/** 自分（出走表の me 番目）の着順のわけ。 */
export function placeReason(field: readonly Entrant[], result: ReasonResult, me: number, course: Course, weather: Weather): PlaceReason {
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
  // 力も調子も悪くないのに負けたら、レースの中のわけを探す
  const cause = place > 1 && power.level !== 'bad' && form.level !== 'bad' ? findCause(result, me, tactic, stamina) : undefined;
  if (cause) return { ...base, fact: `${power.level === 'good' ? STRONG_HEAD : ''}${CAUSE[cause]}`, tip: cause === 'tactic' ? TIP.pace : '' };
  const key = place === 1 ? winFact(power.level, form.level, tactic) : loseFact(power.level, form.level, levelOf(place, size));
  const tip = TIP_OF[key];
  return { ...base, fact: FACT[key], tip: tip ? TIP[tip] : '' };
}
