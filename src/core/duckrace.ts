/**
 * カモのレース。陸・水・空の区間がつながったコースを走る（未勝利戦・L は6羽、重賞（G1 もふくむ）は8羽、毎晩21時の KAMO CUP だけ10羽。D126・D150）。
 * - 結果は「出走メンバー＋コース＋天気＋乱数の種」だけで決まる（サーバーは種と出走表を記録し、走る様子は端末で再生する想定）。
 * - 能力（区間の得意不得意・持久力・くせ・得意な天気）は画面に出さない。実況・区間タイム・新聞の印・調教の手ごたえから読み、
 *   引退のときに答え合わせをする（「実は水が得意でした」）。
 * - コースは5種類（区間の順番と長さが違う）、天気は晴れ・雨・風。天気によってハプニングが起きる。
 * - 見た目（1000種類）は強さと関係しない。
 */

import { LEGENDS, OWNER_CORE, OWNER_PREFIX, duckNamesFor } from './ducknames.ts';
import {
  pickTalk,
  TALK_BOXED,
  TALK_CHASE,
  TALK_CHASE_GOOD,
  TALK_ENTER,
  TALK_FADE,
  TALK_GAIN,
  TALK_GOAL,
  TALK_LEAD,
  TALK_PACE,
  TALK_RAIL,
  TALK_SASHI,
  TALK_START,
  TALK_HOP,
  TALK_TRIP,
} from './ducktalk.ts';
import type { Clues } from './duckmemo.ts';

import { weekEvent } from './duckevent.ts';
export type Section = 'run' | 'swim' | 'fly';
export const SECTIONS: readonly Section[] = ['run', 'swim', 'fly'];
export const SECTION_LABEL: Record<Section, string> = { run: '陸', swim: '水', fly: '空' };

export type Weather = 'hare' | 'ame' | 'kaze';
export const WEATHERS: readonly Weather[] = ['hare', 'ame', 'kaze'];
export const WEATHER_LABEL: Record<Weather, string> = { hare: '晴れ', ame: '雨', kaze: '風' };

/** 性格（12種類。1羽に2つ）。レースの走り・実況・調教のひとことに出る。 */
export type Quirk =
  'kuishinbo' | 'nebosuke' | 'oikomi' | 'maigo' | 'majime' | 'makezugirai' | 'ochoshi' | 'sabishigari' | 'medachi' | 'kowagari' | 'nonbiri' | 'kimagure';
export const QUIRKS: readonly Quirk[] = [
  'kuishinbo',
  'nebosuke',
  'oikomi',
  'maigo',
  'majime',
  'makezugirai',
  'ochoshi',
  'sabishigari',
  'medachi',
  'kowagari',
  'nonbiri',
  'kimagure',
];
/** 性格の名前。 */
export const QUIRK_NAME: Record<Quirk, string> = {
  kuishinbo: 'くいしんぼう',
  nebosuke: 'ねぼすけ',
  oikomi: '追いこみ',
  maigo: 'まいご',
  majime: 'まじめ',
  makezugirai: '負けずぎらい',
  ochoshi: 'お調子者',
  sabishigari: '寂しがり',
  medachi: '目立ちたがり',
  kowagari: 'こわがり',
  nonbiri: 'のんびり屋',
  kimagure: '気まぐれ',
};
export const QUIRK_LABEL: Record<Quirk, string> = {
  kuishinbo: 'くいしんぼう（水でパンくずに寄り道する。エサは何でも喜ぶ）',
  nebosuke: 'ねぼすけ（スタートで出遅れる。晴れの日は特に）',
  oikomi: '追いこみ（最後の区間で後ろから伸びる）',
  maigo: 'まいご（空で迷うことがある）',
  majime: 'まじめ（ムラが少ない）',
  makezugirai: '負けずぎらい（抜かれると火がついて伸びる）',
  ochoshi: 'お調子者（先頭だと速いが、後ろだとしょげる）',
  sabishigari: '寂しがり（群れの中だと速いが、ひとりだと元気がない）',
  medachi: '目立ちたがり（観客のいる陸で張り切る）',
  kowagari: 'こわがり（風の日と、空へ飛び立つときに足がすくむ）',
  nonbiri: 'のんびり屋（出だしは遅いが、最後に伸びる）',
  kimagure: '気まぐれ（日によって、ごきげんだったり、むっつりだったり）',
};

/** 性格を持っているか（1羽に2つ）。 */
export function hasTrait(a: Ability, q: Quirk): boolean {
  return a.quirk === q || a.quirk2 === q;
}

/** 作戦（トーナメントで選ぶ）。カモの持久力と性格で、合う作戦が変わる。大逃げ・逃げ・追い込みは決まりの版3から（D234）。 */
export type Tactic = 'oonige' | 'nige' | 'senko' | 'jizai' | 'sashi' | 'oikomi';
/** 版2までの作戦（前の記録の並びのまま）。 */
export const TACTICS: readonly Tactic[] = ['senko', 'sashi', 'jizai'];
/** すべての作戦（前に行く順）。 */
export const ALL_TACTICS: readonly Tactic[] = ['oonige', 'nige', 'senko', 'jizai', 'sashi', 'oikomi'];
/** 前に行く作戦（ペースを速くする。D234）。 */
export const FRONT_TACTICS: readonly Tactic[] = ['oonige', 'nige', 'senko'];
/** 作戦を6つにした決まりの版（D234）。 */
const SIX_TACTICS_RULES = 3;
export const TACTIC_LABEL: Record<Tactic, string> = { oonige: '大逃げ', nige: '逃げ', senko: '先行', jizai: '自在', sashi: '差し', oikomi: '追い込み' };
export const TACTIC_NOTE: Record<Tactic, string> = {
  oonige: 'はじめから全力で大きく離す。だれも追ってこなければ残るが、競られると最後に大きくばてる',
  nige: '先頭に立って逃げる。前に行くカモが多いと競り合って、最後にばてる',
  senko: '前半に飛ばして押し切る。ほかに先行が多いと競り合って、最後にばてる',
  sashi: '前半は控えて、最後に伸びる。先行が多いレースほど届く',
  oikomi: '最後方で待って、最後の直線で一気に伸びる。前に行くカモが多いほど届き、少ないと届かない',
  jizai: '流れに任せる（得も損もない）',
};

/** その日の決まりの版で選べる作戦（D234。版3から6つ）。 */
export function tacticsFor(rules: number): readonly Tactic[] {
  return rules >= SIX_TACTICS_RULES ? ALL_TACTICS : TACTICS;
}

/** CPU の作戦の選ばれやすさ（版3。前に行く作戦が全体の3分の1ほどで、版2の先行の割合と同じ）。 */
const CPU_TACTIC_WEIGHT: Record<Tactic, number> = { oonige: 1, nige: 2, senko: 2, jizai: 5, sashi: 4, oikomi: 3 };
/**
 * 版4（D274。持ち主の「追い込みが有利なようにみえる」）: 前に行く作戦を全体の約23%に下げる（版3は約29%で、前に行くカモが2羽以上のレースが6割。
 * 差し・追い込みが正解のレースばかりになっていた）。前に行くカモが0〜1羽のレース（逃げ・先行が勝ちやすい）が、G1 で約半分になる。
 */
const CPU_TACTIC_WEIGHT_V4: Record<Tactic, number> = { oonige: 1, nige: 2, senko: 2, jizai: 6, sashi: 6, oikomi: 5 };

/** CPU の作戦を、0〜1 の乱数 x から選ぶ（版2までは前の3つから等しく。前の記録の並びのまま）。 */
export function cpuTactic(rules: number, x: number): Tactic {
  if (rules < SIX_TACTICS_RULES) return TACTICS[Math.floor(x * TACTICS.length)]!;
  const weight = rules >= FIELD_BALANCE_RULES ? CPU_TACTIC_WEIGHT_V4 : CPU_TACTIC_WEIGHT;
  const total = ALL_TACTICS.reduce((a, t) => a + weight[t], 0);
  let k = x * total;
  for (const t of ALL_TACTICS) {
    k -= weight[t];
    if (k < 0) return t;
  }
  return 'jizai';
}

/**
 * 版3の作戦を、前の3つの作戦に読みかえる（D245）。版1の計算で走らせるレース（毎時の予想レースなど）と、版2までのレースに入ったときに使う。
 * 大逃げ・逃げは先行、追い込みは差し。
 */
export function legacyTactic(t: Tactic): Tactic {
  return t === 'oonige' || t === 'nige' ? 'senko' : t === 'oikomi' ? 'sashi' : t;
}
/** 版1の計算で走らせるレース（毎時の予想レース・昼と夜の KAMO CUP の組・前の夜の決勝）の決まりの版（作戦は前の3つ）。 */
export const LEGACY_SIM_RULES = 1;

/** 前に行く作戦か（D234）。 */
export const isFront = (t: Tactic | undefined): boolean => t !== undefined && FRONT_TACTICS.includes(t);
/** 後ろで控える作戦か（差し・追い込み）。 */
export const isCloser = (t: Tactic | undefined): boolean => t === 'sashi' || t === 'oikomi';

/** 区間の適性の上限（適性は 1〜10。調教や勝ち上がりで伸びても、ここで止まる）。 */
const APT_MAX = 10;
/** 気質の端の値（-2〜+2）と、段の数（5段階）。 */
const STAT_MAX = 2;
const STAT_LEVELS = 5;

/** 隠れた能力（画面には出さない）。適性は 1〜10。 */
/**
 * 気質（生まれつき。-2〜+2 の5段階、0 は得も損もない）。どれも両端にメリットとデメリットがある。
 * - weight 体重: かるい（空で速い／風にあおられる）↔ おもい（突風と競り合いに強い／空で遅い）
 * - temper 気性: おっとり（最後まで脚が残る・すねにくい／出遅れる）↔ 気が強い（スタートが速い／最後にばてる・すねやすい）
 * - wits 賢さ: 素直（作戦の得は小さいが、まっすぐ走りきる）↔ 賢い（作戦の得が大きく損が小さい・ハプニングを避ける／リードすると手を抜く・スタートで様子を見る）
 * - grit 我慢強さ: せっかち（加速が速い／競り合いで力尽きる）↔ がまん強い（ゴール前の競り合いで粘る／加速が遅い）
 */
/**
 * わざ（遊んでいる途中で覚える、目に見える特技。最大4つ）。レースの出来事で覚え、特定の場面でだけ少し速くなる。
 * 隠れた能力（読む遊び）とは別に、覚えたその場がごほうびになる。引退カードにも載るので、同じ卵でも人ごとに違うカードになる。
 */
export type Waza = 'amekosha' | 'kazeyomi' | 'suashi' | 'dash' | 'serikachi' | 'idaten' | 'mizukaki' | 'tsubasa' | 'oobutai' | 'okiagari';
export const WAZA: readonly Waza[] = ['amekosha', 'kazeyomi', 'suashi', 'dash', 'serikachi', 'idaten', 'mizukaki', 'tsubasa', 'oobutai', 'okiagari'];
export const WAZA_MAX = 4;
export const WAZA_NAME: Record<Waza, string> = {
  amekosha: '雨巧者',
  kazeyomi: '風よみ',
  suashi: 'ラストスパート',
  dash: 'スタートダッシュ',
  serikachi: '競り勝ち',
  idaten: '走り名人',
  mizukaki: '水かき名人',
  tsubasa: '翼名人',
  oobutai: '大舞台',
  okiagari: 'おきあがり',
};
/** わざの「覚え方 → 効き目」。 */
export const WAZA_NOTE: Record<Waza, string> = {
  amekosha: '雨のレースで3着以内 → 雨の日に速い',
  kazeyomi: '風のレースで3着以内 → 風の日に速く、突風を味方にする',
  suashi: '最後の区間がいちばん速かった → 最後の区間で伸びる',
  dash: '最初の区間がいちばん速かった → 出だしが速い',
  serikachi: '0.4秒差以内で1着 → ゴール前の競り合いで粘る',
  idaten: '走りこみのコツ → 陸で少し速い',
  mizukaki: '泳ぎこみのコツ → 水で少し速い',
  tsubasa: '飛びこみのコツ → 空で少し速い',
  oobutai: 'G1 に出た → G1 で少し速い',
  okiagari: '大負けの次に2着以内 → 前のレースで負けていると速い',
};

/**
 * くせ（赤。D113・D115。持ち主の「くせは最初からでいい。くせがあるカモは、その分能力が高い」）。青はわざ。
 * 生まれつき（卵で決まる。今週の卵なら全員おなじ）。0〜2つ。くせ1つにつき、得意な区間（2つめは2番目に得意な区間）が +1。
 * レースでは場面ごとに少し遅い。でたらめにレースを選ぶと、くせの損と能力の得はだいたい同じ。くせが出る場面を避けられれば得をする（読みの腕）。
 * 消えない（レースで増えも減りもしない）。
 */
export type Kuse = 'deokure' | 'batekuse' | 'amegirai' | 'kiokure' | 'yosomi';
export const KUSE: readonly Kuse[] = ['deokure', 'batekuse', 'amegirai', 'kiokure', 'yosomi'];
export const KUSE_NAME: Record<Kuse, string> = { deokure: '出遅れぐせ', batekuse: 'ばてぐせ', amegirai: '雨ぎらい', kiokure: '気おくれ', yosomi: 'よそ見ぐせ' };
/** くせの効き目。 */
export const KUSE_NOTE: Record<Kuse, string> = {
  deokure: '出だしが遅い',
  batekuse: '最後の区間で遅い',
  amegirai: '雨の日に遅い（晴れと風なら関係ない）',
  kiokure: 'ほかのカモに並ばれると縮こまる',
  yosomi: 'ときどきよそ見をして遅れる',
};
/** くせの効き目の説明（版3の出遅れぐせは、直り方も。D236）。 */
export function kuseNote(k: Kuse, rules: number): string {
  if (k === 'deokure' && rules >= DEOKURE_FIX_RULES) return '出だしが遅い（はじめて勝つか、ふれあう調教で直る）';
  // 版5（D277）: 直り方の手がかり（答えそのものは書かない）
  return rules >= FOOD_LIKE_RULES ? `${KUSE_NOTE[k]}（${KUSE_CURE_HINT[k]}）` : KUSE_NOTE[k];
}
/** 版5のくせの直り方の手がかり（D277）。 */
const KUSE_CURE_HINT: Record<Kuse, string> = {
  deokure: 'はじめて勝つか、ふれあう調教で直る',
  batekuse: '体をしっかりさせるエサで走りこむと、直るかも',
  amegirai: '雨の日に体をあたためて走ると、直るかも',
  kiokure: '根性のつくエサで上位に入ると、直るかも',
  yosomi: '頭を冷やすエサで、ゆっくり休むと直るかも',
};
/** くせの効き目の強さ（1 tick あたりの速さを引く。くせごとの倍率はレースの中に）。scripts で、能力の +1 とだいたい同じになるように合わせた（D122 で卵が一羽ずつになり、くせ0・1・2 の G1 がそろうよう 0.1 → 0.13）。 */
export const KUSE_HIT = 0.13;
/** くせ1つで上がる能力。 */
export const KUSE_BONUS = 1;

/** 生まれつきのくせの数の割合（くじの値がこれ未満なら。なし45%・1つまで85%＝1つ40%、残り15%が2つ）。 */
const KUSE_ODDS = { none: 0.45, upToOne: 0.85 } as const;

/** 生まれつきのくせ（卵の種で決まる。なし45%・1つ40%・2つ15%）。 */
export function eggKuse(seed: string): Kuse[] {
  const r = rng(hashSeed(`kuse:${seed}`));
  const x = r();
  const n = x < KUSE_ODDS.none ? 0 : x < KUSE_ODDS.upToOne ? 1 : 2;
  const pool = [...KUSE];
  const out: Kuse[] = [];
  while (out.length < n) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]!);
  return out;
}

/**
 * くせと得意が食い違わない（D259。仮想ユーザーのレビューの「雨ぎらいなのに、得意な天気が雨で、雨巧者」）。この日の卵から:
 * 雨が得意なカモには雨ぎらいをつけない・雨ぎらいのカモは雨巧者を覚えない。前の日の卵は、走った記録を同じに再現するため前のまま。
 */
export const KUSE_FIT_FROM = '2026-11-23';

/** 生まれつきのくせから、得意と食い違うものを外す（KUSE_FIT_FROM の日の卵から）。 */
function fitKuse(date: string, kuse: Kuse[], a: Ability): Kuse[] {
  if (date < KUSE_FIT_FROM) return kuse;
  return kuse.filter((k) => !(k === 'amegirai' && a.weather === 'ame'));
}

/** くせの分だけ能力を上げる（1つめは得意な区間、2つめは2番目に得意な区間を +1。10まで）。 */
export function withKuseBonus(a: Ability, kuse: readonly Kuse[]): Ability {
  const order = SECTIONS.toSorted((x, y) => a[y] - a[x]);
  const out = { ...a };
  kuse.forEach((_, k) => {
    const sec = order[Math.min(k, order.length - 1)]!;
    out[sec] = Math.min(APT_MAX, out[sec] + KUSE_BONUS);
  });
  return out;
}

/** わざを覚えるのに要るコツの数。 */
export const KOTSU_NEED = 2;
/** 調教ごとに、コツがつかめるわざ。 */
export const KOTSU_BY_TRAINING: Record<Training, readonly Waza[]> = {
  run: ['idaten', 'dash', 'suashi'],
  swim: ['mizukaki', 'amekosha'],
  fly: ['tsubasa', 'kazeyomi'],
  rest: ['serikachi', 'okiagari', 'oobutai'],
  fureai: [],
};

/** 調教でコツがつかめる確率（手ごたえ ◎・○・△ と、ひと休み）。 */
const KOTSU_CHANCE = { great: 0.8, good: 0.55, poor: 0.3, rest: 0.4 } as const;

/**
 * 調教でつかむコツ（つかめなければ null）。手ごたえが ◎ だと8割、○ だと5割半、△ だと3割、ひと休みは4割。
 * まだ覚えていないわざから選び、つかみかけのコツがあればそれを先に。わざが4つそろっていれば、つかまない。
 */
export function kotsuFrom(c: Career, t: Training, mark: '◎' | '○' | '△', seed: number): Waza | null {
  const have = new Set(c.waza ?? []);
  if (have.size >= WAZA_MAX) return null;
  const r = rng(seed ^ SEED_SALT.kotsu);
  const p = t === 'rest' ? KOTSU_CHANCE.rest : mark === '◎' ? KOTSU_CHANCE.great : mark === '○' ? KOTSU_CHANCE.good : KOTSU_CHANCE.poor;
  if (r() >= p) return null;
  const cand = KOTSU_BY_TRAINING[t].filter((w) => !have.has(w));
  // つかみかけのコツがあれば、そちらを先に（同じ調教を続けると、わざになる）
  const started = cand.filter((w) => (c.kotsu?.[w] ?? 0) > 0);
  const pool = started.length ? started : cand;
  return pool.length ? pool[Math.floor(r() * pool.length)]! : null;
}

export type Stat = 'weight' | 'temper' | 'wits' | 'grit';
export const STATS: readonly Stat[] = ['weight', 'temper', 'wits', 'grit'];
export const STAT_NAME: Record<Stat, string> = { weight: '体重', temper: '気性', wits: '賢さ', grit: '我慢強さ' };
/** 気質の両端の呼び名（-2 の側, +2 の側）。 */
export const STAT_ENDS: Record<Stat, [string, string]> = {
  weight: ['かるい', 'おもい'],
  temper: ['おっとり', '気が強い'],
  wits: ['素直', '賢い'],
  grit: ['せっかち', 'がまん強い'],
};
/** 気質の値（記録されていない古いカモは 0）。 */
export function statOf(a: Ability, s: Stat): number {
  return a[s] ?? 0;
}

export interface Ability {
  /** 気質（-2〜+2。STATS を参照）。 */
  weight?: number;
  temper?: number;
  wits?: number;
  grit?: number;
  run: number;
  swim: number;
  fly: number;
  /** 最後の区間のばてにくさ（1〜10）。 */
  stamina: number;
  /** 性格（1つ目）。 */
  quirk: Quirk;
  /** 性格（2つ目）。 */
  quirk2?: Quirk;
  /** 得意な天気（その天気だと少し速い）。 */
  weather: Weather;
  /** 好物のエサ（得意な区間と結びつくのは6割。答えそのものにはしない）。省略時は得意な区間のエサ。版5はとくべつなエサのこともある（D277）。 */
  fav?: Food;
  /** きらいなエサ（版5から。D277。食べるとやる気が下がる。くいしんぼうにはない）。 */
  dislike?: Food;
}

/** 戦績（D239）: 何戦何勝と、主な勝ち（いちばん上の格で勝ったレース）。 */
export interface DuckRecord {
  runs: number;
  wins: number;
  main: { stage: Stage; title?: number } | null;
  /** 近走（D253）: 最近の RECENT_RUNS 戦の着順（新しい順）。古いゴーストにはない。 */
  recent?: number[];
}
/** 近走に出す戦の数。 */
export const RECENT_RUNS = 3;

export interface Entrant {
  /** 宿敵のカモ（自動マッチングで、あなたがいちばん負けている人のカモ）。 */
  nemesis?: boolean;
  /** 出走表に出す戦績（D240。版3から）。 */
  record?: DuckRecord;
  /** リスナー参戦（D243）の札: リスナーのカモ・配信者のカモ。 */
  listener?: boolean;
  streamer?: boolean;
  /** 覚えているわざ。 */
  waza?: Waza[];
  /** ついている悪いくせ（D113）。 */
  kuse?: Kuse[];
  name: string;
  /** 枠番（1〜6）。 */
  lane: number;
  ability: Ability;
  /** その日の調子（-0.06〜+0.10。ゴーストに残す・出走前の表情の手がかりにする）。 */
  cond: number;
  /**
   * そのレースだけの調子のぶれ（D273・D275。決まりの版4から）。レースの計算にだけ足し、cond には混ぜない（ゴーストに残すと、ぶれのよかった回のカモがずっと強いままになっていた）。
   */
  swing?: number;
  /** 見た目の番号（0〜999）。 */
  look: number;
  isPlayer?: boolean;
  /** 作戦（省略は自在）。 */
  tactic?: Tactic;
  /** 持ち主（ほかの人のカモの記録＝ゴースト。試作では架空）。 */
  owner?: string;
  /** 対戦のハンデの段（未勝利 0・L 1・重賞 2・G1 3・G1 優勝 4。D154）。 */
  hcap?: number;
  /** スタートの位置を、何 m 後ろにするか（対戦のハンデ。D154）。 */
  back?: number;
}

/** コースの区間。 */
export interface Segment {
  kind: Section;
  len: number;
}

export interface Course {
  id: string;
  name: string;
  /** ひとことの説明（出走表に出す）。 */
  note: string;
  segments: Segment[];
}

/** フリーレーン（D156）: 1 tick に横へ動ける幅（レーン1つ分を 1 として）。 */
export const LAT_SPEED = 0.06;
/** フリーレーン: 内へ入れるのは、内の前後この距離（m）にカモがいないとき（先行は少し強引）。 */
export const LAT_IN_GAP = 5;
export const LAT_IN_GAP_SENKO = 3;

/**
 * コースの状態（D161）。前の晩の天気で、その日の昼のレースのコースが変わる（全員おなじ）。
 * 良はふつう。やや重・重は、陸がぬかるんで遅く（重いカモほど沈む）、水は増水して速い。夜のレース（KAMO CUP）と対戦は、整えたコースで良。
 */
export type Going = 'ryo' | 'yayaomo' | 'omo';
export const GOING_LABEL: Record<Going, string> = { ryo: '良', yayaomo: 'やや重', omo: '重' };
export const GOING_NOTE: Record<Going, string> = { ryo: 'ふつうのコース', yayaomo: '陸が少しぬかるみ、水は少し増水', omo: '陸がぬかるみ、水は増水' };

/** その晩の KAMO CUP の天気（src/core/duckcup.ts の cupOption と同じ引き方）。 */
export function nightWeather(date: string): Weather {
  const r = rng(hashSeed(`cup:${date}`));
  r();
  return WEATHERS[Math.floor(r() * WEATHERS.length)]!;
}

/** 1日の長さ（ミリ秒）。 */
const DAY_MS = 86400e3;
/** 日付の文字列（YYYY-MM-DD）の長さ。 */
const DATE_LEN = 10;
/** コースの状態の確率（前の晩が雨なら重になる割合（残りはやや重）、風ならやや重になる割合（残りは良））。 */
const GOING_CHANCE = { omoAfterAme: 0.6, yayaomoAfterKaze: 0.25 } as const;

/** その日のコースの状態（前の晩が雨なら重かやや重、風ならときどきやや重、晴れなら良）。 */
export function goingOf(date: string): Going {
  const prev = new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, DATE_LEN);
  const w = nightWeather(prev);
  const h = rng(hashSeed(`going:${date}`))();
  if (w === 'ame') return h < GOING_CHANCE.omoAfterAme ? 'omo' : 'yayaomo';
  if (w === 'kaze') return h < GOING_CHANCE.yayaomoAfterKaze ? 'yayaomo' : 'ryo';
  return 'ryo';
}

/** 全長（どのコースも同じ。テンポを保つため）。 */
export const RACE_LEN = 300;
/** 1秒あたりの tick 数（再生と区間タイムの表示）。 */
export const TICKS_PER_SEC = 16;

export const COURSES: readonly Course[] = [
  {
    id: 'ike',
    name: '公園の池コース',
    note: '陸・水・空が同じ長さ',
    segments: [
      { kind: 'run', len: 100 },
      { kind: 'swim', len: 100 },
      { kind: 'fly', len: 100 },
    ],
  },
  {
    id: 'yosui',
    name: '田んぼの用水路コース',
    note: '水が長い',
    segments: [
      { kind: 'run', len: 60 },
      { kind: 'swim', len: 180 },
      { kind: 'fly', len: 60 },
    ],
  },
  {
    id: 'kawa',
    name: '川下りコース',
    note: '水から始まる',
    segments: [
      { kind: 'swim', len: 150 },
      { kind: 'run', len: 70 },
      { kind: 'fly', len: 80 },
    ],
  },
  {
    id: 'okujo',
    name: '屋上から飛び立つコース',
    note: '空から始まる',
    segments: [
      { kind: 'fly', len: 140 },
      { kind: 'swim', len: 90 },
      { kind: 'run', len: 70 },
    ],
  },
  {
    id: 'saka',
    name: '坂の町コース',
    note: '陸が長い',
    segments: [
      { kind: 'run', len: 170 },
      { kind: 'fly', len: 70 },
      { kind: 'swim', len: 60 },
    ],
  },
];

/**
 * 版3（2026-11-23 の卵）から増えるコース（D216。持ち主の「空がないコースがあってもいい。オール水とかも」）。
 * 区間が1つだけのコース・2つだけのコース・交互のコース。全長はどれも RACE_LEN。
 */
export const EXTRA_COURSES: readonly Course[] = [
  { id: 'oike', name: '大池わたりコース', note: '水だけ', segments: [{ kind: 'swim', len: 300 }] },
  { id: 'harappa', name: '原っぱかけっこコース', note: '陸だけ', segments: [{ kind: 'run', len: 300 }] },
  { id: 'oozora', name: '大空わたりコース', note: '空だけ', segments: [{ kind: 'fly', len: 300 }] },
  {
    id: 'kawabe',
    name: '川べりコース',
    note: '空がない（陸と水）',
    segments: [
      { kind: 'run', len: 150 },
      { kind: 'swim', len: 150 },
    ],
  },
  {
    id: 'numa',
    name: '沼地コース',
    note: '陸と水が交互',
    segments: [
      { kind: 'run', len: 75 },
      { kind: 'swim', len: 75 },
      { kind: 'run', len: 75 },
      { kind: 'swim', len: 75 },
    ],
  },
  {
    id: 'oka',
    name: '丘の上コース',
    note: '水がない（陸と空）',
    segments: [
      { kind: 'run', len: 160 },
      { kind: 'fly', len: 140 },
    ],
  },
  {
    id: 'mizuumi',
    name: '湖と空コース',
    note: '陸がない（水と空）',
    segments: [
      { kind: 'swim', len: 140 },
      { kind: 'fly', len: 160 },
    ],
  },
];
/** ぜんぶのコース（id から探すとき。古い記録も新しい記録も）。 */
export const ALL_COURSES: readonly Course[] = [...COURSES, ...EXTRA_COURSES];

/** コースの全長（m。区間の長さの合計。D293）。 */
export function courseLen(course: Course): number {
  return course.segments.reduce((a, s) => a + s.len, 0);
}

/** 同じ形（区間の順と割合）のまま、全長を len m にしたコース（名前の番号は「元の番号-長さ」。D293）。 */
function scaleCourse(c: Course, len: number): Course {
  const base = courseLen(c);
  let used = 0;
  const segments = c.segments.map((s, k) => {
    const l = k === c.segments.length - 1 ? len - used : Math.round((s.len * len) / base);
    used += l;
    return { ...s, len: l };
  });
  return { ...c, id: `${c.id}-${len}`, segments };
}

/** コースによって距離が変わる決まりの版（D293。持ち主の「コースによって距離が変わるようにするべき。距離を書いててもいい」）。 */
const VARIED_LEN_RULES = 5;
/** 版5のコースの全長（m）。短い・ふつう・やや長い・長い。 */
const VARIED_LEN = { short: 240, base: 300, mid: 360, long: 420 } as const;
/** コースの並びの順に、この順でくり返す。 */
const VARIED_LENS = [VARIED_LEN.base, VARIED_LEN.mid, VARIED_LEN.long, VARIED_LEN.short];

/** 版5のコース（いまのコースと同じ形で、全長が 240〜420m）。 */
export const VARIED_COURSES: readonly Course[] = ALL_COURSES.map((c, k) => scaleCourse(c, VARIED_LENS[k % VARIED_LENS.length]!));

/** コースを名前の番号で引く（前のコースと、版5の距離のちがうコース。D293）。 */
export function courseById(id: string): Course | undefined {
  return ALL_COURSES.find((c) => c.id === id) ?? VARIED_COURSES.find((c) => c.id === id);
}
/** 増えたコースが出る決まりの版（D216）。 */
const MORE_COURSES_RULES = 3;
/** その日（卵の日）のレース表に出るコース（版3から増える。版2までは前の5コースのまま、今日までの記録の再現が変わらない）。 */
export function coursesFor(date: string): readonly Course[] {
  if (rulesFor(date) >= VARIED_LEN_RULES) return VARIED_COURSES;
  return rulesFor(date) >= MORE_COURSES_RULES ? ALL_COURSES : COURSES;
}

/** コースの区間の順（D255。初めて出てくる順。同じ区間が何度出ても1つ）。着順と区間タイムの表の列に使う。 */
export function sectionOrder(course: Course): Section[] {
  const out: Section[] = [];
  for (const g of course.segments) if (!out.includes(g.kind)) out.push(g.kind);
  return out;
}

/** コースの、ある位置の区間。 */
export function kindAt(course: Course, pos: number): Section {
  let x = 0;
  for (const s of course.segments) {
    x += s.len;
    if (pos < x) return s.kind;
  }
  return course.segments[course.segments.length - 1]!.kind;
}

/** 区間の境目の位置（スタートからの距離）。 */
export function boundaries(course: Course): number[] {
  const out: number[] = [];
  let x = 0;
  for (const s of course.segments) {
    x += s.len;
    out.push(x);
  }
  return out;
}

export interface RaceEvent {
  tick: number;
  who: 'kuma' | 'kitsune';
  text: string;
  /** 誰の話か（出走表の添字）と、どの性格が見えたか（読みメモに使う）。 */
  i?: number;
  trait?: Quirk;
  /** どの気質が、どちらの端に見えたか（-1 は左の端、+1 は右の端）。 */
  stat?: Stat;
  dir?: 1 | -1;
  /** ハプニングの実況なら、何がおきたか（画面で、実況の行に絵を出す。D198）。 */
  hap?: Happening;
}

export type EffectKind = 'zzz' | 'pan' | 'maigo' | 'slip' | 'gust' | 'fire' | 'sweat' | 'note' | 'trip' | 'hop';
/** 実況のハプニングの種類（出走の寝ぼけ・パンくず・迷子・ためらい・スリップ・突風・火がつく・障害物で転ぶ）。 */
export type Happening = 'zzz' | 'pan' | 'maigo' | 'sweat' | 'slip' | 'gust' | 'fire' | 'trip';

/** コースの障害物（D198。陸は石、水は流木）。pos は m、lat は横の位置（レーン1つ分を 1。0 がラチ沿い）。 */
export interface Obstacle {
  kind: 'ishi' | 'ryuboku';
  pos: number;
  lat: number;
}

export interface RaceResult {
  /** 毎 tick の位置（record のときだけ）。[tick][出走表の順] */
  track: number[][];
  /** 毎 tick の横の位置（フリーレーン。0 がラチ沿い、頭数-1 がいちばん外。record のときだけ。D156）。[tick][出走表の順] */
  lat: number[][];
  /** 着順（出走表の添字）。 */
  order: number[];
  /** ゴールした tick（小数）。 */
  finish: number[];
  /** 区間の種類ごとのタイム（秒）。[出走表の順][陸, 水, 空]（コースにない区間は 0） */
  splits: number[][];
  /**
   * 表に出す区間タイム（秒。D276）。並びは splits と同じ。境目を通った時刻（スタートからの通算）を 0.1 秒で四捨五入してから差をとるので、
   * 足すとゴールの時刻に合い、合計は着順どおりに並ぶ（splits は区間ごとに四捨五入していて、合計に誤差がたまる。読みメモの手がかりは前のまま splits で）。
   */
  table: number[][];
  events: RaceEvent[];
  /** くせ・天気の出来事（絵で見せる）。from〜to は tick。 */
  effects: { i: number; kind: EffectKind; from: number; to: number }[];
  /** コースの障害物（決まりの版2の育成レースだけ。ほかは空）。 */
  obstacles: Obstacle[];
  /** コースの全長（m。D293。版4まではいつも RACE_LEN）。 */
  len?: number;
  /** 作戦を忘れて自在で走ったカモ（出走表の添字。決まりの版3から。D231）。 */
  forgot?: number[];
  /** このレースのペース（版8から。D327）。 */
  pace?: Pace;
  /** ゴールのときのスタミナの残り（0〜1。版8から。D327）。[出走表の順] */
  staminaLeft?: number[];
  /** スタミナを使いきった tick（使いきらなければ -1。版8から。D327）。[出走表の順] */
  spentAt?: number[];
  /** 直線で前が壁になって、抜け出せなかった tick の数（版8から。D327）。[出走表の順] */
  walled?: number[];
}

/**
 * かき混ぜの定数（ハッシュと乱数。値に意味はなく、変えると結果がすべて変わる）。
 * - MULBERRY32: 乱数 mulberry32 の足す数・シフトの幅・or する数と、0〜1 にする割る数（2^32）
 * - FNV1A: 文字列のハッシュ FNV-1a（32ビット）の初めの値とかける素数
 * - SEED_SALT: 同じ種から別の並びの乱数を作るために xor する数（使う場所ごと）
 * - SEX_HASH: 見た目の番号から性別を決めるかけ算（黄金比の数）と、いちばん上のビットの位置
 */
const MULBERRY32 = { inc: 0x6d2b79f5, shift1: 15, shift2: 7, or2: 61, shift3: 14, range: 4294967296 } as const;
const FNV1A = { offset: 0x811c9dc5, prime: 0x01000193 } as const;
const SEED_SALT = {
  kotsu: 0x3c6ef372,
  traitHint: 0x27d4eb2d,
  fieldName: 0x5bd1e995,
  fieldExtra: 0x2545f491,
  finalOwner: 0x1b873593,
  traitChoices: 0x6c8e9cf5,
  obstacle: 0x7f4a7c15,
  tacticWits: 0x2f6b1d93,
  gateSlip: 0x5d2b7a13,
  fieldRecord: 0x3a91c5e7,
  daySwing: 0x4f1bbcdd,
  zoneEvent: 0x6a09e667,
} as const;
const SEX_HASH = { mul: 0x9e3779b1, topBit: 31 } as const;

/** 乱数（mulberry32）。同じ種なら同じ並び。 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + MULBERRY32.inc) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> MULBERRY32.shift1), t | 1);
    t ^= t + Math.imul(t ^ (t >>> MULBERRY32.shift2), t | MULBERRY32.or2);
    return ((t ^ (t >>> MULBERRY32.shift3)) >>> 0) / MULBERRY32.range;
  };
}

/** 文字列から種を作る（FNV-1a）。 */
export function hashSeed(s: string): number {
  let h: number = FNV1A.offset;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, FNV1A.prime);
  }
  return h >>> 0;
}

/** CPU の相手の区間の適性の合計（base ＋ level×perLevel ＋ 0〜spread-1 のでたらめ）。 */
const CPU_APT = { base: 12, perLevel: 5, spread: 4 } as const;
/** CPU の相手の区間の重みの下限（卵は EGG_FLOOR）。 */
const CPU_FLOOR = 0.2;
/**
 * 決まりの版4（D273）の CPU: 区間の適性の合計のでたらめの幅（spread）をせまく、重みの下限（floor）を上げて、陸・水・空の片寄りをおさえる。
 * 上限（10）をこえた分は、ほかの区間に回す（削ると、かえって弱いカモになって幅が広がっていた）。同じクラスの強さがそろう。
 */
const CPU_APT_V4 = { floor: 0.6 } as const;
/**
 * 版4の CPU の区間の適性の合計の平均（クラスの強さ。版3の CPU の平均にそろえる。版3は上限で削られた分だけ平均が下がっていた）。
 * 合計は、この平均の切り捨てか切り上げのどちらか（平均がちょうどになる割合で）。クラスごと。
 */
const CPU_SUM_V4: Record<Exclude<Stage, 'retired'>, number> = { maiden: 17.0, yosen: 19.9, junkessho: 20.4, g2: 21.55, kessho: 23.75 };
/** CPU の強さをそろえ、その日の調子のぶれを大きくする決まりの版（D273）。 */
export const FIELD_BALANCE_RULES = 4;
/**
 * その日の調子のぶれ（D273。決まりの版4から）: 出走表の全員の調子に、レースごとに足す乱れの大きさ（3つの乱数の和で山なりに。±DAY_SWING×3 まで）。
 * 能力の差がそのまま着順になりすぎていた（いちばん人気の勝率 68%）のを、46〜53% くらいに。出走前の表情は、この調子を手がかりにする。
 */
const DAY_SWING = 0.1;
/** 3つの乱数の和の真ん中（0〜3 の真ん中）。 */
const SWING_CENTER = 1.5;
/** 卵の持久力（base ＋ 0〜spread-1 のでたらめ）。 */
const EGG_STAMINA = { base: 5, spread: 2 } as const;
/** CPU の相手の持久力（base ＋ 0〜spread-1 のでたらめ ＋ level×perLevel を丸めたもの。1〜10）。 */
const CPU_STAMINA = { base: 3, spread: 5, perLevel: 2 } as const;
/** 好物が得意な区間のエサになる割合（残りはほかの2つのどちらか）。 */
const FAV_MATCH = 0.6;

/** CPU の区間の適性の合計（roll は 0〜1 の乱数。版4は平均 v4Mean の切り捨てか切り上げ、版3までは base ＋ level×perLevel ＋ でたらめ）。 */
function cpuSum(roll: number, level: number, v4Mean: number | undefined): number {
  if (v4Mean === undefined) return CPU_APT.base + level * CPU_APT.perLevel + Math.floor(roll * CPU_APT.spread);
  return Math.floor(v4Mean) + (roll < v4Mean - Math.floor(v4Mean) ? 1 : 0);
}

/**
 * 能力を作る。
 * @param level 0 = 弱い相手、1 = 強い相手
 * @param fixedSum 区間の適性の合計（卵は一定にして、当たり外れの日をつくりすぎない）
 * @param leans 寄せる区間（血統。親の得意な区間ごとに重みを PARENT_LEAN だけ足す。D128）
 * @param balanced 決まりの版4の CPU（D273。強さの幅と片寄りをおさえる）
 */
export function makeAbility(r: () => number, level: number, fixedSum?: number, leans: readonly Section[] = [], balanced = false): Ability {
  // クラスは、強さ（OPPONENT_LEVEL）から引く
  const cls = balanced ? (Object.keys(OPPONENT_LEVEL) as (keyof typeof OPPONENT_LEVEL)[]).find((k) => OPPONENT_LEVEL[k] === level) : undefined;
  const v4Mean = cls ? CPU_SUM_V4[cls] : undefined;
  // 合計のでたらめは、卵（fixedSum）では引かない（乱数の並びを前のままに）
  const sum = fixedSum ?? cpuSum(r(), level, v4Mean);
  const floor = fixedSum ? EGG_FLOOR : balanced ? CPU_APT_V4.floor : CPU_FLOOR;
  const w = [r() + floor, r() + floor, r() + floor];
  for (const s of leans) w[(['run', 'swim', 'fly'] as const).indexOf(s)]! += PARENT_LEAN;
  const ws = w[0]! + w[1]! + w[2]!;
  // 卵（合計を決めたとき）は、端数を大きい順に配って合計をちょうど sum にする（四捨五入だと ±1 ずれて、強さの合計がそろわなかった。D128）
  // 版4の CPU（D273）も、合計をちょうどにして上限をこえた分をほかへ回す
  const apt =
    fixedSum || balanced
      ? exactSplit(
          w.map((x) => (x / ws) * sum),
          Math.round(sum),
        )
      : w.map((x) => Math.max(1, Math.min(APT_MAX, Math.round((x / ws) * sum))));
  return {
    run: apt[0]!,
    swim: apt[1]!,
    fly: apt[2]!,
    stamina: fixedSum
      ? EGG_STAMINA.base + Math.floor(r() * EGG_STAMINA.spread)
      : Math.max(1, Math.min(APT_MAX, CPU_STAMINA.base + Math.floor(r() * CPU_STAMINA.spread) + Math.round(level * CPU_STAMINA.perLevel))),
    ...pickTraits(r),
    weather: WEATHERS[Math.floor(r() * WEATHERS.length)]!,
    fav: pickFav(r, apt),
    // 気質は最後に引く（前からある能力の値は変えない）
    weight: Math.floor(r() * STAT_LEVELS) - STAT_MAX,
    temper: Math.floor(r() * STAT_LEVELS) - STAT_MAX,
    wits: Math.floor(r() * STAT_LEVELS) - STAT_MAX,
    grit: Math.floor(r() * STAT_LEVELS) - STAT_MAX,
  };
}

/** 端数を配るくりかえしの上限（区間1つあたりの回数。止まらなくならないための安全柵）。 */
const SPLIT_LOOP_PER = 10;

/** 合計がちょうど sum になるように整数に分ける（切り捨てて、端数の大きい順に1ずつ足す。1〜10 におさめる）。 */
function exactSplit(raw: readonly number[], sum: number): number[] {
  const out = raw.map((x) => Math.max(1, Math.min(APT_MAX, Math.floor(x))));
  const order = raw.map((x, i) => ({ i, f: x - Math.floor(x) })).sort((p, q) => q.f - p.f || p.i - q.i);
  let left = sum - out.reduce((a, b) => a + b, 0);
  for (let k = 0; left > 0 && k < order.length * SPLIT_LOOP_PER; k++) {
    const i = order[k % order.length]!.i;
    if (out[i]! < APT_MAX) {
      out[i]!++;
      left--;
    }
  }
  for (let k = 0; left < 0 && k < order.length * SPLIT_LOOP_PER; k++) {
    const i = order[order.length - 1 - (k % order.length)]!.i;
    if (out[i]! > 1) {
      out[i]!--;
      left++;
    }
  }
  return out;
}

/** 性格を2つ選ぶ（同じものは選ばない）。 */
function pickTraits(r: () => number): { quirk: Quirk; quirk2: Quirk } {
  const q1 = QUIRKS[Math.floor(r() * QUIRKS.length)]!;
  const rest = QUIRKS.filter((q) => q !== q1);
  return { quirk: q1, quirk2: rest[Math.floor(r() * rest.length)]! };
}

/** 好物を決める（6割は得意な区間のエサ、4割はほかの2つのどちらか）。 */
function pickFav(r: () => number, apt: number[]): BaseFood {
  const best = (['run', 'swim', 'fly'] as const)[apt.indexOf(Math.max(...apt))]!;
  const match = BASE_FOODS.find((f) => FOOD_SECTION[f] === best)!;
  if (r() < FAV_MATCH) return match;
  const others = BASE_FOODS.filter((f) => f !== match);
  return others[Math.floor(r() * others.length)]!;
}

/**
 * 卵の区間の重みの下限（D122）。卵が一羽ずつになったので、とがった卵（例 9・3・3）が苦手な区間で大きく遅れて損をしないように 0.2 → 0.6。
 * 区間の差が6以上の卵は 28% → 1%、平らな卵ととがった卵の G1 の差は 12 ポイント → 4 ポイントほど（scripts/duck-skill.ts）。CPU の相手は 0.2 のまま。
 */
export const EGG_FLOOR = 0.6;

/** 卵の区間の適性の合計。 */
export const EGG_SUM = 15;

/**
 * 今週の卵から生まれたあなたのカモの能力（D122。持ち主の「卵の能力は個体差を持たせたほうがいい」「今週の卵を合わせる必要はない」）。
 * 一羽ずつちがう（種は「週＋プレイヤーの鍵」なので、サーバーは同じカモを再現できる）。区間の適性の合計（EGG_SUM）は全員おなじなので、強さの総量はそろう。
 * 全員でそろえるのはレース表（コース・天気・レース名・G2。D116）だけ。先に遊んだ人の話を聞いても、自分のカモの答えは分からない。
 */
export function weekAbility(date: string, playerKey: string, lineage?: Lineage): Ability {
  // 血統（D128）: 親の得意な区間に寄りやすく、得意な天気は PARENT_WEATHER の割合で親と同じ（母がいれば母、いなければ父）。強さの合計は同じ
  const parents = [lineage?.sire, lineage?.dam].filter((p): p is Parent => !!p);
  const a = makeAbility(
    rng(hashSeed(`egg:${date}:${playerKey}`)),
    0,
    EGG_SUM,
    parents.flatMap((p) => (p.best ? [p.best] : [])),
  );
  const wp = lineage?.dam ?? lineage?.sire;
  if (wp?.weather && rng(hashSeed(`egg-weather:${date}:${playerKey}`))() < PARENT_WEATHER) return { ...a, weather: wp.weather };
  return a;
}

/**
 * 血統（D128。持ち主の「スターホースにあって、このゲームにないもの」から）。親は自分が育てた今週の卵のカモ（引退したもの）。父はオス、母はメス。
 * 受け継ぐのは得意の寄りだけ（能力の合計は全員おなじ）。親の得意を知っている人ほど、子の得意を読みやすい。
 */
export interface Parent {
  /** 引退の記録の番号（kamo_run の id）。 */
  id: number;
  name: string;
  look: number;
  /** 生まれつきいちばん得意だった区間と、得意な天気（名物のカモの種カモは持たない＝何も受け継がない。D144）。 */
  best?: Section;
  weather?: Weather;
  /** 何代目か（親がいなければ1）。 */
  gen: number;
}
export interface Lineage {
  sire?: Parent;
  dam?: Parent;
}
/** 親1羽ごとの、得意な区間への寄せ（scripts で合わせた。親1羽で、得意な区間が親と同じになるのが半分ほど）。 */
export const PARENT_LEAN = 0.2;
/** 得意な天気が親と同じになる割合。 */
export const PARENT_WEATHER = 0.3;
/** 子の代（親の代のうち大きいほう＋1。親がいなければ1）。 */
export function genOf(lineage?: Lineage): number {
  return Math.max(0, lineage?.sire?.gen ?? 0, lineage?.dam?.gen ?? 0) + 1;
}

/** 区間ごとの、境目を越えて入ったときの実況。 */
/** 1着のゴールの実況を変える、2着との差（tick。close より小さいと「くちばしの差」、big より大きいと「ぶっちぎり」。未勝利戦でそれぞれ1割半ほど。D197）。 */
const GOAL_MARGIN = { close: 1.2, big: 12 } as const;

/** わざの効き目: 合わない場面と、カモに合った場面（D098）。 */
export const WAZA_BASE = 0.015;
export const WAZA_FIT = 0.07;
/** 風よけ（すぐ前にカモがいるとき）の速さ。差しは大きめ。 */
export const DRAFT = 0.04;
/**
 * 作戦の形（D100。競馬のように差しが決まる）: 先行は前半に飛ばして前に出て、最後の直線でばてる。ほかの先行が多いほど、よけいにばてる。
 * 差しは前半を後ろで控え、最後の直線（残り35%）で一気に伸びる。先行が多い（ペースが速い）ほど、よく伸びる。
 * 先行が1羽だけなら逃げ切りやすく、いなければ差しは届かない（前残り）。
 */
export const SENKO_PUSH = 0.5;
export const SENKO_EARLY = 0.35;
export const SENKO_FADE = 0.35;
export const SENKO_FADE_PER = 0.12;
export const SASHI_WAIT = 0.55;
export const SASHI_EARLY = 0.3;
export const SASHI_KICK = 0.5;
export const SASHI_KICK_PER = 0.15;
/** 最後の直線の始まり（距離の割合）。 */
export const STRETCH = 0.65;
export const DRAFT_SASHI = 0.07;
/**
 * 版3の作戦の形（D234。6つの作戦。版2までは上の先行・差しの数のまま）。
 * 前に行く作戦: push まで前半の得（early − earlyPer × 前に行くほかのカモ）、直線で fade（− fadeStamina × 持久力 ＋ fadePer × 前に行くほかのカモ）のばて。
 * 大逃げは、前に行くほかのカモがいない（だれも追わない）と、ばてが alone 倍に小さくなる（逃げ残る）。
 */
export const FRONT_PLAN = {
  oonige: { push: 0.55, early: 0.55, earlyPer: 0.03, fade: 0.5, fadeStamina: 0.03, fadePer: 0.18, alone: 0.5 },
  nige: { push: 0.5, early: 0.42, earlyPer: 0.03, fade: 0.34, fadeStamina: 0.025, fadePer: 0.1, alone: 1 },
  senko: { push: 0.5, early: 0.3, earlyPer: 0.04, fade: 0.3, fadeStamina: 0.02, fadePer: 0.1, alone: 1 },
} as const;
/** 後ろで控える作戦: wait まで控える分（early）、直線の伸び（kick ＋ kickPer × 前に行くカモ。数える上限は rivalsMax）。 */
export const CLOSER_PLAN = {
  sashi: { wait: 0.55, early: 0.25, kick: 0.5, kickPer: 0.15, rivalsMax: 3 },
  oikomi: { wait: 0.65, early: 0.27, kick: 0.58, kickPer: 0.28, rivalsMax: 4 },
} as const;
/**
 * 好位差し（D234。持ち主の「先行でも差しが出来るように、一辺倒な感じにならないように」）。版3の先行は、直線に入って
 * 2〜maxRank+1 番手で、先頭との差が gap m 以内なら、ばてずに伸びる（kick − perRival × 前に行くほかのカモ）。
 */
export const KOUI = { maxRank: 3, gap: 3, kick: 0.2, perRival: 0.05 } as const;
/**
 * 作戦の速さの差を本物の競走に近づける決まりの版（D278。持ち主の「50m差を差し切るってなかなかなスピード差」）。
 * 版4までは、追い込みの直線の伸びがふだんの速さの8割ほどあり、直線の入り口で 50〜70m 後ろから勝っていた。
 */
const REAL_TACTIC_RULES = 5;
/** 版5の作戦の速さの差の倍率（前半の控え・飛ばし、直線の伸び・ばてをまとめて小さくする）。 */
const TACTIC_SCALE_V5 = 0.3;
/**
 * 作戦の位置どりを見せる決まりの版（D319。持ち主の「戦略によって動きが全く見えなくなった」）。版5・版6は、作戦の速さの差まで 0.3 倍に縮めて頭打ちにしていたので、
 * 大逃げも追い込みも同じところ（±2m）を走っていた。版7は、前半で作戦どおりの位置（大逃げは前・追い込みは後ろ）へ動き、直線でもとにもどる足し引きを、差を縮めたあとに足す。
 * 足し引きの合計はゼロなので、勝ち負けのつり合いは版6のまま。予想レースなどは 11/26 0時から。
 */
const TACTIC_SHAPE_RULES = 7;
const TACTIC_SHAPE_FROM_MS = Date.parse('2026-11-26T00:00:00+09:00');
/** 版7の作戦の位置（m。300m のコースで、前半の終わりに、みんなより前〈＋〉・後ろ〈−〉にいる距離。コースの長さに合わせてのびちぢみ）と、その位置まで動く前半の割合。 */
const TACTIC_SHAPE = {
  lead: { oonige: 10, nige: 6, senko: 2.5, jizai: 0, sashi: -6, oikomi: -10 } as Record<Tactic, number>,
  rise: 0.25,
} as const;

/**
 * レースのペースの版（D327。持ち主の「レースの展開のアヤ。ペースによって勝ち負けが影響したり。逆もしかり。ペース配分的なところも」）。
 * 版7は、作戦の位置どりをゴールで 0 にもどしていたので、85% が写真判定で、前に行くカモの数で勝つ作戦が変わらなかった（docs/reviews/race-2026-11-26）。
 * 版8は、1レースに1つペース（スロー・平均・ハイ）を決め、直線で作戦の位置がどれだけ残るかをペースで変える。予想レースなどは 11/27 0時から。
 */
export const PACE_RULES = 8;
const PACE_FROM_MS = Date.parse('2026-11-27T00:00:00+09:00');
/**
 * 苦手を鍛える意味（版9。D331。持ち主の「得意じゃないものに関しても調教する重要性みたいなのがこのゲームであるといい」）。
 * 適性が below より低い区間では、1 低いごとに 1 tick に per m 余計に遅れる（cap 低い分まで。速さの差を縮める計算のあとに引くので、見える）。
 * 苦手な区間ほど、調教で残る伸びが大きい（1 低いごとに growPer 倍ずつ足す）。
 */
export const WEAK = { below: 4, per: 0.03, cap: 2, growPer: 0.25, talk: 2 } as const;
/** 苦手を鍛える意味が入る決まりの版と、予想レースなどで入る時刻（D331）。 */
export const WEAK_RULES = 9;
const WEAK_FROM_MS = Date.parse('2026-11-28T00:00:00+09:00');
/** レースのペース。 */
export type Pace = 'slow' | 'mid' | 'high';
/**
 * ペースの決め方（D327）: 前に行く作戦の重み（weight）の合計に、コースの長さ（lenCenter m より lenStep m 短いごとに ＋lenPer。短いコースは全員が最初から飛ばすので速く、長いコースは落ち着く）と、
 * 運（± spread ÷ 2）を足し、slow 未満ならスロー、high 以上ならハイ。予想ペース（出走前に見せる）は運を足さない。
 */
export const PACE = {
  weight: { oonige: 1.5, nige: 1, senko: 0.6, jizai: 0, sashi: 0, oikomi: 0 } as Record<Tactic, number>,
  spread: 1.2,
  lenCenter: 330,
  lenStep: 60,
  lenPer: 0.5,
  slow: 0.9,
  high: 1.9,
} as const;
/**
 * ゴールのときに、作戦の位置（前半の終わりの位置 lead）の何倍が残るか（D327）。front は前に行く作戦（lead が＋）、back は後ろで控える作戦（lead が−）。
 * スローは前が残り、後ろは届ききらない。ハイは前がばてて沈み（＋が−に）、後ろが伸びて前に出る（−が＋に）。
 */
const PACE_END: Record<Pace, { front: number; back: number }> = {
  slow: { front: 1.2, back: 0.8 },
  mid: { front: 0.7, back: 0.4 },
  high: { front: 0, back: -0.2 },
};
/**
 * ペース配分（D327）: ハイペースのばては、持久力しだい。持久力が平均（mid）より1多いごとに、ばてが per だけ小さくなる（大きくなる）。小さくなるのは max まで。
 * どの作戦も、直線では持久力が平均より1多いごとに、ゴールで kick m（300m のコース）前に出る（同じ作戦どうしでも、ゴールに差がつく）。
 */
const PACE_STAMINA = { mid: 5.5, per: 0.12, max: 0.6, kick: 1.5 } as const;
/**
 * スタミナの減り（D327。持ち主の「スタミナを消費しきると、こうなる。このペースだとスタミナをこう消費する」）。
 * 走った距離の割合 × burn × 作戦の倍率 × ペースの倍率 × 持久力の倍率（平均より1多いごとに staminaPer 小さく。minFactor より小さくはしない）だけ減る。
 * ペースは前の組の速さなので、ペースの倍率は前にいる作戦ほど効く（1 ＋（倍率 − 1）× PACE_EXPOSURE）。後ろで控える作戦は、ハイペースでも脚をためられる。
 * 平均ペースの自在で、ふつうの持久力なら、ゴールで2割ほど残る。使いきると、1 tick に spentSlow m 遅くなる。
 */
const GAUGE = { burn: 0.8, staminaPer: 0.07, minFactor: 0.5, spentSlow: 0.16 } as const;
const PACE_BURN: Record<Pace, number> = { slow: 0.85, mid: 1, high: 1.25 };
const TACTIC_BURN: Record<Tactic, number> = { oonige: 1.25, nige: 1.15, senko: 1.07, jizai: 1, sashi: 0.95, oikomi: 0.92 };
/** ペースの速さをどれだけ受けるか（前の組にいるほど 1 に近い）。 */
const PACE_EXPOSURE: Record<Tactic, number> = { oonige: 1, nige: 1, senko: 0.8, jizai: 0.4, sashi: 0.15, oikomi: 0 };
/**
 * 末脚（D327。持ち主の「差しと追い込みで使い切れない場合、後方のままで終わってしまうことあるかな」）。
 * 直線に入ったとき、ゴールまでふつうに走るのに要るスタミナ＋reserve より多く残っている分（SPURT_CAP まで）を、ゴールまでに使いきり、
 * 1 につき m m（300m のコース）前に出る。talk 以上ためていれば、自分のカモの実況で「末脚」。
 */
const SPURT = { m: 20, reserve: 0.04, talk: 0.1 } as const;
/** 「ためた脚で末脚」と実況する順位（0 が先頭。これより後ろのときだけ。D330）。 */
const SPURT_TALK_RANK = 2;
/**
 * 末脚に使えるスタミナの上限（ペースごと。D327。持ち主の「使い切れないまま終わることもあり得る」）。
 * スローは前も脚が残っていて瞬発力の勝負になり、ためた脚を使いきれない（脚を余す）。ハイは前がばてて、ためた脚をぜんぶ使える。
 */
const SPURT_CAP: Record<Pace, number> = { slow: 0.1, mid: 0.2, high: 0.3 };
/**
 * 前が壁（D327。持ち主の「前が壁になることもある」）。直線ですぐ前がふさがり、外にも出られないと、そこから ticks tick（かしこさ +1 ごとに perWits 短く。
 * minTicks より短くはしない）は抜け出せない。そのあいだは末脚が止まり、1 tick に slow m 遅くなる。壁になるのは1レースに1度まで。
 * かしこいカモ（かしこさ +1 以上）は、外がだめなら内のすき間も突く。
 */
const WALL = { slow: 0.3, ticks: 16, perWits: 4, minTicks: 6 } as const;
/** ふりかえりで「脚を余した」とするスタミナの残り（これ以上）と着順（これより後ろ。1着が 1）。 */
const LEFTOVER = { left: 0.12, place: 2 } as const;
/** ふりかえりで「使いきった」とするスタミナの残り（これより少ない）。 */
const USED_UP = 0.05;

/**
 * ゴールのときのスタミナのふりかえり（D327）。
 * left は残り 0〜1、spentAt は使いきった tick（まだなら -1）、place は着順（1着が 1）、walled は直線で前が壁になったか。
 */
export function staminaReview(left: number, spentAt: number, place: number, walled: boolean): string {
  if (spentAt >= 0) return 'スタミナが切れて、最後にばてた';
  if (left >= LEFTOVER.left) return place <= LEFTOVER.place ? '' : walled ? '前が壁になって、脚を余した' : '脚を余して届かなかった';
  return left < USED_UP ? 'スタミナを使いきって走った' : '';
}

/**
 * 最後の区間の種類で変わる有利不利（D327。持ち主の「最後が土だったらこうとか、最後が空だと逆転しづらいとか」）。PACE_END に足す。
 * 陸（土）: 脚を使って差せる（前は残りにくく、後ろは前に出やすい）。空: 空では抜きにくい（前が残り、後ろは届きにくい）。水: 粘り比べ（持久力の差が kick 倍）。
 */
const FINAL_ADJ: Record<Section, { front: number; back: number; kick: number }> = {
  run: { front: -0.4, back: -0.4, kick: 1 },
  fly: { front: 0.4, back: 0.4, kick: 1 },
  swim: { front: 0, back: 0, kick: 2 },
};
/** ペースのいちばん外の運の種（ほかの乱数の並びを変えないよう、別の乱数で決める）。 */
const PACE_SALT = 0x1f83d9ab;
/** 版8の直線の、速さの差を縮める倍率（D327。版5〜7は 0.3。直線だけゆるめて、ゴールで力の差が見えるように）。 */
const PACE_STRETCH_GAP = 0.6;
/** 版8の直線の、速さの差の頭打ち（m／tick。D327。版6・7は 0.06）。 */
const PACE_STRETCH_CAP = 0.3;
/** ペースの実況を出すところ（先頭が進んだ距離の割合）と、ことば（D327）。 */
const PACE_TALK_AT = 0.35;
const PACE_TALK: Record<Pace, string> = {
  slow: 'ゆったりしたペース。前のカモは楽な展開',
  mid: 'ペースは平均的。勝負は直線へ',
  high: 'ペースが速い！ 前のカモは最後まで持つか',
};

/** ペースの名前（画面に出す）。 */
export const PACE_LABEL: Record<Pace, string> = { slow: 'スロー', mid: '平均', high: 'ハイ' };
/** 予想ペースのひとこと（出走前。D327）。 */
export const PACE_HINT: Record<Pace, string> = {
  slow: '前に行く作戦が残りやすい',
  mid: 'どの作戦も勝負になる',
  high: '前がばてて、後ろが届きやすい',
};
/** 最後の区間の種類の、出走前のひとこと（D327）。 */
export const FINAL_TIP: Record<Section, string> = {
  run: '最後が陸のコースは、後ろから差しやすい',
  fly: '最後が空のコースは、逆転しづらい（前が残りやすい）',
  swim: '最後が水のコースは、粘り比べ（持久力がものを言う）',
};

/** コースの長さの、出走前のひとこと（D327。ふつうの長さなら空）。 */
export function lengthTip(raceLen: number): string {
  if (raceLen < PACE.lenCenter - PACE.lenStep) return '短いコースは、ペースが速くなりがち';
  if (raceLen > PACE.lenCenter + PACE.lenStep) return '長いコースは、ペースが落ち着きがち';
  return '';
}

/** 走ったあとのペースのふりかえり（D327）。 */
export const PACE_REVIEW: Record<Pace, string> = {
  slow: '前に行ったカモが残りやすい展開だった',
  mid: '平均的なペースだった',
  high: '前がばてて、後ろから届く展開だった',
};

/** コースの長さの分のペースの押し（D327。短いほど＋）。 */
function lenPush(raceLen: number): number {
  return ((PACE.lenCenter - raceLen) / PACE.lenStep) * PACE.lenPer;
}

/** 予想ペース（D327。出走表の作戦とコースの長さから。運は入れない）。 */
export function predictPace(tactics: readonly (Tactic | undefined)[], raceLen = RACE_LEN): Pace {
  return paceOf(tactics.reduce((s, t) => s + (t ? PACE.weight[t] : 0), 0) + lenPush(raceLen));
}

/** 前に行く重みの合計から、ペース。 */
function paceOf(pressure: number): Pace {
  return pressure < PACE.slow ? 'slow' : pressure >= PACE.high ? 'high' : 'mid';
}

/** 版7の作戦の位置どり（m）。前半 rise までに作戦の位置へ動き、直線の入り口からゴールまでで 0 にもどる（D319）。 */
export function tacticOffset(tactic: Tactic | undefined, prog: number, raceLen: number): number {
  if (!tactic) return 0;
  const p = Math.min(1, Math.max(0, prog));
  const shape = p < TACTIC_SHAPE.rise ? p / TACTIC_SHAPE.rise : p <= STRETCH ? 1 : (1 - p) / (1 - STRETCH);
  return TACTIC_SHAPE.lead[tactic] * shape * (raceLen / RACE_LEN);
}

/**
 * 版8の作戦の位置どり（m。D327）。前半は版7と同じ。直線では、ゴールで作戦の位置の PACE_END 倍になるように動く。
 * 前に行く作戦のハイペースのばては、持久力しだい（ペース配分）で、直線の後ろほど大きく出る（最後に沈む）。
 */
export function paceOffset(tactic: Tactic | undefined, prog: number, raceLen: number, pace: Pace, stamina: number, finalKind: Section = 'run'): number {
  const scale = raceLen / RACE_LEN;
  const lead = (tactic ? TACTIC_SHAPE.lead[tactic] : 0) * scale;
  const p = Math.min(1, Math.max(0, prog));
  if (p < TACTIC_SHAPE.rise) return lead * (p / TACTIC_SHAPE.rise);
  if (p <= STRETCH) return lead;
  const u = (p - STRETCH) / (1 - STRETCH);
  const adj = FINAL_ADJ[finalKind];
  const kick = (stamina - PACE_STAMINA.mid) * PACE_STAMINA.kick * adj.kick * scale * u;
  if (lead === 0) return kick;
  const front = lead > 0;
  let end = (front ? PACE_END[pace].front : PACE_END[pace].back) + (front ? adj.front : adj.back);
  if (front && pace === 'high') {
    const help = Math.min(PACE_STAMINA.max, Math.max(-PACE_STAMINA.max, (stamina - PACE_STAMINA.mid) * PACE_STAMINA.per));
    end = end * (1 - help);
  }
  // 前に行く作戦のばては、直線の後ろほど大きく（u の2乗）。後ろの伸びは、まっすぐ
  const w = front && end < 1 ? u * u : u;
  return lead * (1 + (end - 1) * w) + kick;
}

/**
 * その時刻に走るレース（版1で走る予想レース・KAMO CUP・夜のレース）の、作戦の位置どりの版（D319・D327）。
 * 0 は位置どりなし（11/25 まで）、7 は版7の位置どり（11/26）、8 はペースつき（11/27）、9 は苦手の遅れつき（11/28 から。D331）。
 */
export function raceTacticAt(ms: number): number {
  return ms >= WEAK_FROM_MS ? WEAK_RULES : ms >= PACE_FROM_MS ? PACE_RULES : ms >= TACTIC_SHAPE_FROM_MS ? TACTIC_SHAPE_RULES : 0;
}

/** その日（YYYY-MM-DD）の KAMO CUP・夜のレースの、作戦の位置どりの版（D319・D327。その日の0時で決める）。 */
export function raceTacticOn(date: string): number {
  return raceTacticAt(Date.parse(`${date}T00:00:00+09:00`));
}
/**
 * カモどうしの速さの差そのものを縮める決まりの版（D287。持ち主の「m が長すぎる。競馬でも50m差はそうそう起こらない」）。
 * 300m のレースで、走っている途中の先頭から最後方までが中央 75m（版5の D278 のあと）〜110m（版3）開いていた。
 */
const REAL_GAP_RULES = 5;
/** 版5の、その区間のみんなの平均の速さからの差を縮める倍率（転ぶ・炎・ダッシュなどのできごとの速さは縮めない）。 */
const GAP_SCALE_V5 = 0.3;
/**
 * 能力の差が距離に出すぎないようにする（D305。持ち主の「能力差が距離に出すぎている。100m差が出来るようなことにはなってほしくない」）。
 * 開きを縮めるレース（版5・2026-11-24 からの予想レースなど）で、みんなの平均からの速さの差を、頭打ちにする（差 d を cap × tanh(d ÷ cap) に）。
 * 小さい差はほぼそのまま、大きく離れた能力ほど差が伸びない。1 tick あたり cap m より大きくは離れない。
 */
const SPEED_GAP_CAP = 0.06;
/** 頭打ちが入る決まりの版（D306。11/25 の卵から）と、予想レース・KAMO CUP・夜のレースで入る時刻（日本時間 11/25 0時）。 */
const SPEED_CAP_RULES = 6;
const SPEED_CAP_FROM_MS = Date.parse('2026-11-25T00:00:00+09:00');

/** その時刻に走るレース（版1で走る予想レース・KAMO CUP・夜のレース）で、速さの差を頭打ちにするか（D306）。 */
export function raceCapAt(ms: number): boolean {
  return ms >= SPEED_CAP_FROM_MS;
}

/** その日（YYYY-MM-DD）の KAMO CUP・夜のレースで、速さの差を頭打ちにするか（D306。その日の0時で決める）。 */
export function raceCapOn(date: string): boolean {
  return raceCapAt(Date.parse(`${date}T00:00:00+09:00`));
}
/** 予想レース（毎時・SG）・KAMO CUP・夜のレースの開きを縮めはじめる時刻（D289。日本時間 2026-11-24 0時。それより前のレースは前のまま再現する）。 */
const REAL_GAP_FROM_MS = Date.parse('2026-11-24T00:00:00+09:00');

/** その時刻に走るレース（版1で走る予想レース・KAMO CUP・夜のレース）の、開きを縮める倍率（D289）。サーバーと画面で同じものを使う。 */
export function raceGapAt(ms: number): number {
  return ms >= REAL_GAP_FROM_MS ? GAP_SCALE_V5 : 1;
}

/** その日（YYYY-MM-DD）の KAMO CUP・夜のレースの、開きを縮める倍率（D289。その日の0時で決める）。 */
export function raceGapOn(date: string): number {
  return raceGapAt(Date.parse(`${date}T00:00:00+09:00`));
}
/** 脚質の向き（D234）1あたり、直線での速さの足し引き（向きは -2〜+2）。 */
export const STYLE_FIT_PER = 0.06;
/** 追いこみの性格が、追い込み・差しの向きに足す分。 */
const STYLE_FIT_OIKOMI_QUIRK = 1;

// ---- レースの計算の調整の数（simulateRace で使う）。速さは 1 tick に進む m（ふつうは 1 前後）、時間は tick（TICKS_PER_SEC で1秒）。

/** 乱数（0〜1）から引いて、-0.5〜+0.5 のぶれにする中心。 */
const RAND_CENTER = 0.5;
/** 半々のくじの境目。 */
const COIN_FLIP = 0.5;
/** レースの tick の上限（ゴールしないカモがいても止まるように）。 */
const MAX_TICKS = 2000;
/** 1 tick に進む最小の速さ（止まったり後ろに下がったりしない）。 */
const MIN_STEP = 0.1;
/** 区間の速さ: 適性1あたりの速さ（もとの速さ 1 に足す）。 */
const SPEED_PER_APT = 0.11;
/** 最後の区間のばて: 速さに base ＋ 持久力×perStamina をかける（持久力 4.8 で 1 倍）。 */
const STAMINA_FADE = { base: 0.88, perStamina: 0.025 } as const;
/** 毎 tick の速さのぶれの幅（まじめは半分）。 */
const NOISE = { normal: 0.36, majime: 0.18 } as const;
/** 天気で変わる速さ（雨の陸は遅く・雨の水と風の空は速い）と、得意な天気の速さ。 */
const WEATHER_SPEED = { ameRun: 0.1, ameSwim: 0.05, kazeFly: 0.1, fav: 0.09 } as const;
/** コースの状態（D161）で変わる速さ: 陸の遅さ（基本と、体重1あたりの上乗せ）と、水の速さ。重・やや重。 */
const GOING_SPEED = { omoRun: 0.08, omoRunPerWeight: 0.02, yayaRun: 0.04, yayaRunPerWeight: 0.01, omoSwim: 0.04, yayaSwim: 0.02 } as const;
/** 気まぐれのその日の機嫌のぶれの幅と、実況で「ごきげん」「むっつり」と言う境目。 */
const WHIM = { spread: 0.18, talk: 0.04 } as const;
/**
 * レースの進み具合（距離の割合）の区切り。
 * start 出だし（気質・スタートダッシュ・出遅れぐせ）／early 序盤（のんびり屋が遅い・賢いカモが手を抜き始める）／
 * duel 競り合いが始まる／late 最後の3分の1（気が強いとばてる・ラストスパート・ばてぐせ・のんびり屋が伸びる）／final ゴール前の実況。
 */
const PHASE = { start: 0.15, early: 0.3, duel: 0.6, late: 0.67, final: 0.85 } as const;
/** 先行の作戦の調整: ほかの先行1羽ごとに前半の得が減る分と、持久力1あたり最後のばてが減る分。 */
const SENKO_EARLY_PER = 0.04;
const SENKO_FADE_STAMINA = 0.02;
/** 差しの伸びに数える先行の数の上限。 */
const SASHI_KICK_RIVALS_MAX = 3;
/** 賢さ1あたり、作戦の得が大きくなる割合（gain）と、損が小さくなる割合（loss）。 */
const WITS_TACTIC = { gain: 0.2, loss: 0.1 } as const;
/** 賢いカモが手を抜く: 2位とこの距離（m）より離れたとき、賢さ1あたり遅くなる分。 */
const WITS_COAST = { lead: 3, slow: 0.03 } as const;
/** 風よけが効き始める進み具合と、効く前のカモとの距離の上限（m。下限は 1m）。 */
const DRAFT_FROM = 0.1;
const DRAFT_RANGE = 6;
/** 気質で変わる速さ（体重・気性・我慢強さ・賢さの1あたり）。 */
const STAT_SPEED = {
  /** 空で、体重1あたり遅い */
  flyWeight: 0.025,
  /** 風の日に、体重1あたり速い（かるいとあおられる） */
  kazeWeight: 0.015,
  /** 出だしで、気性1あたり速い・我慢強さ1あたり遅い・賢さ1あたり遅い */
  startTemper: 0.03,
  startGrit: 0.02,
  startWits: 0.012,
  /** 最後の3分の1で、気性1あたり遅い */
  lateTemper: 0.025,
  /** 競り合いで、我慢強さ1あたり・体重1あたり速い */
  duelGrit: 0.03,
  duelWeight: 0.01,
} as const;
/** 競り合いとみなす、いちばん近いカモとの距離（m）。 */
const DUEL_GAP = 2;
/** 名人のわざ（走り・水かき・翼）: 得意の強さが from を超えた分、1あたり per 速い。 */
const MEIJIN = { from: 5, per: 0.01 } as const;
/** 競り勝ちのわざの速さ。 */
const SERIKACHI_SPEED = 0.04;
/** くせごとの倍率（KUSE_HIT にかける。ばてぐせ・気おくれは 1 倍）。 */
const KUSE_RATE = { deokure: 1.6, amegirai: 0.6, yosomi: 3.2 } as const;
/**
 * 出遅れぐせの手直し（D236。決まりの版3から。持ち主の「遅れを小さく、追い上げも」）。出だしの遅れの倍率（start。版2の 1.6 の7割ほど）と、
 * 中盤（出だしのあと、競り合いの前）に半分より後ろにいるときの追い上げ（catchUp。KUSE_HIT にかける）。
 */
const DEOKURE_FIX_RULES = 3;
const DEOKURE_V3 = { start: 1.1, catchUp: 0.25 } as const;
/** くせがなくても出遅れる見込み（D236。版3から。1レース・1羽あたり。持ち主の「出遅れ癖がなくても出遅れは発生する」）。遅れと追い上げは出遅れぐせと同じ。 */
const GATE_SLIP_CHANCE = 0.05;
/** よそ見の出る時（(tick×tickMul ＋ 添字×indexMul) を cycle で割った余りが span 未満。乱数を使わないための数）。 */
const YOSOMI = { tickMul: 37, indexMul: 101, cycle: 97, span: 8 } as const;
/** 性格で変わる速さ（マイナスは遅くなる）。 */
const TRAIT_SPEED = {
  ochoshiLead: 0.1,
  ochoshiBack: -0.06,
  medachi: 0.08,
  nonbiriEarly: -0.08,
  nonbiriLate: 0.08,
  kowagariKaze: 0.08,
  sabishigariNear: 0.06,
  sabishigariFar: -0.06,
  oikomi: 0.12,
} as const;
/** お調子者がしょげる順位（0 が先頭。この順位より後ろ）。 */
const OCHOSHI_BACK_RANK = 4;
/** 寂しがり: near m 以内にカモがいると速く、far m より離れると遅い。alone m より離れ、from tick を過ぎると実況する。 */
const SABISHIGARI = { near: 3, far: 8, alone: 12, from: 30 } as const;
/** 負けずぎらいの火（from tick から。ticks の間 speed 速い）。 */
const FIRE = { from: 15, ticks: 10, speed: 0.25 } as const;
/** 突風に乗ったときの速さ（GUST.ticks の間）。 */
const BOOST_SPEED = 0.5;
/** くいしんぼうがパンくずで止まっている間の速さ。 */
const STOP_SPEED = 0.15;
/** 版6（D307）の、ハプニングで遅くなる・止まる分にかける倍率（1 で前のまま。出遅れ・パンくず・迷子・転ぶ・スリップなど）。 */
const HAP_SOFT = 0.15;
/** 追いこみの実況をする順位（0 が先頭。この順位まで）。 */
const OIKOMI_TALK_RANK = 3;
/** ねぼすけの出遅れ: 晴れの日・ほかの日の確率と、遅くなる tick と速さの倍率（ticksV6 は版6の遅くなる tick。D307）。 */
const NEBOSUKE = { chanceHare: 0.65, chance: 0.45, ticks: 22, rate: 0.4, ticksV6: 12 } as const;
/** くいしんぼうが水の区間の入り口でパンくずに寄る確率と、止まる tick（ticksV6 は版6。D307）。 */
const KUISHINBO = { chance: 0.45, ticks: 16, ticksV6: 10 } as const;
/** まいごが空の区間で迷う確率（賢さ1あたり wits の割合で減る）と、遅くなる tick と速さの倍率。 */
const MAIGO = { chance: 0.35, wits: 0.2, ticks: 15, rate: 0.35 } as const;
/** くいしんぼうのパンくず・まいごの迷子を、区間の途中でも起こす決まりの版（D296。持ち主の「ゾーンの途中で発生してもいい」）。 */
const MID_ZONE_RULES = 5;
/** 版5の、区間の中でハプニングが起きる位置（区間の長さの from〜from+span の割合のところ）。 */
const ZONE_EVENT = { from: 0.1, span: 0.7 } as const;
/** こわがりが飛び立つのをためらう確率（賢さ1あたり wits の割合で減る）と、遅くなる tick・速さの倍率・汗の絵の tick。 */
const KOWAGARI = { chance: 0.6, wits: 0.15, ticks: 8, rate: 0.5, sweat: 10 } as const;
/** 雨のスリップ（陸で from m より先、1 tick あたりの確率）と、遅くなる tick と速さの倍率。 */
const SLIP = { from: 20, chance: 0.012, ticks: 12, rate: 0.25 } as const;
/**
 * 突風（空で、1 tick あたりの確率）。風に乗れる確率は lucky ＋ 賢さ×luckyWits。
 * 押し戻されたときの速さの倍率は slow ＋ 体重×slowWeight（おもいほど止まりにくい）。ticks は効いている間。
 */
const GUST = { chance: 0.015, lucky: 0.4, luckyWits: 0.1, slow: 0.3, slowWeight: 0.08, ticks: 12 } as const;
/**
 * 障害物（D198）: 区間の長さの from〜from+span の割合のところに置く。障害物のレーンから half より近いカモは、
 * trip − 賢さ×wits の確率で転び、ticks の間ほとんど止まる。転ばなければ hop tick のあいだ飛びこえる。
 */
const OBSTACLE = { from: 0.25, span: 0.5, half: 0.6, trip: 0.45, wits: 0.1, ticks: 10, hop: 5 } as const;
/** 障害物が出る決まりの版（D198）。 */
const OBSTACLE_RULES = 2;

/**
 * 作戦を守るかは賢さしだい（D231。持ち主の「戦略通りに動いてくれるかどうかってのも、『賢さ』に応じてすすめたらいい」）。決まりの版3から。
 * レースの始めに、先行・差しの作戦を守るかを決める。守る見込みは base + perWits × 賢さ（賢さは -2〜+2）。守らなかったカモは、そのレースは自在で走る。
 */
const TACTIC_WITS_RULES = 3;
const TACTIC_KEEP = { base: 0.75, perWits: 0.1 } as const;

/** 作戦を守る見込み（0〜1。賢さ -2 で 0.55、0 で 0.75、+2 で 0.95）。 */
export function tacticKeepChance(wits: number): number {
  return Math.max(0, Math.min(1, TACTIC_KEEP.base + TACTIC_KEEP.perWits * wits));
}

/**
 * 脚質の向き（D234。-2〜+2）。どの作戦が合うかは、かくれた気質で決まる（育成ゲームの「脚質の適性」の考え方。カモの数は独自）。
 * 大逃げは気の強さ、逃げは気の強さと根性、先行は根性、差しはおっとり（気の強さの逆）と賢さ、追い込みはおっとりと追いこみの性格。自在は 0。
 */
export function styleFit(a: Ability, t: Tactic): number {
  const K = statOf(a, 'temper');
  const G = statOf(a, 'grit');
  const S = statOf(a, 'wits');
  const q = hasTrait(a, 'oikomi') ? STYLE_FIT_OIKOMI_QUIRK : 0;
  const raw: Record<Tactic, number> = { oonige: K, nige: (K + G) / 2, senko: G, jizai: 0, sashi: (S - K) / 2 + q / 2, oikomi: -K + q };
  return Math.max(-STAT_MAX, Math.min(STAT_MAX, raw[t]));
}

/**
 * 版3の作戦の速さの足し引き（D234）。prog はレースの進み具合（0〜1）、rivals は前に行くほかのカモの数、koui は好位差しができる位置か、
 * fit は脚質の向き（直線で、向くカモは粘る・伸びる、向かないカモはばてる・伸びない）。
 */
export function tacticDrive(t: Exclude<Tactic, 'jizai'>, prog: number, rivals: number, stamina: number, koui: boolean, fit: number): number {
  const late = prog > STRETCH ? STYLE_FIT_PER * fit : 0;
  if (t === 'sashi' || t === 'oikomi') {
    const C = CLOSER_PLAN[t];
    return (prog < C.wait ? -C.early : prog > STRETCH ? C.kick + C.kickPer * Math.min(C.rivalsMax, rivals) : 0) + late;
  }
  const F = FRONT_PLAN[t];
  if (prog < F.push) return F.early - F.earlyPer * rivals;
  if (prog <= STRETCH) return 0;
  if (koui) return KOUI.kick - KOUI.perRival * rivals + late;
  return -(F.fade - F.fadeStamina * stamina) * (rivals === 0 ? F.alone : 1) - F.fadePer * rivals + late;
}

/** 障害物を置く（陸と水の区間に1つずつ。種から決まり、レースのでたらめの数とは別の並びを使う）。 */
function placeObstacles(course: Course, ro: () => number, lanes: number): Obstacle[] {
  const out: Obstacle[] = [];
  let start = 0;
  for (const g of course.segments) {
    if (g.kind !== 'fly') {
      const pos = start + g.len * (OBSTACLE.from + OBSTACLE.span * ro());
      out.push({ kind: g.kind === 'run' ? 'ishi' : 'ryuboku', pos, lat: Math.floor(ro() * lanes) });
    }
    start += g.len;
  }
  return out;
}

/** 性格の絵（汗・音符）を出す tick の長さ。 */
const NOTE_TICKS = 12;
/** 実況の時刻（tick）: スタートのあとの性格・得意な天気・気質の手がかり・まじめ。 */
const TALK_TICK = { forgot: 4, nebosuke: 3, kowagari: 5, kimagure: 6, nonbiri: 8, weatherFan: 10, temper: 6, wits: 12, majime: 60 } as const;
/** 目立ちたがりの実況（from tick を過ぎ、cycle tick ごと、添字×laneStep の時）。 */
const MEDACHI_TALK = { from: 12, cycle: 40, laneStep: 3 } as const;
/** お調子者の実況を始める tick。 */
const OCHOSHI_TALK_FROM = 20;
/** 先頭が替わった実況（前の実況から gap tick より空き、from tick を過ぎてから）。 */
const LEADER_TALK = { gap: 28, from: 8 } as const;
/** 追い上げの実況: 中盤（mid）の順位を覚え、終盤（late）に backRank 番手（0 が先頭）以下から2番手以内へ来たとき。good 以上の適性なら「得意の」と言う。 */
const CHASE_TALK = { mid: 0.5, late: 0.7, backRank: 3, good: 7 } as const;
/** 区間の中で、この数以上順位が動いたら実況する（羽）。 */
const SECTION_MOVE_TALK = 2;
/** 区間タイムを 0.1 秒で丸めるための倍率。 */
const SPLIT_ROUND = 10;
/** 最後の直線で前がふさがっているとみなす距離（m）と、同じ列とみなす横の差（レーン）。 */
const BLOCK_AHEAD = 2.5;
const LANE_OVERLAP = 0.9;
/**
 * 横のふらつき（D200。レーン・ラジアン）: ふつうのカモは amp レーン、迷子・気まぐれは wobbly レーンのゆれ。
 * freq・wobblyFreq は 1 tick に進む角度、phase はカモごとにずらす角度、talkTick は自分のカモのふらつきを実況する tick。
 */
const SWAY = { amp: 0.35, freq: 0.07, wobbly: 1.3, wobblyFreq: 0.12, phase: 2.4, talkTick: 40 } as const;
/** 外へ動けるのは、すぐ横の前後この距離（m）にカモがいないとき。 */
const LAT_OUT_GAP = 1.5;
/** 横の位置が、ねらう位置に着いたとみなす差。 */
const LAT_EPS = 0.01;

/** いちばん得意な区間（同じなら 陸・水・空 の順で先のもの）。 */
export function bestSection(a: Ability): Section {
  return SECTIONS.reduce((x, k) => (a[k] > a[x] ? k : x), SECTIONS[0]!);
}

/**
 * レースを走らせる。同じ出走表・種・コース・天気なら、いつも同じ結果になる。
 * @param record 再生用に毎 tick の位置を残すか（大量に回すときは false）
 * @param rules 決まりの版（2 から障害物。育成レースだけがカモの日付の版を渡す。ほかは 1）
 * @param tacticShape 作戦の位置どりの版（D319・D327。0 はなし、7 は版7の位置どり、8 からはペースつき。育成レースはカモの版、予想レースなどは raceTacticAt）
 * @param speedCap 速さの差を頭打ちにするか（D305・D306。版6の育成レースと、11/25 からの予想レース・KAMO CUP・夜のレース）
 * @param gapScale カモどうしの速さの差を縮める倍率（D287・D289。版5の育成レースと、2026-11-24 からの予想レース・KAMO CUP・夜のレースは 0.3）
 */
export function simulateRace(
  entrants0: readonly Entrant[],
  seed: number,
  course: Course,
  weather: Weather,
  record = false,
  going: Going = 'ryo',
  rules = 1,
  gapScale = rules >= REAL_GAP_RULES ? GAP_SCALE_V5 : 1,
  speedCap = rules >= SPEED_CAP_RULES,
  tacticShape: number = rules >= TACTIC_SHAPE_RULES ? rules : 0,
): RaceResult {
  // 作戦を守るか（D231。版3から）。忘れたカモは、このレースは自在で走る。ほかの乱数の並びを変えないよう、別の乱数で決める
  const rt = rng(seed ^ SEED_SALT.tacticWits);
  const forgot: number[] = [];
  const entrants: readonly Entrant[] =
    rules >= TACTIC_WITS_RULES
      ? entrants0.map((e, i) => {
          if (!e.tactic || e.tactic === 'jizai') return e;
          if (rt() < tacticKeepChance(statOf(e.ability, 'wits'))) return e;
          forgot.push(i);
          return { ...e, tactic: 'jizai' };
        })
      : entrants0;
  // くせがなくても、ときどき出遅れる（D236。版3から）。ほかの乱数の並びを変えないよう、別の乱数で決める
  const rg = rng(seed ^ SEED_SALT.gateSlip);
  const slipped = entrants.map(() => rules >= DEOKURE_FIX_RULES && rg() < GATE_SLIP_CHANCE);
  const r = rng(seed);
  const n = entrants.length;
  const bounds = boundaries(course);
  // 全長（D293。版4まではどのコースも RACE_LEN）
  const raceLen = courseLen(course);
  const lastKind = course.segments[course.segments.length - 1]!.kind;
  // 対戦のハンデ（D154）: 強いカモほど後ろからスタートする
  const pos = entrants.map((e) => -(e.back ?? 0));
  // 区間ごとの、みんなの平均のふだんの速さ（D287。版5で、速さの差を縮めるときの真ん中）
  const avgOf = (s: Section) => entrants.reduce((sum, e) => sum + 1 + SPEED_PER_APT * e.ability[s] + e.cond + (e.swing ?? 0), 0) / Math.max(1, entrants.length);
  const gapRef: Record<Section, number> = { run: avgOf('run'), swim: avgOf('swim'), fly: avgOf('fly') };
  // フリーレーン（D156）: 横の位置。0 がラチ沿い（進む向きの左）。はじめは枠の順（1枠がラチ沿い）
  const laneOrder = [...entrants.keys()].sort((a, b) => entrants[a]!.lane - entrants[b]!.lane);
  const lat = new Array<number>(n).fill(0);
  laneOrder.forEach((i, k) => (lat[i] = k));
  const latMax = Math.max(1, n - 1);
  // 横のふらつき（D200）: みんなが内に寄らないよう、自在は自分の枠の近くを走り、少しずつ左右にゆれる。
  // 迷子・気まぐれのカモは大きくふらふらする（まっすぐ走れない。性格を読む手がかり）。でたらめの数は使わない
  const home = lat.map((l) => Math.max(0, l - 1));
  const wobbly = entrants.map((e) => hasTrait(e.ability, 'maigo') || hasTrait(e.ability, 'kimagure'));
  const swayAt = (i: number, t: number): number =>
    wobbly[i] ? SWAY.wobbly * Math.sin(t * SWAY.wobblyFreq + i * SWAY.phase) : SWAY.amp * Math.sin(t * SWAY.freq + i * SWAY.phase);
  const finish = new Array<number>(n).fill(Infinity);
  const cross = entrants.map(() => bounds.map(() => Infinity));
  const stopUntil = new Array<number>(n).fill(-1);
  const slowUntil = new Array<number>(n).fill(-1);
  const slowRate = new Array<number>(n).fill(1);
  const boostUntil = new Array<number>(n).fill(-1);
  // 版7（D319）: いまの作戦の位置どり（m）
  const shapeOff = new Array<number>(n).fill(0);
  const events: RaceEvent[] = [];
  const effects: RaceResult['effects'] = [];
  const track: number[][] = [];
  const latTrack: number[][] = [];
  const name = (i: number) => `${entrants[i]!.lane}番 ${entrants[i]!.name}`;
  const say = (tick: number, who: 'kuma' | 'kitsune', text: string, i?: number, trait?: Quirk, hap?: Happening) =>
    events.push(hap ? { tick, who, text, i, trait, hap } : { tick, who, text, i, trait });
  // 障害物（D198）。置き場所と転ぶかどうかは、レースのでたらめの数とは別の並びで決める
  const ro = rng(seed ^ SEED_SALT.obstacle);
  const obstacles = rules >= OBSTACLE_RULES ? placeObstacles(course, ro, n) : [];
  // 版5（D296）: くいしんぼうのパンくずは水の区間、まいごの迷子は空の区間の、途中のどこかで起きる（区間ごとに1回まで）
  const zoneEvents: { i: number; at: number; kind: 'pan' | 'maigo' }[] = [];
  if (rules >= MID_ZONE_RULES) {
    const rz = rng(seed ^ SEED_SALT.zoneEvent);
    entrants.forEach((e, i) => {
      let start = 0;
      for (const g of course.segments) {
        const kind = g.kind === 'swim' && hasTrait(e.ability, 'kuishinbo') ? 'pan' : g.kind === 'fly' && hasTrait(e.ability, 'maigo') ? 'maigo' : null;
        const chance = kind === 'pan' ? KUISHINBO.chance : kind === 'maigo' ? MAIGO.chance * (1 - MAIGO.wits * statOf(e.ability, 'wits')) : 0;
        if (kind && rz() < chance) zoneEvents.push({ i, at: start + g.len * (ZONE_EVENT.from + ZONE_EVENT.span * rz()), kind });
        start += g.len;
      }
    });
  }
  // 版6（D307）: パンくずで止まる間も短く
  const panTicks = speedCap ? KUISHINBO.ticksV6 : KUISHINBO.ticks;
  const talked = new Set<string>();
  /** 性格の実況は、1羽1性格につき1回まで。 */
  const sayTrait = (tick: number, who: 'kuma' | 'kitsune', i: number, trait: Quirk, text: string, hap?: Happening) => {
    const key = `${i}:${trait}`;
    if (talked.has(key)) return;
    talked.add(key);
    say(tick, who, `${name(i)}、${text}`, i, trait, hap);
  };
  const fireUntil = new Array<number>(n).fill(-1);
  /** いちばん近いカモとの距離（配列を作らずに数える。毎 tick 呼ぶので速さのため）。running ならゴールしたカモは数えない。 */
  const nearest = (i: number, running: boolean): number => {
    let best = Infinity;
    for (let j = 0; j < n; j++) {
      if (j === i || (running && finish[j] !== Infinity)) continue;
      const d = Math.abs(pos[j]! - pos[i]!);
      if (d < best) best = d;
    }
    return best;
  };
  /** 気質の実況は、自分のカモだけに、1レース1気質につき1回まで（読む手がかり。実況が混まないように）。 */
  const sayStat = (tick: number, who: 'kuma' | 'kitsune', i: number, stat: Stat, dir: 1 | -1, text: string) => {
    const key = `${i}:s:${stat}`;
    if (!entrants[i]!.isPlayer || talked.has(key)) return;
    talked.add(key);
    events.push({ tick, who, text: `${name(i)}、${text}`, i, stat, dir });
  };
  // 自分のカモが作戦を忘れたら、実況で知らせる（賢さを読む手がかり。D231）
  for (const i of forgot)
    sayStat(TALK_TICK.forgot, 'kitsune', i, 'wits', -1, `作戦（${TACTIC_LABEL[entrants0[i]!.tactic ?? 'jizai']}）を忘れて、自分の走りをしている`);
  // 前に行くカモの数（D234。版2までは先行の数と同じ）
  const senkoCount = entrants.filter((e) => isFront(e.tactic)).length;
  // 版8（D327）: このレースのペース（前に行く作戦の重み＋運。運はほかの乱数の並びを変えないよう、別の乱数で）
  const paceOn = tacticShape >= PACE_RULES;
  // 版8（D327）: 最後の区間の種類（陸・空・水で、直線の有利不利が変わる）
  const finalKind = course.segments[course.segments.length - 1]!.kind;
  const pace: Pace | null = paceOn
    ? paceOf(
        entrants.reduce((s, e) => s + (e.tactic ? PACE.weight[e.tactic] : 0), 0) + lenPush(raceLen) + (rng(seed ^ PACE_SALT)() - RAND_CENTER) * PACE.spread,
      )
    : null;
  let paceSaid = false;
  // 版8（D327）: スタミナ（1 で満タン。走った距離に合わせて、ペース・作戦・持久力で決まる速さで減る）と、使いきった tick（まだなら -1）
  const gauge = new Array<number>(n).fill(1);
  const spentAt = new Array<number>(n).fill(-1);
  const burn = entrants.map((e) =>
    pace
      ? GAUGE.burn *
        TACTIC_BURN[e.tactic ?? 'jizai'] *
        (1 + (PACE_BURN[pace] - 1) * PACE_EXPOSURE[e.tactic ?? 'jizai']) *
        Math.max(GAUGE.minFactor, 1 - (e.ability.stamina - PACE_STAMINA.mid) * GAUGE.staminaPer)
      : 0,
  );
  let leadSpentSaid = false;
  // 版9（D331）: 自分のカモが苦手な区間でもたついたと、もう言ったか
  let weakSaid = false;
  // 末脚（D327）: 直線に入ったときの進み（まだなら -1）、使う予定のスタミナ、いまの前に出た分（m）
  const spurtFrom = new Array<number>(n).fill(-1);
  const spurtPlan = new Array<number>(n).fill(0);
  const spurtOff = new Array<number>(n).fill(0);
  const spurtScale = SPURT.m * (raceLen / RACE_LEN);
  // 前が壁（D327）: この tick に前がふさがって抜け出せないか、その tick の数、壁のあいだに進んだ分（末脚が進まない分）、前の tick の進み
  const walledNow = new Array<boolean>(n).fill(false);
  // 前が壁が解ける tick（まだ壁になっていなければ 0）
  const wallUntil = new Array<number>(n).fill(0);
  const walledTicks = new Array<number>(n).fill(0);
  const wallLost = new Array<number>(n).fill(0);
  const lastProg = new Array<number>(n).fill(0);
  // 気まぐれは、レースごとの機嫌（種で決まる）
  const whim = entrants.map((e) => (hasTrait(e.ability, 'kimagure') ? (r() - RAND_CENTER) * WHIM.spread : 0));
  const rankOf = () => {
    const idx = [...pos.keys()].sort((a, b) => pos[b]! - pos[a]!);
    const rank = new Array<number>(n);
    idx.forEach((i, k) => (rank[i] = k));
    return rank;
  };

  say(0, 'kuma', pickTalk(TALK_START, seed, 'start')(course.name, WEATHER_LABEL[weather], entrants.length));
  if (going !== 'ryo') say(0, 'kitsune', `コースは${GOING_LABEL[going]}。${GOING_NOTE[going]}している`);
  // ハンデ戦（D154）: いちばん後ろからスタートするカモ（でたらめの数は使わない。ハンデのないレースは今までと同じ）
  const backMost = entrants.reduce<number>((b, e, i) => ((e.back ?? 0) > (entrants[b]?.back ?? 0) ? i : b), 0);
  if ((entrants[backMost]?.back ?? 0) > 0)
    say(0, 'kitsune', `ハンデ戦。いちばん後ろは ${entrants[backMost]!.lane}番 ${entrants[backMost]!.name}（${entrants[backMost]!.back}m 後ろから）`, backMost);
  // スタートの出来事（ねぼすけ。晴れの日はうとうとしやすい）
  entrants.forEach((e, i) => {
    if (hasTrait(e.ability, 'nebosuke') && r() < (weather === 'hare' ? NEBOSUKE.chanceHare : NEBOSUKE.chance)) {
      // 版6（D307）: 出だしで遅れると、そのあと前が詰まって取り返しにくいので、寝ぼけている間も短く
      const zzzTicks = speedCap ? NEBOSUKE.ticksV6 : NEBOSUKE.ticks;
      slowUntil[i] = zzzTicks;
      slowRate[i] = NEBOSUKE.rate;
      effects.push({ i, kind: 'zzz', from: 0, to: zzzTicks });
      sayTrait(TALK_TICK.nebosuke, 'kitsune', i, 'nebosuke', `出遅れた！ ${weather === 'hare' ? 'ぽかぽか陽気でうとうと？' : 'まだ寝ぼけてる？'}`, 'zzz');
    }
    if (whim[i]! > WHIM.talk) sayTrait(TALK_TICK.kimagure, 'kuma', i, 'kimagure', '今日はなんだかごきげん！');
    if (whim[i]! < -WHIM.talk) sayTrait(TALK_TICK.kimagure, 'kitsune', i, 'kimagure', '今日はむっつり。気分が乗らない？');
    if (hasTrait(e.ability, 'nonbiri')) sayTrait(TALK_TICK.nonbiri, 'kuma', i, 'nonbiri', 'マイペースなスタート');
    if (hasTrait(e.ability, 'kowagari') && weather === 'kaze') {
      effects.push({ i, kind: 'sweat', from: 4, to: 20 });
      sayTrait(TALK_TICK.kowagari, 'kitsune', i, 'kowagari', '風にびくびくしている……');
    }
  });
  // 得意な天気のカモは、ときどき実況がそれとなく触れる（読む手がかり）
  const fan = entrants.findIndex((e, i) => e.ability.weather === weather && r() < COIN_FLIP && i >= 0);
  if (fan >= 0)
    say(
      TALK_TICK.weatherFan,
      'kuma',
      `${name(fan)}、${weather === 'ame' ? '雨なのに気持ちよさそう' : weather === 'kaze' ? '風を楽しんでいるみたい' : 'お日さまの下で生き生きしてる'}！`,
    );

  let leader = -1;
  let lastLeaderTalk = -99;
  let chaseTalked = false;
  let paceTalked = false;
  const backAt: (number | undefined)[] = [];
  const rankAtBound: number[][] = [rankOf()];
  const talkedBound = bounds.map(() => false);
  let slipDone = false;
  let gustDone = false;
  for (let t = 0; t < MAX_TICKS && finish.some((f) => f === Infinity); t++) {
    if (record) {
      track.push([...pos]);
      latTrack.push([...lat]);
    }
    const rankNow = rankOf();
    const leadPos = Math.max(...pos.filter((_, j) => finish[j] === Infinity));
    // 好位差しができる位置か（D234。版3の先行。直線で先頭のすぐ後ろ）
    const kouiAt = (i: number, prog: number): boolean =>
      entrants[i]!.tactic === 'senko' && prog > STRETCH && rankNow[i]! >= 1 && rankNow[i]! <= KOUI.maxRank && leadPos - pos[i]! <= KOUI.gap;
    // その横の位置（lane）で、すぐ前（BLOCK_AHEAD m 以内）にカモがいるか
    const boxedAt = (i: number, lane: number): boolean =>
      pos.some((p, j) => j !== i && finish[j] === Infinity && p > pos[i]! && p - pos[i]! < BLOCK_AHEAD && Math.abs(lat[j]! - lane) < LANE_OVERLAP);
    // 版8（D327）: その横の位置へ動けないか（すぐ横にカモがいるか、動いた先もすぐ前がふさがっている）
    const sideShut = (i: number, lane: number): boolean =>
      boxedAt(i, lane) ||
      pos.some((p, j) => j !== i && finish[j] === Infinity && Math.abs(p - pos[i]!) < LAT_OUT_GAP && Math.abs(lat[j]! - lane) < LANE_OVERLAP);
    // フリーレーン（D156）:先行はラチ沿いへ、差しは外めにかまえ、自在は自分の枠の1つ内あたり（D200）。どのカモも少し左右にゆれ、迷子・気まぐれは大きくふらつく。最後の直線で前がふさがったら外へ持ち出す。
    // 横に動けるのは、動く先のすぐ横（前後 1.5m）にカモがいないときだけ。前を走るカモから先に動く（でたらめの数は使わない）
    for (const i of [...pos.keys()].sort((a, b) => pos[b]! - pos[a]!)) {
      if (finish[i] !== Infinity) continue;
      const e = entrants[i]!;
      const prog = pos[i]! / raceLen;
      let want = lat[i]!;
      if (isFront(e.tactic)) want = wobbly[i] ? Math.abs(swayAt(i, t)) : 0;
      else if (isCloser(e.tactic)) want = prog > STRETCH ? lat[i]! : Math.max(Math.min(latMax, 2), home[i]! + swayAt(i, t));
      else want = home[i]! + swayAt(i, t);
      want = Math.max(0, Math.min(latMax, want));
      if (wobbly[i] && e.isPlayer && t === SWAY.talkTick) say(t, 'kitsune', `${name(i)}、まっすぐ走れず、ふらふら……`, i);
      // 版8（D327）: 前が壁のあいだは、横にも動けない
      walledNow[i] = t < wallUntil[i]!;
      if (walledNow[i]) continue;
      if (prog > STRETCH && !isFront(e.tactic)) {
        const blocked = boxedAt(i, lat[i]!);
        // 版8（D327）: 前が壁。外へ1つ出る先も、（かしこいカモは）内へ1つ入る先もふさがっている
        if (blocked && paceOn) {
          const wits = statOf(e.ability, 'wits');
          const out = Math.min(latMax, Math.round(lat[i]!) + 1);
          const inner = Math.max(0, Math.round(lat[i]!) - 1);
          const outShut = out === Math.round(lat[i]!) || sideShut(i, out);
          const innerShut = wits < 1 || inner === Math.round(lat[i]!) || sideShut(i, inner);
          if (outShut && innerShut && wallUntil[i] === 0) {
            wallUntil[i] = t + Math.max(WALL.minTicks, WALL.ticks - Math.max(0, wits) * WALL.perWits);
            walledNow[i] = true;
            continue;
          }
          if (outShut && !innerShut) {
            lat[i] = Math.max(inner, lat[i]! - LAT_SPEED);
            continue;
          }
        }
        if (blocked) {
          want = Math.min(latMax, Math.round(lat[i]!) + 1);
          if (e.isPlayer && !talked.has(`${i}:out`)) {
            talked.add(`${i}:out`);
            say(t, 'kuma', pickTalk(TALK_BOXED, seed, 'boxed', i)(name(i)), i);
          }
        }
      }
      if (Math.abs(want - lat[i]!) < LAT_EPS) continue;
      const dir = want > lat[i]! ? 1 : -1;
      const next = lat[i]! + dir * Math.min(LAT_SPEED, Math.abs(want - lat[i]!));
      let free = true;
      // 内へ入るのは、内の前後 LAT_IN_GAP m（先行は LAT_IN_GAP_SENKO m）にだれもいないとき。外へは、すぐ横（前後 1.5m）が空いていれば動ける（集団は2〜3羽の横並びになる）
      const gap = dir < 0 ? (isFront(e.tactic) ? LAT_IN_GAP_SENKO : LAT_IN_GAP) : LAT_OUT_GAP;
      for (let j = 0; j < n; j++)
        if (j !== i && finish[j] === Infinity && Math.abs(pos[j]! - pos[i]!) < gap && (lat[j]! - lat[i]!) * dir > 0 && Math.abs(lat[j]! - next) < LANE_OVERLAP)
          free = false;
      if (free) lat[i] = next;
      if (free && e.isPlayer && isFront(e.tactic) && lat[i] === 0 && !talked.has(`${i}:rail`)) {
        talked.add(`${i}:rail`);
        say(t, 'kuma', pickTalk(TALK_RAIL, seed, 'rail', i)(name(i)), i);
      }
    }
    for (let i = 0; i < n; i++) {
      if (finish[i] !== Infinity) continue;
      const e = entrants[i]!;
      const a = e.ability;
      const sec = kindAt(course, pos[i]!);
      let v = 1 + SPEED_PER_APT * a[sec] + e.cond + (e.swing ?? 0);
      if (sec === lastKind && pos[i]! >= bounds[bounds.length - 2]!) v *= STAMINA_FADE.base + STAMINA_FADE.perStamina * a.stamina;
      // 天気
      if (weather === 'ame' && sec === 'run') v -= WEATHER_SPEED.ameRun;
      if (weather === 'ame' && sec === 'swim') v += WEATHER_SPEED.ameSwim;
      // コースの状態（D161）: ぬかるんだ陸は遅く、重いカモほど沈む。増水した水は速い
      if (going !== 'ryo' && sec === 'run')
        v -=
          going === 'omo'
            ? GOING_SPEED.omoRun + GOING_SPEED.omoRunPerWeight * statOf(a, 'weight')
            : GOING_SPEED.yayaRun + GOING_SPEED.yayaRunPerWeight * statOf(a, 'weight');
      if (going !== 'ryo' && sec === 'swim') v += going === 'omo' ? GOING_SPEED.omoSwim : GOING_SPEED.yayaSwim;
      if (weather === 'kaze' && sec === 'fly') v += WEATHER_SPEED.kazeFly;
      if (a.weather === weather) v += WEATHER_SPEED.fav;
      v += (r() - RAND_CENTER) * (hasTrait(a, 'majime') ? NOISE.majime : NOISE.normal);
      v += whim[i]!;
      // 作戦: 先行は前半に飛ばし、最後にばてる。ほかにも先行がいると競り合って、もっとばてる。
      // 差しは前半を控えて最後に伸びる。先行が多いほど前がばてるので、よく届く（出走表の作戦を読む遊び）
      const prog = pos[i]! / raceLen;
      const rivals = senkoCount - (isFront(e.tactic) ? 1 : 0);
      const W = statOf(a, 'weight');
      const K = statOf(a, 'temper');
      const S = statOf(a, 'wits');
      const G = statOf(a, 'grit');
      let td = 0;
      if (e.tactic === 'senko')
        td =
          prog < SENKO_PUSH
            ? SENKO_EARLY - SENKO_EARLY_PER * rivals
            : prog > STRETCH
              ? -(SENKO_FADE - SENKO_FADE_STAMINA * a.stamina) - SENKO_FADE_PER * rivals
              : 0;
      if (e.tactic === 'sashi')
        td = prog < SASHI_WAIT ? -SASHI_EARLY : prog > STRETCH ? SASHI_KICK + SASHI_KICK_PER * Math.min(SASHI_KICK_RIVALS_MAX, rivals) : 0;
      // 版3は6つの作戦の形（D234）
      if (rules >= SIX_TACTICS_RULES && e.tactic && e.tactic !== 'jizai')
        td = tacticDrive(e.tactic, prog, rivals, a.stamina, kouiAt(i, prog), styleFit(a, e.tactic));
      if (rules >= SIX_TACTICS_RULES && e.isPlayer && kouiAt(i, prog) && !talked.has(`${i}:koui`)) {
        talked.add(`${i}:koui`);
        say(t, 'kuma', `${name(i)}、好位から抜け出しにかかる！`, i);
      }
      // 版5は作戦の速さの差を小さく（D278。直線で 50m 差を差し切るような、ありえない速さの差にしない）
      if (rules >= REAL_TACTIC_RULES) td *= TACTIC_SCALE_V5;
      // 賢いほど作戦をうまく使う（得は大きく、損は小さく）。素直なほど作戦の得は小さい
      v += td > 0 ? td * (1 + WITS_TACTIC.gain * S) : td * (1 - WITS_TACTIC.loss * S);
      // 賢いカモは、2位を大きく離して先頭に立つと手を抜く（素直なカモは最後まで全力）
      if (S > 0 && rankNow[i] === 0 && prog > PHASE.early) {
        let second = -Infinity;
        for (let j = 0; j < n; j++) if (j !== i && pos[j]! > second) second = pos[j]!;
        if (pos[i]! - second > WITS_COAST.lead) {
          v -= WITS_COAST.slow * S;
          sayStat(t, 'kitsune', i, 'wits', 1, 'リードしたら、手を抜いた？');
        }
      }
      // すぐ前にカモがいると、風よけになって少し楽に走れる（集団がばらけにくく、最後まで勝負が残る。差しはうまく使う。D098）
      if (prog > DRAFT_FROM) {
        let ahead = Infinity;
        for (let j = 0; j < n; j++) if (j !== i && finish[j] === Infinity && pos[j]! > pos[i]!) ahead = Math.min(ahead, pos[j]! - pos[i]!);
        if (ahead >= 1 && ahead <= DRAFT_RANGE) v += isCloser(e.tactic) ? DRAFT_SASHI : DRAFT;
      }
      // 気質（どれも両端に得と損がある）
      if (sec === 'fly') v -= STAT_SPEED.flyWeight * W; // かるいと空で速い、おもいと遅い
      if (weather === 'kaze') v += STAT_SPEED.kazeWeight * W; // 風の日は、かるいとあおられる
      // 気が強いと飛び出す。がまん強いと加速が遅い。賢いと様子を見る
      if (prog < PHASE.start) v += STAT_SPEED.startTemper * K - STAT_SPEED.startGrit * G - STAT_SPEED.startWits * S;
      if (prog > PHASE.late) v -= STAT_SPEED.lateTemper * K; // 気が強いと最後にばてる
      if (prog > PHASE.duel) {
        const near = nearest(i, true);
        if (near <= DUEL_GAP) {
          v += STAT_SPEED.duelGrit * G + STAT_SPEED.duelWeight * W; // 競り合い: がまん強いと粘る。おもいと押し負けない
          if (G >= 1) sayStat(t, 'kuma', i, 'grit', 1, '競り合いで粘る！');
          if (G <= -1) sayStat(t, 'kitsune', i, 'grit', -1, '競り合いで、力尽きた……');
        }
      }
      // わざ（場面ごとに少し速い）
      // わざは、カモに合った場面ほどよく効く（読めた人ほど、合うコース・天気を選べるので活きる。D098）
      const wz = e.waza;
      if (wz) {
        const best = bestSection(a);
        if (wz.includes('amekosha') && weather === 'ame') v += a.weather === 'ame' ? WAZA_FIT : WAZA_BASE;
        if (wz.includes('kazeyomi') && weather === 'kaze') v += a.weather === 'kaze' ? WAZA_FIT : WAZA_BASE;
        if (wz.includes('suashi') && prog > PHASE.late) v += lastKind === best ? WAZA_FIT : WAZA_BASE;
        if (wz.includes('dash') && prog < PHASE.start) v += course.segments[0]!.kind === best ? WAZA_FIT : WAZA_BASE;
        // 名人のわざは、その区間の得意の強さに比べて効く（得意 5 で 0、10 で +0.05）
        if (wz.includes('idaten') && sec === 'run') v += Math.max(0, MEIJIN.per * (a.run - MEIJIN.from));
        if (wz.includes('mizukaki') && sec === 'swim') v += Math.max(0, MEIJIN.per * (a.swim - MEIJIN.from));
        if (wz.includes('tsubasa') && sec === 'fly') v += Math.max(0, MEIJIN.per * (a.fly - MEIJIN.from));
        if (wz.includes('serikachi') && prog > PHASE.duel && nearest(i, true) <= DUEL_GAP) v += SERIKACHI_SPEED;
      }
      // くせのない出遅れ（D236）: 出遅れぐせと同じ遅れと追い上げ（出遅れぐせがあれば、そちらだけ）
      if (slipped[i] && !e.kuse?.includes('deokure')) {
        if (prog < PHASE.start) v -= KUSE_HIT * DEOKURE_V3.start;
        else if (prog < PHASE.duel && rankNow[i]! >= n / 2) v += KUSE_HIT * DEOKURE_V3.catchUp;
        if (e.isPlayer && !talked.has(`${i}:slip`)) {
          talked.add(`${i}:slip`);
          say(t, 'kitsune', `${name(i)}、出遅れた！`, i);
        }
      }
      // 悪いくせ（D113。場面ごとに少し遅い）
      const ks = e.kuse;
      if (ks) {
        const deokureV3 = rules >= DEOKURE_FIX_RULES;
        if (ks.includes('deokure') && prog < PHASE.start) v -= KUSE_HIT * (deokureV3 ? DEOKURE_V3.start : KUSE_RATE.deokure);
        if (deokureV3 && ks.includes('deokure') && prog >= PHASE.start && prog < PHASE.duel && rankNow[i]! >= n / 2) {
          v += KUSE_HIT * DEOKURE_V3.catchUp;
          if (e.isPlayer && !talked.has(`${i}:deokure`)) {
            talked.add(`${i}:deokure`);
            say(t, 'kuma', `${name(i)}、出遅れから追い上げている`, i);
          }
        }
        if (ks.includes('batekuse') && prog > PHASE.late) v -= KUSE_HIT;
        if (ks.includes('amegirai') && weather === 'ame') v -= KUSE_HIT * KUSE_RATE.amegirai;
        if (ks.includes('kiokure') && nearest(i, true) <= 1) v -= KUSE_HIT;
        // よそ見は、ときどき（乱数を使わず、時刻と枠で決める。ほかのカモの走りを変えない）
        if (ks.includes('yosomi') && (t * YOSOMI.tickMul + i * YOSOMI.indexMul) % YOSOMI.cycle < YOSOMI.span) v -= KUSE_HIT * KUSE_RATE.yosomi;
      }
      // 気質の手がかり（自分のカモだけ）
      if (t === TALK_TICK.temper) {
        if (K >= 1) sayStat(t, 'kuma', i, 'temper', 1, '気合十分の飛び出し！');
        if (K <= -1) sayStat(t, 'kitsune', i, 'temper', -1, 'おっとりしたスタート');
      }
      if (t === TALK_TICK.wits) {
        if (S >= 1) sayStat(t, 'kuma', i, 'wits', 1, e.tactic && e.tactic !== 'jizai' ? '作戦どおりの、かしこい走り' : 'まわりをよく見て走っている');
        if (S <= -1) sayStat(t, 'kitsune', i, 'wits', -1, e.tactic && e.tactic !== 'jizai' ? '作戦を忘れて、まっすぐ走っている' : 'わき目もふらず、まっしぐら');
      }
      if (sec === 'fly' && W <= -1) sayStat(t, 'kuma', i, 'weight', -1, '体が軽くて、空ですいすい！');
      if (sec === 'fly' && W >= 1) sayStat(t, 'kitsune', i, 'weight', 1, '体が重くて、なかなか高く飛べない');
      if (prog > PHASE.final && K >= 1 && rankNow[i]! >= 2) sayStat(t, 'kitsune', i, 'temper', 1, '飛ばしすぎて、脚が残っていない？');
      if (prog > PHASE.final && K <= -1 && rankNow[i]! <= 2) sayStat(t, 'kuma', i, 'temper', -1, '最後まで脚を残している！');
      // 性格
      if (hasTrait(a, 'ochoshi')) v += rankNow[i] === 0 ? TRAIT_SPEED.ochoshiLead : rankNow[i]! >= OCHOSHI_BACK_RANK ? TRAIT_SPEED.ochoshiBack : 0;
      if (hasTrait(a, 'medachi') && sec === 'run') v += TRAIT_SPEED.medachi;
      if (hasTrait(a, 'nonbiri')) v += prog < PHASE.early ? TRAIT_SPEED.nonbiriEarly : prog > PHASE.late ? TRAIT_SPEED.nonbiriLate : 0;
      if (hasTrait(a, 'kowagari') && weather === 'kaze') v -= TRAIT_SPEED.kowagariKaze;
      if (hasTrait(a, 'sabishigari')) {
        const near = nearest(i, false);
        v += near <= SABISHIGARI.near ? TRAIT_SPEED.sabishigariNear : near > SABISHIGARI.far ? TRAIT_SPEED.sabishigariFar : 0;
        if (near > SABISHIGARI.alone && t > SABISHIGARI.from) {
          if (!talked.has(`${i}:sabishigari`)) effects.push({ i, kind: 'sweat', from: t, to: t + NOTE_TICKS });
          sayTrait(t, 'kitsune', i, 'sabishigari', 'ひとりぼっちで元気がない……');
        }
      }
      // 版5（D287）・2026-11-24 からの予想レースなど（D289）: その区間のみんなの平均の速さからの差を縮める（並びの変わり方はそのままで、開きだけ小さく）
      if (gapScale !== 1) {
        // 版8（D327）: 直線では縮め方をゆるめる（直線で力の差が出る。ゴールで全員が団子にならない）
        const late = pace !== null && prog > STRETCH;
        const d = (v - gapRef[sec]) * (late ? PACE_STRETCH_GAP : gapScale);
        // 頭打ち（D305）: 大きく離れた能力ほど、速さの差が伸びない（版8の直線は、頭打ちもゆるめる）
        const cap = late ? PACE_STRETCH_CAP : SPEED_GAP_CAP;
        v = gapRef[sec] + (speedCap ? cap * Math.tanh(d / cap) : d);
      }
      // 版7（D319）: 作戦の位置どり。前半で作戦どおりの位置へ動き、直線でもとにもどる（差し引きゼロなので、勝ち負けのつり合いは版6のまま。差を縮める計算のあとに足すので、見える）
      if (tacticShape >= TACTIC_SHAPE_RULES) {
        const off = pace ? paceOffset(e.tactic, prog, raceLen, pace, a.stamina, finalKind) : tacticOffset(e.tactic, prog, raceLen);
        v += off - shapeOff[i]!;
        shapeOff[i] = off;
      }
      // 版9（D331）: 苦手な区間では、低いぶんだけ余計に遅れる。自分のカモなら、1レースに1回だけ実況
      if (tacticShape >= WEAK_RULES) {
        const short = WEAK.below - a[sec];
        if (short > 0) {
          v -= WEAK.per * Math.min(short, WEAK.cap);
          if (e.isPlayer && short >= WEAK.talk && !weakSaid) {
            weakSaid = true;
            say(t, 'kitsune', `${name(i)}、${SECTION_LABEL[sec]}でもたついている……`, i);
          }
        }
      }
      // 版8（D327）: スタミナの減り。使いきったら、そこから遅くなる（ばてる）
      if (pace) {
        // 末脚: 直線に入ったら、ゴールまでに要る分より多いスタミナを、ゴールまでに使いきって前に出る
        if (prog > STRETCH && spurtFrom[i]! < 0) {
          spurtFrom[i] = prog;
          spurtPlan[i] = Math.min(SPURT_CAP[pace], Math.max(0, gauge[i]! - (1 - prog) * burn[i]! - SPURT.reserve));
          // 前の2羽にいるカモは脚をためていないので言わない（D330。先頭のカモに「ためた脚」はうそになる）
          if (e.isPlayer && spurtPlan[i]! >= SPURT.talk && rankNow[i]! >= SPURT_TALK_RANK) say(t, 'kuma', `${name(i)}、ためた脚で末脚を伸ばす！`, i);
        }
        // 前が壁: 末脚が止まり（壁のあいだの進みは、末脚に数えない）、少し遅くなる
        if (walledNow[i] && spurtFrom[i]! >= 0) {
          wallLost[i] = wallLost[i]! + prog - lastProg[i]!;
          v -= WALL.slow;
          if (walledTicks[i] === 0 && e.isPlayer) say(t, 'kitsune', `${name(i)}、前が壁！ 抜け出せない`, i);
          walledTicks[i] = walledTicks[i]! + 1;
        }
        lastProg[i] = prog;
        if (spurtPlan[i]! > 0) {
          const from = spurtFrom[i]!;
          const off = spurtPlan[i]! * Math.min(1, Math.max(0, (prog - from - wallLost[i]!) / (1 - from))) * spurtScale;
          v += off - spurtOff[i]!;
          gauge[i] = gauge[i]! - (off - spurtOff[i]!) / spurtScale;
          spurtOff[i] = off;
        }
        if (gauge[i]! <= 0) v -= GAUGE.spentSlow;
        gauge[i] = gauge[i]! - (Math.max(0, v) / raceLen) * burn[i]!;
        if (gauge[i]! <= 0 && spentAt[i]! < 0) {
          spentAt[i] = t;
          effects.push({ i, kind: 'sweat', from: t, to: t + NOTE_TICKS });
          if (e.isPlayer) say(t, 'kitsune', `${name(i)}、スタミナが切れた！ 脚が止まる`, i);
          else if (rankNow[i]! <= 1 && !leadSpentSaid) {
            leadSpentSaid = true;
            say(t, 'kuma', `${name(i)}、前でスタミナが切れた！`, i);
          }
        }
      }
      if (t < fireUntil[i]!) v += FIRE.speed;
      // 版6・11/25 からの予想レースなど（D307）: 開きを縮めたぶん、ハプニングで遅くなる・止まる分も小さく（当たると勝てない、にしない）
      const soft = speedCap ? HAP_SOFT : 1;
      if (t < slowUntil[i]!) v *= 1 - (1 - slowRate[i]!) * soft;
      if (t < stopUntil[i]!) v -= (v - STOP_SPEED) * soft;
      if (t < boostUntil[i]!) v += BOOST_SPEED;
      if (hasTrait(a, 'oikomi') && pos[i]! >= bounds[bounds.length - 2]! && rankNow[i]! >= 2) {
        v += TRAIT_SPEED.oikomi;
        if (rankNow[i]! <= OIKOMI_TALK_RANK) sayTrait(t, 'kuma', i, 'oikomi', '後ろから一気に追いこんでくる！');
      }
      if (hasTrait(a, 'medachi') && sec === 'run' && t > MEDACHI_TALK.from && t % MEDACHI_TALK.cycle === i * MEDACHI_TALK.laneStep) {
        if (!talked.has(`${i}:medachi`)) effects.push({ i, kind: 'note', from: t, to: t + NOTE_TICKS });
        sayTrait(t, 'kuma', i, 'medachi', '観客に手を振って張り切っている！');
      }
      if (hasTrait(a, 'ochoshi') && rankNow[i] === 0 && t > OCHOSHI_TALK_FROM) {
        if (!talked.has(`${i}:ochoshi`)) effects.push({ i, kind: 'note', from: t, to: t + NOTE_TICKS });
        sayTrait(t, 'kuma', i, 'ochoshi', '先頭に立ってノリノリ！');
      }
      if (hasTrait(a, 'majime') && t === TALK_TICK.majime) sayTrait(t, 'kuma', i, 'majime', 'いつもどおりの、安定した走り');
      const before = pos[i]!;
      pos[i] = before + Math.max(MIN_STEP, v);
      // 障害物（D198）: そのレーンを通ったら、飛びこえるか、転ぶ（賢いほど転びにくい）
      obstacles.forEach((ob, k) => {
        if (!(before < ob.pos && pos[i]! >= ob.pos) || Math.abs(lat[i]! - ob.lat) >= OBSTACLE.half) return;
        if (ro() < OBSTACLE.trip - OBSTACLE.wits * statOf(a, 'wits')) {
          stopUntil[i] = Math.max(stopUntil[i]!, t + OBSTACLE.ticks);
          effects.push({ i, kind: 'trip', from: t, to: t + OBSTACLE.ticks });
          say(t, 'kitsune', pickTalk(TALK_TRIP[ob.kind], seed, 'trip', k, i)(name(i)), i, undefined, 'trip');
        } else {
          effects.push({ i, kind: 'hop', from: t, to: t + OBSTACLE.hop });
          if (e.isPlayer) say(t, 'kuma', TALK_HOP[ob.kind](name(i)), i);
        }
      });
      // 区間の途中のハプニング（D296。版5）
      for (const z of zoneEvents) {
        if (z.i !== i || !(before < z.at && pos[i]! >= z.at)) continue;
        if (z.kind === 'pan') {
          stopUntil[i] = t + panTicks;
          effects.push({ i, kind: 'pan', from: t, to: t + panTicks });
          sayTrait(t, 'kitsune', i, 'kuishinbo', 'パンくずに一直線！', 'pan');
        } else {
          slowUntil[i] = t + MAIGO.ticks;
          slowRate[i] = MAIGO.rate;
          effects.push({ i, kind: 'maigo', from: t, to: t + MAIGO.ticks });
          sayTrait(t + 2, 'kitsune', i, 'maigo', '空でくるくる……迷子になってる！', 'maigo');
        }
      }
      // 区間の境目
      bounds.forEach((line, s) => {
        if (!(before < line && pos[i]! >= line)) return;
        const frac = t + (line - before) / (pos[i]! - before);
        cross[i]![s] = frac;
        if (s === bounds.length - 1) {
          finish[i] = frac;
          return;
        }
        const next = course.segments[s + 1]!.kind;
        if (rules < MID_ZONE_RULES && next === 'swim' && hasTrait(a, 'kuishinbo') && r() < KUISHINBO.chance) {
          stopUntil[i] = t + panTicks;
          effects.push({ i, kind: 'pan', from: t, to: t + panTicks });
          sayTrait(t, 'kitsune', i, 'kuishinbo', 'パンくずに一直線！', 'pan');
        }
        if (rules < MID_ZONE_RULES && next === 'fly' && hasTrait(a, 'maigo') && r() < MAIGO.chance * (1 - MAIGO.wits * statOf(a, 'wits'))) {
          slowUntil[i] = t + MAIGO.ticks;
          slowRate[i] = MAIGO.rate;
          effects.push({ i, kind: 'maigo', from: t, to: t + MAIGO.ticks });
          sayTrait(t + 2, 'kitsune', i, 'maigo', '空でくるくる……迷子になってる！', 'maigo');
        }
        if (next === 'fly' && hasTrait(a, 'kowagari') && r() < KOWAGARI.chance * (1 - KOWAGARI.wits * statOf(a, 'wits'))) {
          slowUntil[i] = t + KOWAGARI.ticks;
          slowRate[i] = KOWAGARI.rate;
          effects.push({ i, kind: 'sweat', from: t, to: t + KOWAGARI.sweat });
          sayTrait(t + 1, 'kitsune', i, 'kowagari', '飛び立つのをためらった……', 'sweat');
        }
      });
      // 天気のハプニング（1レースに1回まで）
      if (weather === 'ame' && !slipDone && sec === 'run' && pos[i]! > SLIP.from && r() < SLIP.chance && a.weather !== 'ame') {
        slipDone = true;
        slowUntil[i] = t + SLIP.ticks;
        slowRate[i] = SLIP.rate;
        effects.push({ i, kind: 'slip', from: t, to: t + SLIP.ticks });
        say(t, 'kitsune', `${name(i)}、水たまりでつるっと！`, undefined, undefined, 'slip');
      }
      if (weather === 'kaze' && !gustDone && sec === 'fly' && r() < GUST.chance) {
        gustDone = true;
        const lucky =
          !!e.waza?.includes('kazeyomi') || (!hasTrait(a, 'kowagari') && (a.weather === 'kaze' || r() < GUST.lucky + GUST.luckyWits * statOf(a, 'wits')));
        if (lucky) boostUntil[i] = t + GUST.ticks;
        else {
          slowUntil[i] = t + GUST.ticks;
          // おもいほど、押し戻されても止まりにくい
          slowRate[i] = GUST.slow + GUST.slowWeight * statOf(a, 'weight');
        }
        if (!lucky && statOf(a, 'weight') <= -1) sayStat(t + 1, 'kitsune', i, 'weight', -1, '軽くて、風にあおられた！');
        if (statOf(a, 'weight') >= 1) sayStat(t + 1, 'kuma', i, 'weight', 1, 'どっしりしていて、突風にもぶれない');
        effects.push({ i, kind: 'gust', from: t, to: t + GUST.ticks });
        say(t, lucky ? 'kuma' : 'kitsune', `突風！ ${name(i)}、${lucky ? '風に乗ってぐんぐん前へ！' : '押し戻された！'}`, undefined, undefined, 'gust');
      }
    }
    // 先頭の入れ替わり
    const rank = rankOf();
    // 負けずぎらい: 抜かれたら火がつく
    for (let i = 0; i < n; i++) {
      if (finish[i] !== Infinity || t < FIRE.from || !hasTrait(entrants[i]!.ability, 'makezugirai')) continue;
      if (rank[i]! > rankNow[i]! && t >= fireUntil[i]!) {
        fireUntil[i] = t + FIRE.ticks;
        effects.push({ i, kind: 'fire', from: t, to: t + FIRE.ticks });
        sayTrait(t, 'kuma', i, 'makezugirai', '抜かれて火がついた！', 'fire');
      }
    }
    const lead = rank.indexOf(0);
    if (lead !== leader && t - lastLeaderTalk > LEADER_TALK.gap && t > LEADER_TALK.from && finish.every((f) => f === Infinity)) {
      say(t, 'kuma', pickTalk(TALK_LEAD, seed, 'lead', t)(name(lead)));
      lastLeaderTalk = t;
    }
    leader = lead;
    // 最後の直線: 先行が多いと、前がばてる（差しの出番）
    // 版8（D327）: 前半の終わりに、ペースを実況する（スローなら前が楽・ハイなら前が苦しい）
    if (pace && !paceSaid && Math.max(...pos) >= raceLen * PACE_TALK_AT && finish.every((f) => f === Infinity)) {
      paceSaid = true;
      say(t, 'kitsune', PACE_TALK[pace]);
    }
    if (!pace && !paceTalked && senkoCount >= 2 && Math.max(...pos) >= raceLen * STRETCH && finish.every((f) => f === Infinity)) {
      paceTalked = true;
      say(t, 'kitsune', pickTalk(TALK_PACE, seed, 'pace'));
    }
    // 追い上げ（中盤に4番手以下だったカモが、終盤に2番手以内へ。1レース1回。得意な区間なら、そう言う。読みの手がかりにもなる）
    if (!chaseTalked && finish.every((f) => f === Infinity)) {
      for (let i = 0; i < n; i++) {
        const p = pos[i]! / raceLen;
        if (p > CHASE_TALK.mid && backAt[i] === undefined) backAt[i] = rank[i]!;
        if (p > CHASE_TALK.late && (backAt[i] ?? 0) >= CHASE_TALK.backRank && rank[i]! <= 1) {
          chaseTalked = true;
          const k = kindAt(course, pos[i]!);
          say(
            t,
            'kuma',
            isCloser(entrants[i]!.tactic)
              ? pickTalk(TALK_SASHI, seed, 'chase', i)(name(i))
              : entrants[i]!.ability[k] >= CHASE_TALK.good
                ? pickTalk(TALK_CHASE_GOOD, seed, 'chase', i)(name(i), SECTION_LABEL[k])
                : pickTalk(TALK_CHASE, seed, 'chase', i)(name(i)),
          );
          break;
        }
      }
    }
    // 区間の切り替わり（先頭が境目を越えたとき）
    bounds.slice(0, -1).forEach((line, s) => {
      if (!talkedBound[s] && pos[lead]! >= line) {
        talkedBound[s] = true;
        say(t, 'kuma', `先頭が${pickTalk(TALK_ENTER[course.segments[s + 1]!.kind], seed, 'enter', s)}`);
      }
    });
    // 区間の中で順位を大きく上げた・下げた（全員がその区間を抜けたときに一度だけ判定）
    for (let s = 0; s < bounds.length - 1; s++) {
      if (rankAtBound.length === s + 1 && cross.every((c) => c[s]! !== Infinity)) {
        const order = [...cross.keys()].sort((x, y) => cross[x]![s]! - cross[y]![s]!);
        const now = new Array<number>(n);
        order.forEach((i, k) => (now[i] = k));
        rankAtBound.push(now);
        const prev = rankAtBound[s]!;
        const lab = SECTION_LABEL[course.segments[s]!.kind];
        // 1区間目は、スタートの並び（＝枠の順）と比べても意味がないので言わない
        if (s === 0) continue;
        for (let i = 0; i < n; i++) {
          const gain = prev[i]! - now[i]!;
          if (gain >= SECTION_MOVE_TALK) say(t, 'kuma', pickTalk(TALK_GAIN, seed, 'gain', s, i)(name(i), lab, gain));
          if (gain <= -SECTION_MOVE_TALK) say(t, 'kitsune', pickTalk(TALK_FADE, seed, 'fade', s, i)(name(i), lab));
        }
      }
    }
  }
  if (record) {
    track.push([...pos]);
    latTrack.push([...lat]);
  }
  const order = [...finish.keys()].sort((a, b) => finish[a]! - finish[b]!);
  // 1着のゴール。2着との差で言いまわしを変える（くちばしの差・ふつう・ぶっちぎり。D197）
  const margin = n > 1 ? finish[order[1]!]! - finish[order[0]!]! : Infinity;
  const goalKind = margin < GOAL_MARGIN.close ? 'close' : margin > GOAL_MARGIN.big ? 'big' : 'normal';
  say(Math.ceil(finish[order[0]!]!), 'kuma', pickTalk(TALK_GOAL[goalKind], seed, 'goal')(name(order[0]!)));
  const splits = cross.map((c) => {
    const out = [0, 0, 0];
    let prev = 0;
    course.segments.forEach((s, k) => {
      out[SECTIONS.indexOf(s.kind)]! += c[k]! - prev;
      prev = c[k]!;
    });
    return out.map((x) => Math.round((x / TICKS_PER_SEC) * SPLIT_ROUND) / SPLIT_ROUND);
  });
  const table = cross.map((c) => {
    const out = [0, 0, 0];
    let prev = 0;
    course.segments.forEach((s, k) => {
      const at = Math.round((c[k]! / TICKS_PER_SEC) * SPLIT_ROUND);
      out[SECTIONS.indexOf(s.kind)]! += at - prev;
      prev = at;
    });
    return out.map((x) => x / SPLIT_ROUND);
  });
  events.sort((a, b) => a.tick - b.tick);
  return {
    track,
    lat: latTrack,
    order,
    finish,
    splits,
    table,
    events,
    effects,
    obstacles,
    len: raceLen,
    ...(rules >= TACTIC_WITS_RULES ? { forgot } : {}),
    ...(pace ? { pace, staminaLeft: gauge.map((x) => Math.max(0, x)), spentAt, walled: walledTicks } : {}),
  };
}

// ---------------------------------------------------------------- 新聞の印と、決勝の賭け

/** 新聞の見積もり: 持久力1あたりの点（stamina）、記者の読み違いの幅（noise）、自分のカモを見るときの持久力（卵の平均 playerStamina）。 */
const PAPER = { stamina: 0.4, noise: 6, playerStamina: 5.5 } as const;
/** 印の点に足す戦績の重み（D240。勝ちの割合（(勝ち+1)/(戦数+2)）にかける）。 */
const PAPER_RECORD = 8;

/**
 * 新聞の印（◎○▲△）。コースに合わせた能力の見積もりに、記者の読み違い（乱れ）を足して順位を付ける。くせと得意な天気は知らない。
 */
export function newspaperMarks(entrants: readonly Entrant[], seed: number, course: Course = COURSES[0]!): string[] {
  const r = rng(seed);
  // 自分のカモ（isPlayer）は、隠れた得意を印から読めないように、区間の合計を3つに等しく分けた平らな能力で見る（持久力も卵の平均。D140）
  const view = (e: Entrant): Pick<Ability, 'run' | 'swim' | 'fly' | 'stamina'> => {
    if (!e.isPlayer) return e.ability;
    const avg = (e.ability.run + e.ability.swim + e.ability.fly) / SECTIONS.length;
    return { run: avg, swim: avg, fly: avg, stamina: PAPER.playerStamina };
  };
  const score = entrants.map((e) => {
    const a = view(e);
    // 戦績のある出走表（版3。D240）は、勝ちの割合のよいカモほど点が高い（見物人も戦績を見て賭ける）
    const form = e.record ? (PAPER_RECORD * (e.record.wins + 1)) / (e.record.runs + 2) : 0;
    return course.segments.reduce((s, g) => s + a[g.kind] * (g.len / 100), 0) + a.stamina * PAPER.stamina + form + (r() - RAND_CENTER) * PAPER.noise;
  });
  const idx = [...score.keys()].sort((a, b) => score[b]! - score[a]!);
  const marks = new Array<string>(entrants.length).fill('');
  ['◎', '○', '▲', '△'].forEach((m, k) => (marks[idx[k]!] = m));
  return marks;
}

/** 呼び水（運営が各カモに置く pt）。 */
export const FINAL_SEED = 100;

/**
 * 見物人の賭け方: 印ごとの人気の重み（markWeight）と印なしの重み（noMark）、
 * ひとりずつの気分のぶれ（重みに whimBase ＋ 0〜1 をかける）、賭ける pt（stakeUnit の 1〜stakeSteps 倍）。
 */
const CROWD: { markWeight: Partial<Record<string, number>>; noMark: number; whimBase: number; stakeUnit: number; stakeSteps: number } = {
  markWeight: { '◎': 40, '○': 24, '▲': 14, '△': 9 },
  noMark: 4,
  whimBase: 0.5,
  stakeUnit: 10,
  stakeSteps: 10,
};

/**
 * 見物人の賭け（試作では仮の300人。本番は実際の参加者）。印の重いカモほど人気になる。
 * @returns カモごとの賭けた pt と人数
 */
export function crowdBets(marks: readonly string[], seed: number, people = 300): { stakes: number[]; counts: number[] } {
  const r = rng(seed);
  const weight = marks.map((m) => CROWD.markWeight[m] ?? CROWD.noMark);
  const stakes = new Array<number>(marks.length).fill(0);
  const counts = new Array<number>(marks.length).fill(0);
  for (let p = 0; p < people; p++) {
    const w = weight.map((x) => x * (CROWD.whimBase + r()));
    const total = w.reduce((a, b) => a + b, 0);
    let x = r() * total;
    let pick = 0;
    while (x > w[pick]! && pick < w.length - 1) x -= w[pick++]!;
    stakes[pick]! += CROWD.stakeUnit * (1 + Math.floor(r() * CROWD.stakeSteps));
    counts[pick]! += 1;
  }
  return { stakes, counts };
}

/** 倍率を 0.1 倍で丸めるための数。 */
const ODDS_ROUND = 10;

/** パリミュチュエルの倍率（呼び水込み・配当に含む）。 */
export function parimutuelOdds(stakes: readonly number[]): number[] {
  const pool = stakes.reduce((a, b) => a + b, 0) + FINAL_SEED * stakes.length;
  return stakes.map((s) => Math.max(1, Math.round((pool / (s + FINAL_SEED)) * ODDS_ROUND) / ODDS_ROUND));
}

// ---------------------------------------------------------------- 現役生活（未勝利戦 → トーナメント → 引退）

/**
 * クラス（D109。持ち主の「未勝利脱出後は L → G3 → G2 → G1」）。中の名前は前のまま（yosen = L、junkessho = G3、g2 = G2、kessho = G1）。
 * 記録（DB の stage）にも、この名前が残る。
 */
export type Stage = 'maiden' | 'yosen' | 'junkessho' | 'g2' | 'kessho' | 'retired';
export const STAGE_LABEL: Record<Stage, string> = { maiden: '未勝利戦', yosen: 'L', junkessho: 'G3', g2: 'G2', kessho: 'G1', retired: '引退' };
/**
 * 1シーズンのレースの数（D106。1週間・1日1戦。持ち主の「1シーズンを1週間・7戦にして毎日来る習慣に」）。負けても引退せず、7戦を走る。
 * 未勝利戦と L は1着で上のクラスへ。重賞（G3・G2）は収得賞金が G1_LINE たまると G1 へ（D112）。G1 は1着で優勝（そこでシーズン終わり）。
 */
export const SEASON_RACES = 7;
/**
 * 今日の卵（1日で走る。D147）の引退の決まり（持ち主の「1日で7〜10戦」「重賞で4着以下を連続で取ったら引退」「L は4着以下を3連続で引退」）:
 * 未勝利戦は7戦で勝てなければ引退。L は4着以下が3回続いたら、重賞（G3・G2）は2回続いたら引退（同じクラスの中で数え、上がったら数え直す）。
 * G1 はその夜の KAMO CUP の1戦で終わり（勝てば優勝）。どのクラスでも1日 DAY_RACES_MAX 戦まで。おかわりの卵は今までどおり SEASON_RACES 戦。
 */
export const DAY_RACES_MAX = 10;
/** 「大負け」の着順（この着順より下が続くと引退）。 */
export const DAY_OUT_PLACE = 4;
/** 引退までの連続の回数（L・重賞）。 */
export const DAY_OUT_STREAK: Partial<Record<Stage, number>> = { yosen: 3, junkessho: 2 };
/**
 * 引退を急にしない決まりの版（D299。持ち主の「2連続で4着以下→引退で、急に引退するかんじにしない」「重賞勝ちのカモは6着以下を取ると引退」
 * 「8戦目、10戦目、15戦目みたいな感じにしなくていい」）。版5は、成長の型の戦数（衰えきる戦数）では引退しない。
 */
const RESULT_RETIRE_RULES = 5;
/** 版5の、4着以下が続いたら引退する回数（重賞を勝っていないカモ。L・重賞・G1 のクラスで同じ）。 */
const OUT_STREAK_V5: Partial<Record<Stage, number>> = { yosen: 3, junkessho: 3, kessho: 3 };
/** 版5の、重賞を勝ったカモが引退する着順（この着順より下を1回とったら）。 */
const GRADED_WINNER_OUT_PLACE = 6;
/** 引退が成績だけで決まる（衰えきる戦数で引退しない）カモか（D299。画面の説明に使う）。 */
export function retireByResults(c: Pick<Career, 'date'>): boolean {
  return rulesFor(c.date) >= RESULT_RETIRE_RULES;
}

/** 4着以下が続いたら引退する回数（そのクラス。0 なら続いても引退しない）。版5は3回（D299）。 */
export function outStreakNeed(c: Pick<Career, 'date' | 'stage'>): number {
  return (retireByResults(c) ? OUT_STREAK_V5[c.stage] : DAY_OUT_STREAK[c.stage]) ?? 0;
}

/** 重賞を勝ったことのあるカモか（D299。版5は6着以下で引退）。 */
export function gradedWinner(c: Pick<Career, 'races'>): boolean {
  return wonGraded(c.races);
}

/** 重賞（G3・G2・G1）を勝ったことがあるか（D299）。 */
function wonGraded(races: readonly Pick<RaceRecord, 'stage' | 'place'>[]): boolean {
  return races.some((r) => r.place === 1 && (r.stage === 'junkessho' || r.stage === 'g2' || r.stage === 'kessho'));
}

/** 同じクラスの中で、最後から何回続けて DAY_OUT_PLACE 着以下か（重賞は G3・G2 をまとめて数える）。 */
function outStreak(races: readonly Pick<RaceRecord, 'stage' | 'place'>[], stage: Stage): number {
  const same = (s: Stage) => (stage === 'junkessho' ? s === 'junkessho' || s === 'g2' : s === stage);
  let n = 0;
  for (let k = races.length - 1; k >= 0 && same(races[k]!.stage) && races[k]!.place >= DAY_OUT_PLACE; k--) n++;
  return n;
}
/** 4着以下の続きを、レースの格ではなく、そのときのクラスで数える決まりの版（D311。版5までは格上のレースで数え直しになっていた）。 */
const OUT_RUN_RULES = 6;
/** 引退の理由に「4着以下が続いた」と出す回数（版6。OUT_STREAK_V5 の回数）。 */
const OUT_RUN_NOTE = 3;

/** いまのクラスで、4着以下が続いている回数（画面の「あと何回で引退」に使う。版6は格上・格下のレースも数える。D311）。 */
export function outStreakOf(c: Career): number {
  if (rulesOf(c) >= OUT_RUN_RULES) return c.outRun ?? 0;
  return outStreak(c.races, c.stage);
}

/**
 * 決まりの版（D117）。公開したあとに決まりを変えるときは、新しい版を、次の月曜からの週に足す（週の途中のシーズンは、始めた週の版のまま再現する）。
 * 画面とサーバーは、どちらも週（卵の日付）から版を決めるので、同じ結果になる。古い画面のまま新しい版の週になったら、画面が開き直しを頼む（/api/kamo/me の rules）。
 * 新しい決まりのコードは `rulesOf(c) >= 2` のように版で分ける（古い版のコードは、その版の週がすべて終わるまで消さない）。
 */
export const RULES: readonly { version: number; from: string }[] = [
  { version: 1, from: '2026-01-05' },
  // 版2（D198・D202・D204）: 育成レースに障害物（陸の石・水の流木）。未勝利戦にも作戦。今日の卵は1日の上限なし・成長の型と衰え・自分で引退・格上挑戦・G1 のあとも走る
  { version: 2, from: '2026-11-16' },
  // 版3（D216）: コースが増える（水だけ・陸だけ・空だけ・空のない・交互など）
  { version: 3, from: '2026-11-22' },
  // 版4（D273）: 同じクラスの CPU の強さをそろえ、その日の調子のぶれを大きくする（能力の差がそのまま着順になりすぎていた）。
  // 版5を同じ日から始めた（D300）ので、版4だけの日はない（版4の中身は版5に入っている）
  { version: 4, from: '2026-11-24' },
  // 版5（D277〜D299）: エサの好み・くせが直る・作戦と開き・ライバルの戦績・コースの距離・会心の調教・わざ・区間の途中のハプニング・引退の決まり。
  // 持ち主の「11/24の0時でやればいいんじゃないですか？」で、11/25 から 11/24 に早めた（D300。11/24 の卵はまだだれも走っていない）
  { version: 5, from: '2026-11-24' },
  // 版6（D305・D306）: 能力の差が距離に出すぎないよう、速さの差を頭打ちに。条件のゆるいわざ（スタートダッシュ・ラストスパート）を決まりきらないように。
  // 版5の 11/24 0時に間に合わなかったので、11/25 の卵から（D306）
  { version: 6, from: '2026-11-25' },
  // 版7（D319）: 作戦の速さの足し引きを、速さの差を縮める計算のあとに足す（版5・版6は作戦の分まで縮めて、作戦で動きが変わらなくなっていた）
  { version: 7, from: '2026-11-26' },
  // 版8（D327）: レースのペース（スロー・平均・ハイ）。直線で、スローなら前が残り、ハイなら前がばてて後ろが伸びる（ゴールで全員がもとの位置にもどるのをやめる）
  { version: 8, from: '2026-11-27' },
  // 版9（D331）: 苦手な区間では、低いぶんだけ余計に遅れる。苦手な区間ほど、調教で残る伸びが大きい（苦手を鍛える意味）
  { version: 9, from: '2026-11-28' },
];
/** いちばん新しい版（この画面・サーバーが知っている版）。 */
export const RULES_LATEST = RULES[RULES.length - 1]!.version;
/** その日付（卵の日）の決まりの版。 */
export function rulesFor(date: string): number {
  let v = 1;
  for (const r of RULES) if (r.from <= date) v = r.version;
  return v;
}
/** そのカモの決まりの版。 */
export const rulesOf = (c: Pick<Career, 'date'>): number => rulesFor(c.date);
/** 未勝利戦にも作戦が入る決まりの版（D202）。 */
const MAIDEN_TACTIC_RULES = 2;
/**
 * 今日の卵の一生が版2の決まりか（D204: 1日の上限なし・成長の型と衰え・自分で引退・格上挑戦・G1 のあとも走る）。
 * 版2の日は、引退したあとに割る2羽目からの卵（D213）も同じ決まり。版1の日のおかわりの卵（D207 で外した）は前の決まりのまま。
 */
const CAREER_RULES = 2;
/** 1日に何羽でも今日の卵になる始まりの日（D213。版2の始まりの日。これより前のおかわりの卵の記録は、順位や親に入れない）。 */
export const ALL_EGGS_FROM = RULES.find((r) => r.version >= CAREER_RULES)!.from;
/** そのカモが版2の一生の決まりで走るか（版2の日は、何羽目の卵でも）。 */
export function careerV2(c: Pick<Career, 'date' | 'eggNo'>): boolean {
  return rulesOf(c) >= CAREER_RULES;
}

/**
 * 順位・人と比べる上位〇%・KAMO CUP（SG）の出場を、その日の1羽目（みんなと同じ出走表の今日の卵）だけにする日（D221）。
 * 持ち主が選んだ案（docs/balance-2026-11-21.md の案A）: 卵を割るほど順位が上がり、読みのうまさより遊んだ時間で決まっていた。2羽目からは、おかわりとして何羽でも遊べる。
 */
export const FIRST_EGG_RANK_FROM = '2026-11-22';
/** 2羽目からの賞金のうち、手もちの pt に入る分（賞金をこの数で割る。3分の1。D221 の案D）。 */
const EXTRA_EGG_PRIZE_DIV = 3;

/** その卵のカモが、順位・上位〇%・KAMO CUP（SG）に数えられるか（D221。前の日は何羽目でも）。 */
export function countsForRank(date: string, eggNo: number): boolean {
  return eggNo === 0 || date < FIRST_EGG_RANK_FROM;
}

/** 賞金のうち、手もちの pt に入る分（D221。2羽目からは3分の1、切り捨て。1戦ごとに入れるときは、一生の賞金どうしの差で入れると端数がたまらない）。 */
export function prizePt(date: string, eggNo: number, prize: number): number {
  return countsForRank(date, eggNo) ? prize : Math.floor(prize / EXTRA_EGG_PRIZE_DIV);
}

/**
 * 早く勝ったら重賞へ・勝てなければ L へ（D224。持ち主の「1-2戦目で勝つと重賞クラスに上がれるように。競馬の2歳、3歳戦みたいな印象」
 * 「3,4,5戦目で勝てなかったら6戦目からはLに降格」）。決まりの版3（2026-11-23 の卵）から。
 */
const EARLY_STAKES_RULES = 3;
/** この戦目までに未勝利戦を勝てば、L をとばして重賞へ（戦）。 */
export const EARLY_STAKES_RACES = 2;
/** 早く重賞に上がったカモが、重賞で勝たないといけない最後の戦目（3〜この戦目。勝てなければ次から L）。 */
export const STAKES_TRIAL_LAST = 5;

/** 早く勝ったら重賞へ（D224）の決まりの日か。 */
export function earlyStakesRules(c: Pick<Career, 'date' | 'eggNo'>): boolean {
  return rulesOf(c) >= EARLY_STAKES_RULES;
}

/**
 * いまの1戦（races の最後）が、早く重賞に上がったカモの試しの戦（3〜5戦目）か。
 * 未勝利戦を1・2戦目で勝って重賞に上がり、まだ L に下がっていないカモの、3〜STAKES_TRIAL_LAST 戦目。
 */
function stakesTrial(c: Pick<Career, 'date' | 'eggNo'>, races: readonly Pick<RaceRecord, 'stage' | 'place'>[]): boolean {
  if (!earlyStakesRules(c)) return false;
  const n = races.length;
  if (n <= EARLY_STAKES_RACES || n > STAKES_TRIAL_LAST) return false;
  const firstWin = races.findIndex((r) => r.stage === 'maiden' && r.place === 1);
  return firstWin >= 0 && firstWin < EARLY_STAKES_RACES;
}

/** 未勝利戦を勝って上がったあとに、1着があるか（早く重賞に上がったカモが、重賞を勝ったか。D224）。 */
function wonSincePromotion(races: readonly Pick<RaceRecord, 'stage' | 'place'>[]): boolean {
  const firstWin = races.findIndex((r) => r.stage === 'maiden' && r.place === 1);
  return firstWin >= 0 && races.slice(firstWin + 1).some((r) => r.place === 1);
}

/**
 * KAMO CUP（D227。持ち主の「KAMOCUPはレジェンドCPUとかで埋めて」「出走権を獲得しました→出走→引退という流れ」）。決まりの版3（2026-11-23 の卵）から。
 * G1 を勝つと出走権。KAMO CUP は10羽立て。人のカモ（自動マッチングの相手）が足りない枠はレジェンドのカモ。走ったら引退。
 * 出るかは出走前に選べる（D257。持ち主の「G1に勝ったらKAMOCUPに出場しますか？というダイアログ」）。出ないなら G1・G2・G3 を走りつづけ、出る前に衰えきると出られずに引退。
 */
export const KAMO_CUP_RULES = 3;
/**
 * 衰えきる最後の1戦で G1 を勝ったカモは、引退の前に KAMO CUP の1戦だけ走れる（D265。持ち主の「引退レースでG1勝ったらKAMOCUPに出させてあげたいね」）。
 * この日の卵から（前の日の卵は、走った記録を同じに再現するため前のまま）。
 */
export const LAST_G1_CUP_FROM = '2026-11-23';
/** KAMO CUP の頭数。 */
export const KAMO_CUP_FIELD = 10;
/** レジェンドのカモの名前（KAMO CUP の空いた枠。名物のカモもふくむ）。 */
export const LEGEND_NAMES: readonly string[] = LEGENDS.map((l) => l.name);

/** KAMO CUP の決まりの日か（D227）。 */
function kamoCupRules(c: Pick<Career, 'date' | 'eggNo'>): boolean {
  return rulesOf(c) >= KAMO_CUP_RULES;
}

/** KAMO CUP の出走権があって、まだ走っていないか（G1 を勝った・版3の日。D227）。 */
export function hasKamoCupTicket(c: Career): boolean {
  return kamoCupRules(c) && c.stage !== 'retired' && c.races.some((r) => r.stage === 'kessho' && r.place === 1) && !c.races.some((r) => r.cup !== undefined);
}

/** 衰えきる戦数に届いていて、KAMO CUP だけが残っているか（D265。最後の1戦で G1 を勝ったカモ）。 */
export function kamoCupOnly(c: Career): boolean {
  return hasKamoCupTicket(c) && c.date >= LAST_G1_CUP_FROM && c.races.length >= GROWTH[growthOf(c)].life;
}

/** KAMO CUP の札（コース・天気は、そのカモの種で決める。D227）。 */
function kamoCupOption(c: Career, playerKey: string): RaceOption {
  const card = `kamocup:${playerKey}:${c.date}:${c.eggNo}`;
  const r = rng(hashSeed(card));
  const pool = coursesFor(c.date);
  const course = pool[Math.floor(r() * pool.length)]!;
  const weather = WEATHERS[Math.floor(r() * WEATHERS.length)]!;
  return { course, weather, seed: hashSeed(`race:${card}`), grade: 'kessho', cup: 0, going: goingOf(c.date) };
}

/** レジェンドのカモを、種で混ぜた並び（KAMO CUP の空いた枠に、前から入れる）。 */
function shuffledLegends(seed: number): { name: string; look: number }[] {
  const out = [...LEGENDS];
  const r = rng(seed ^ SEED_SALT.fieldName);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** レジェンドのカモの能力（G1 並み。区間は平ら、気質はなし。名前で毎回同じ）。 */
function legendAbility(name: string): Ability {
  const base = makeAbility(rng(hashSeed(`legend:${name}`)), OPPONENT_LEVEL.kessho);
  const avg = Math.round((base.run + base.swim + base.fly) / SECTIONS.length);
  return { ...base, run: avg, swim: avg, fly: avg, weight: 0, temper: 0, wits: 0, grit: 0 };
}

/** 画面の知らせ用: 次の1戦が、早く重賞に上がったカモの試しの戦か（重賞にいて、試しの戦でまだ勝っていない）。D224 */
export function nextIsStakesTrial(c: Career): boolean {
  if (c.stage !== 'junkessho') return false;
  if (wonSincePromotion(c.races)) return false;
  // 1戦目で上がったカモは、2戦目の前から知らせる（下がるかを見るのは3〜5戦目）
  const next = [...c.races, { stage: 'junkessho' as const, place: 0 }];
  return stakesTrial(c, next.length > EARLY_STAKES_RACES ? next : [...next, { stage: 'junkessho', place: 0 }]);
}

/** 成長の型（D204）。早熟は生まれつき強く早く衰える、晩成は弱く生まれてよく伸び、遅く衰える。 */
export type GrowthType = 'soujuku' | 'futsu' | 'bansei';
export const GROWTH_LABEL: Record<GrowthType, string> = { soujuku: '早熟', futsu: 'ふつう', bansei: '晩成' };
/**
 * 成長の型ごとの数: born 生まれつきの区間の能力の足し引き、grow 調教の伸びの倍率、peak この戦数までは衰えない、life この戦数で衰えきって引退。
 * 早熟は8戦・ふつうは11戦・晩成は15戦で引退（持ち主の「7〜15戦くらい」）。
 */
export const GROWTH: Record<GrowthType, { born: number; grow: number; peak: number; life: number }> = {
  soujuku: { born: 0.8, grow: 0.8, peak: 4, life: 8 },
  futsu: { born: 0, grow: 1, peak: 7, life: 11 },
  bansei: { born: -0.8, grow: 1.5, peak: 10, life: 15 },
};
/**
 * 晩成の手直し（D235。決まりの版3から。持ち主の「晩成だと未勝利のまま終わりやすい」）。晩成は未勝利戦を MAIDEN_RACES_V3 戦まで走れ、
 * 生まれつきの弱さは BORN_V3。育成ゲームの晩成と同じく、デビューからしばらくは勝ちにくいが、待つと伸びる。
 */
const GROWTH_FIX_RULES = 3;
const MAIDEN_RACES_V3: Record<GrowthType, number> = { soujuku: 7, futsu: 8, bansei: 9 };
const BORN_V3: Record<GrowthType, number> = { soujuku: 0.8, futsu: 0.3, bansei: -0.6 };
/** その日の卵の、成長の型 g の生まれつきの区間の能力の足し引き。 */
export function bornShift(date: string, g: GrowthType): number {
  if (rulesFor(date) < CAREER_RULES) return 0;
  return rulesFor(date) >= GROWTH_FIX_RULES ? BORN_V3[g] : GROWTH[g].born;
}
/** そのカモが未勝利戦を走れる数（これで勝てなければ引退）。 */
export function maidenLimit(c: Pick<Career, 'date' | 'eggNo' | 'look'>): number {
  return rulesFor(c.date) >= GROWTH_FIX_RULES ? MAIDEN_RACES_V3[growthOf(c)] : SEASON_RACES;
}
/** 衰え: peak 戦を過ぎると、1戦ごとに区間の能力がこれだけ下がる（下は MIN_APT まで）。 */
const DECLINE_PER_RACE = 0.3;
/** 衰えても、区間の能力はこれより下がらない。 */
const MIN_APT = 1;
/** 成長の型の割合（早熟・ふつう・晩成。合わせて 100）。 */
const GROWTH_SHARE = { soujuku: 30, futsu: 40 } as const;
/** 版2の、今日の卵の1日の戦数の上限（成長の型の引退より大きい。夜の G1 の1戦と、その前後の分のゆとり）。 */
const DAY_RACES_MAX_V2 = 20;

/** 卵の日付・番号・見た目から、成長の型を決める（同じカモはいつも同じ）。 */
function growthFor(date: string, eggNo: number, look: number): GrowthType {
  const h = hashSeed(`growth:${date}:${eggNo}:${look}`) % 100;
  return h < GROWTH_SHARE.soujuku ? 'soujuku' : h < GROWTH_SHARE.soujuku + GROWTH_SHARE.futsu ? 'futsu' : 'bansei';
}
/** そのカモの成長の型。 */
export function growthOf(c: Pick<Career, 'date' | 'eggNo' | 'look'>): GrowthType {
  return growthFor(c.date, c.eggNo, c.look);
}
/** その日の今日の卵が、1日に走れる戦数（版1は10戦。版2は衰えで引退するので、ゆとりのある上限）。 */
export function dayRaceCap(date: string): number {
  return rulesFor(date) >= CAREER_RULES ? DAY_RACES_MAX_V2 : DAY_RACES_MAX;
}
/** 区間の能力を d だけ動かす（MIN_APT〜APT_MAX）。 */
function shiftSections(a: Ability, d: number): Ability {
  const f = (v: number) => Math.max(MIN_APT, Math.min(APT_MAX, v + d));
  return { ...a, run: f(a.run), swim: f(a.swim), fly: f(a.fly) };
}
/** G1 を勝ったことがあるか（版2は G1 を勝っても走りつづけるので、引退のときに優勝の引退にする）。 */
function wonG1(races: readonly RaceRecord[]): boolean {
  return races.some((r) => r.stage === 'kessho' && r.place === 1);
}

/** 出走表のカモに作戦があるか（L から。版2からは未勝利戦も。D202）。 */
export function tacticsInField(c: Pick<Career, 'date' | 'stage'>): boolean {
  return c.stage !== 'maiden' || rulesOf(c) >= MAIDEN_TACTIC_RULES;
}
/** 自分のカモの作戦を選べるか（L から。版2からは未勝利戦の2戦目から。1戦目はおすすめのまま。D202）。 */
export function canPickTactic(c: Pick<Career, 'date' | 'stage' | 'races'>): boolean {
  return c.stage !== 'maiden' || (rulesOf(c) >= MAIDEN_TACTIC_RULES && c.races.length > 0);
}

/**
 * カモのクラスの順（D112。持ち主の「未勝利と L は勝たないと上がれない。G3 か G2 を勝てば、賞金上位が G1」）。
 * 未勝利戦 → L → 重賞（毎日 G3 と G2 のレースから選ぶ）→ G1。g2 はクラスではなく、重賞の中のレースの格（記録の stage に残る）。
 */
export const CLASS_ORDER: readonly Exclude<Stage, 'retired'>[] = ['maiden', 'yosen', 'junkessho', 'kessho'];
/** カモのクラスの名前（重賞のあいだは「重賞」。レースの格は STAGE_LABEL）。 */
export const CLASS_LABEL: Record<Stage, string> = { maiden: '未勝利戦', yosen: 'L', junkessho: '重賞', g2: '重賞', kessho: 'G1', retired: '引退' };
/** 着順ごとの表を、1着から順の配列にする（表の数が何着のものか読めるように、名前を付けて書くため）。 */
function byPlace(p: { first: number; second: number; third?: number }): readonly number[] {
  return p.third === undefined ? [p.first, p.second] : [p.first, p.second, p.third];
}

/**
 * 重賞の収得賞金（G1 に出られるかを決める。1着・2着）。G1_LINE たまると G1 へ。
 * G2 を勝てばすぐ G1。G3 なら、勝ったうえに、もう1つ2着以上（重賞を2つ勝つ、G3 1勝＋重賞2着1回）。
 */
export const GRADE_EARN: Record<'junkessho' | 'g2', readonly number[]> = {
  junkessho: byPlace({ first: 2, second: 1 }),
  g2: byPlace({ first: 3, second: 1 }),
};
export const G1_LINE = 3;
/** 着順ごとの賞金（クラスごと。1着・2着・3着。それより下は0）。 */
export const PLACE_PRIZE: Record<Exclude<Stage, 'retired'>, readonly number[]> = {
  maiden: byPlace({ first: 100, second: 30, third: 15 }),
  yosen: byPlace({ first: 150, second: 50, third: 25 }),
  junkessho: byPlace({ first: 250, second: 90, third: 45 }),
  g2: byPlace({ first: 400, second: 150, third: 70 }),
  kessho: byPlace({ first: 1000, second: 400, third: 200 }),
};
/** クラスの番号（未勝利戦 0・L 1・重賞 2・G1 3。G2 のレースも重賞の 2）。 */
export const classIndex = (s: Stage): number => (s === 'retired' ? -1 : s === 'g2' ? 2 : CLASS_ORDER.indexOf(s));

/** 調教。区間を鍛える3つと、ひと休み、ふれあう（能力は育たないが、信頼が上がって読みメモが増える。D196）。 */
export type Training = 'run' | 'swim' | 'fly' | 'rest' | 'fureai';
export const TRAINING_LABEL: Record<Training, string> = { run: '走りこみ', swim: '泳ぎこみ', fly: '飛びこみ', rest: 'ひと休み', fureai: 'ふれあう' };

/** その調教で鍛える区間（ひと休みとふれあうは、区間を鍛えないので null）。 */
export function trainedSection(t: Training): Section | null {
  return t === 'rest' || t === 'fureai' ? null : t;
}

export interface RaceRecord {
  stage: Stage;
  place: number;
  /** 毎晩21時の KAMO CUP の組の番号（0 が本戦。D125）。メインレースや CPU の G1 にはない。 */
  cup?: number;
  training: Training;
  splits: number[];
  course?: string;
  weather?: Weather;
  /** そのレースの前にあげたエサ（飽きの判定に使う）。 */
  food?: Food;
  /** 画面に見えた手がかり（読みメモに使う）。 */
  clues?: Clues;
  /** 走ったときのやる気。 */
  motivation?: Motivation;
  /** 作戦（トーナメント）。 */
  tactic?: Tactic;
  /** 勝ったほかの人のカモ（ゴースト）の数。 */
  beat?: number;
  /** 1着なら2着との差、そうでなければ1着との差（秒）。わざの覚え方に使う。 */
  margin?: number;
  /** 最初・最後の区間のタイムがいちばん速かったか。 */
  firstBest?: boolean;
  lastBest?: boolean;
  /** レース名の番号（D116。raceTitle で名前にする）。 */
  title?: number;
  /** 最初と最後の区間の、そのレースの中の順位（くせのつき方に使う。D113）。 */
  firstRank?: number;
  lastRank?: number;
  /** このレースで覚えたわざ。 */
  learned?: Waza[];
  /** このレースで直ったくせ（D236。出遅れぐせ）。 */
  cured?: Kuse[];
  /** 会心の調教で、大きく伸びた（D294。版5から）。 */
  boost?: true;
  /** コースの状態（やや重・重のときだけ。D161。称号に使う）。 */
  going?: Going;
}

export interface Career {
  /** 血統（今週の卵で、親を選んだとき。D128）。 */
  lineage?: Lineage;
  date: string;
  /** その日の何個目の卵か（0 = 今日の卵。1 以上は D207 で外した「おかわり」の古い記録だけ）。 */
  eggNo: number;
  /** かえったときの能力（育つ前。珍しさの比べに使う）。 */
  egg: Ability;
  name: string;
  look: number;
  ability: Ability;
  stage: Stage;
  races: RaceRecord[];
  prize: number;
  /** 引退の理由。 */
  endReason: 'mishori' | 'haitai' | 'kanso' | null;
  /** いまのやる気。 */
  motivation: Motivation;
  /** 覚えたわざ（最大4つ。古い記録にはない）。 */
  waza?: Waza[];
  /** わざのコツ（KOTSU_NEED つで覚える）。 */
  kotsu?: Partial<Record<Waza, number>>;
  /** 生まれつきのくせ（D115）。 */
  kuse?: Kuse[];
  /** 重賞でためた収得賞金（G1_LINE で G1 へ。D112）。 */
  earn?: number;
  /** いちばん上まで行ったクラスの番号（未勝利戦 0・L 1・重賞 2・G1 3。D109）。 */
  peak?: number;
  /** いまのクラスで、4着以下が続いている回数（版6。格上・格下のレースも数える。クラスが上がる・下がると 0。D311）。 */
  outRun?: number;
}

/** カモの名前（名前は自分で付けられる。src/core/duckname.ts）と、持ち主の呼び名の表は ducknames.ts（D220）。 */
export { DUCK_NAMES } from './ducknames.ts';

/** 名前の表から、種の数で1つ選ぶ。 */
function pickName(names: readonly string[], seed: number): string {
  return names[seed % names.length]!;
}

/** 見た目の種類の数（番号は 0〜999）。 */
const LOOK_COUNT = 1000;

/** 見た目の番号（その人とその日で1つに決まる。引き直しはできない）。 */
export function lookFor(playerKey: string, date: string): number {
  return hashSeed(`look:${playerKey}:${date}`) % LOOK_COUNT;
}

/**
 * 新しい現役生活（卵がかえる）。
 * @param eggNo 0 = その日の1羽目の卵（親を受け継ぎ、出走表はみんなと同じ）。1 以上は、引退したあとに割る2羽目からの卵（D213。その人だけの卵と出走表。
 *   版1の日は、D207 で外したおかわりの卵の古い記録）
 */
export function newCareer(date: string, playerKey: string, eggNo = 0, lineage?: Lineage): Career {
  const tag = eggNo ? `${date}#${eggNo}` : date;
  const hasParents = !eggNo && (!!lineage?.sire || !!lineage?.dam);
  const base = eggNo
    ? makeAbility(rng(hashSeed(`egg:${date}:${playerKey}:${eggNo}`)), 0, EGG_SUM)
    : weekAbility(date, playerKey, hasParents ? lineage : undefined);
  // 生まれつきのくせ（D115）と、その分の能力。今週の卵も一羽ずつ（D122）
  const kuse = fitKuse(date, eggKuse(eggNo ? `${date}:${playerKey}:${eggNo}` : `${date}:${playerKey}`), base);
  const look = lookFor(playerKey, tag);
  // 版2の今日の卵は、成長の型で生まれつきの能力が変わる（早熟は強く、晩成は弱く。D204。2羽目からの卵も。D213）
  const born = bornShift(date, growthFor(date, eggNo, look));
  const grown = born ? shiftSections(withKuseBonus(base, kuse), born) : withKuseBonus(base, kuse);
  // 版5は、好物がとくべつなエサのことも・きらいなエサもある（D277。別の乱数で決めて、版4までの卵は前のまま）
  const ability = rulesFor(date) >= FOOD_LIKE_RULES ? withLikes(grown, `${date}:${playerKey}:${eggNo}`) : grown;
  return {
    date,
    eggNo,
    egg: ability,
    kuse,
    name: pickName(duckNamesFor(date), hashSeed(`name:${playerKey}:${tag}`)),
    look,
    ability,
    stage: 'maiden',
    races: [],
    prize: 0,
    endReason: null,
    motivation: 0,
    waza: [],
    ...(hasParents ? { lineage: lineage } : {}),
  };
}

/** 調教の当日の効果（そのレースだけ能力が1上がる。ひと休みは調子が上がる）。 */
export function train(a: Ability, t: Training): Ability {
  const s = trainedSection(t);
  if (!s) return { ...a };
  return { ...a, [s]: Math.min(APT_MAX, a[s] + 1) };
}

/** 調教で育つ分（ずっと残る）。走った数で差がつきすぎないよう小さくする。 */
export const GROW_PER_TRAINING = 0.25;
/** 勝ち上がったときに、全部の区間が伸びる分（自信がつく。早く勝ち上がっても損をしないように）。 */
export const GROW_ON_STAGE_UP = 0.5;

/**
 * 調教した区間の能力を、ずっと残る分だけ伸ばす（rate はエサや相手での倍率。上限は10。ひと休みは伸びない）。
 * catchUp（版9。D331）は、苦手な区間ほど大きく伸びる（伸びしろ。適性が WEAK.below より 1 低いごとに WEAK.growPer 倍ずつ足す）。
 */
export function grow(a: Ability, t: Training, rate = 1, catchUp = false): Ability {
  const s = trainedSection(t);
  if (!s) return { ...a };
  const room = catchUp ? 1 + WEAK.growPer * Math.max(0, WEAK.below - a[s]) : 1;
  return { ...a, [s]: Math.min(APT_MAX, a[s] + GROW_PER_TRAINING * rate * room) };
}

/** 調教の手ごたえ: 見る目のぶれの幅（適性に ±noise/2 を足す）と、◎・○ になる値の下限。 */
const FEEL = { noise: 3, great: 6.5, good: 4 } as const;

/** 調教の手ごたえ（◎○△）。隠れた能力に、見る目のぶれを足したもの（ご褒美であり、読む手がかり）。 */
export function trainingFeel(a: Ability, t: Training, seed: number): { mark: '◎' | '○' | '△'; text: string } {
  if (t === 'rest') return { mark: '○', text: 'ぐっすり休んで、調子が上がった' };
  if (t === 'fureai') return { mark: '○', text: 'いっしょに水べを歩いた。少し心を開いてくれた' };
  const v = a[t] + (rng(seed)() - RAND_CENTER) * FEEL.noise;
  const lab = SECTION_LABEL[t];
  if (v >= FEEL.great) return { mark: '◎', text: `${lab}の動きがいい！ 体が軽そう` };
  if (v >= FEEL.good) return { mark: '○', text: `${lab}はまずまずの手ごたえ` };
  return { mark: '△', text: `${lab}は、いまひとつ……` };
}

/** 調教中に性格がのぞくひとこと（4割ほどで出る。読みメモの性格の手がかり）。 */
const TRAIT_HINT: Record<Quirk, string> = {
  kuishinbo: '練習の合間も、ずっと何か食べている',
  nebosuke: '練習の始まりに、まだあくびをしている',
  oikomi: '練習の終わりほど元気になる',
  maigo: '練習コースを、ときどき逆に回っている',
  majime: '言われたとおり、きっちり練習する',
  makezugirai: '並んで走る相手がいると、目の色が変わる',
  ochoshi: 'ほめると、張り切りすぎる',
  sabishigari: 'ひとりで練習すると、元気がない',
  medachi: '見物人がいると、張り切る',
  kowagari: '高いところで、足がすくむ',
  nonbiri: '練習の始まりは、のんびり',
  kimagure: '日によって、やる気がまるでちがう',
};

/** 調教中に性格のひとことが出る確率。 */
const TRAIT_HINT_CHANCE = 0.4;

/** 調教中に性格のひとことが出るかを決め、出るときはその性格と文を返す（4割ほど。性格が2つあれば半々でどちらか）。 */
export function traitHint(a: Ability, seed: number): { trait: Quirk; text: string } | null {
  const r = rng(seed ^ SEED_SALT.traitHint);
  if (r() >= TRAIT_HINT_CHANCE) return null;
  const q = r() < COIN_FLIP || !a.quirk2 ? a.quirk : a.quirk2;
  return { trait: q, text: TRAIT_HINT[q] };
}

/** エサ。好物だとやる気が上がり、同じエサが続くとすねて下がる（好物は得意な区間と6割結びつく）。 */
/** いつものエサ（区間と結びつく。好物はこの中の1つ）。 */
export type BaseFood = 'pan' | 'sakana' | 'aona';
/**
 * エサ。いつものエサ3つと、とくべつなエサ（D158）。とくべつなエサは一長一短で、区間とは結びつかない。
 * サイダーはいつでも・おかゆはやる気が下がっているとき・お祝いケーキは勝ったあと（どれも無料）。
 * 特上ごちそう・プロテインは pt で買うエサだった（D158）。D207 で外したので選べないが、古い手順を再現するために残す。
 */
export type Food = BaseFood | 'cider' | 'okayu' | 'cake' | 'gochiso' | 'protein' | 'donguri' | 'hachimitsu' | 'koori' | 'kinomi';
export const FOOD_LABEL: Record<Food, string> = {
  pan: 'パン',
  sakana: '小魚',
  aona: '青菜',
  cider: 'サイダー',
  okayu: 'おかゆ',
  cake: 'お祝いケーキ',
  gochiso: '特上ごちそう',
  protein: 'プロテイン',
  donguri: 'どんぐり',
  hachimitsu: 'はちみつ湯',
  koori: '氷のかけら',
  kinomi: '木の実',
};
export const FOOD_SECTION: Record<BaseFood, Section> = { pan: 'fly', sakana: 'swim', aona: 'run' };
export const BASE_FOODS: readonly BaseFood[] = ['pan', 'sakana', 'aona'];
/** いつものエサ（区間と結びつくもの）か。とくべつなエサと分ける。 */
export const isBaseFood = (f: Food): f is BaseFood => f in FOOD_SECTION;

/** とくべつなエサ（D158）。price は pt（0 は無料）。note は選ぶ画面の説明。 */
export const SPECIAL_FOODS: Record<Exclude<Food, BaseFood>, { price: number; note: string }> = {
  cider: { price: 0, note: 'やる気が上がる。そのかわり、調教の伸びは半分' },
  okayu: { price: 0, note: 'やる気が下がっているときだけ。やる気を1つ戻す' },
  cake: { price: 0, note: '勝ったあとだけ。やる気と調子が上がる。そのかわり、このレースは体が重い' },
  gochiso: { price: 200, note: '調子がとても上がる。そのかわり、このレースは気が強くなって入れ込みやすい' },
  protein: { price: 150, note: '調教の伸びが3倍。そのかわり、おなかが重くて、このレースは調子が下がる' },
  donguri: { price: 0, note: '根性が出て、競り合いに強い。そのかわり、このレースは出だしがのんびり' },
  hachimitsu: { price: 0, note: '雨のレースだけ。体があたたまって調子が上がる。そのかわり、このレースは体が重い' },
  koori: { price: 0, note: '晴れのレースだけ。頭が冷えて、入れ込まない。そのかわり、調子が少し下がる' },
  kinomi: { price: 0, note: '調教の伸びが1.5倍。そのかわり、やる気は上がらない' },
};
/**
 * エサの好みとエサの組み合わせの決まりの版（D277。持ち主の「このみはもうちょっとパターンが欲しい」「ほかの餌でも好物あってもいい」
 * 「餌と調教の組み合わせによっては、くせが治る」）。
 */
export const FOOD_LIKE_RULES = 5;
/** 好物にもなるとくべつなエサ（いつでも選べるものだけ。天気しだいのエサは好物にしない）。 */
const LIKE_SPECIALS: readonly Food[] = ['donguri', 'kinomi', 'cider'];
/** 好物がとくべつなエサになる割合・きらいなエサがある割合（版5）。 */
const LIKE_ODDS = { special: 0.25, dislike: 0.5 } as const;
/** いつものエサと同じ区間の調教の、伸びの倍率（版5。小魚 × 泳ぎこみ など）。 */
export const FOOD_MATCH_GROW = 1.4;
/**
 * 会心の調教（D294。持ち主の「たまに調教でかなり成長するようにもしてほしい」）: 版5から、区間の調教（走りこみ・泳ぎこみ・飛びこみ）で、
 * chance の見込みで、その調教の伸びが mult 倍。起きるかは、卵の日・何羽目・見た目・何戦目で決まる（サーバーと画面で同じ）。
 */
export const BOOST = { chance: 0.12, mult: 2.5 } as const;
/** 会心の調教がある決まりの版。 */
const BOOST_RULES = 5;
/** 会心の調教が起きる調教（区間の調教）。 */
const BOOST_TRAININGS: readonly Training[] = ['run', 'swim', 'fly'];

/** この1戦の調教が、会心の調教になるか（D294）。 */
function boostAt(c: Career, training: Training): boolean {
  if (rulesOf(c) < BOOST_RULES || !BOOST_TRAININGS.includes(training)) return false;
  return rng(hashSeed(`boost:${c.date}:${c.eggNo}:${c.look}:${c.races.length}`))() < BOOST.chance;
}

/** 版5の好み（好物をとくべつなエサにすることがある・きらいなエサ）。卵の能力とは別の乱数で決める。 */
function withLikes(a: Ability, seed: string): Ability {
  const r = rng(hashSeed(`like:${seed}`));
  const fav =
    r() < LIKE_ODDS.special
      ? LIKE_SPECIALS[Math.floor(r() * LIKE_SPECIALS.length)]!
      : (a.fav ?? BASE_FOODS.find((x) => FOOD_SECTION[x] === SECTIONS.reduce<Section>((m, k) => (a[k] > a[m] ? k : m), 'run'))!);
  const pool = [...BASE_FOODS, ...LIKE_SPECIALS].filter((f) => f !== fav);
  const dislike = !hasTrait(a, 'kuishinbo') && r() < LIKE_ODDS.dislike ? pool[Math.floor(r() * pool.length)] : undefined;
  return { ...a, fav, ...(dislike ? { dislike } : {}) };
}

/** その調教と同じ区間の、いつものエサか（版5は伸びが大きい。D277）。 */
export function foodMatches(f: Food | undefined, t: Training): boolean {
  return f !== undefined && isBaseFood(f) && FOOD_SECTION[f] === trainedSection(t);
}

/** 決まりの版3から出るエサ（D242。持ち主の「餌の種類もうちょっとほしい」）。 */
export const NEW_FOODS_V3: readonly Food[] = ['donguri', 'hachimitsu', 'koori', 'kinomi'];
/** 新しいエサを出す決まりの版。 */
const NEW_FOODS_RULES = 3;
/** pt で買うエサ（D158。D207 で外した。新しい1戦では受け付けない（src/server/kamoseason.ts）が、古い手順の再現のために残す）。 */
export const PREMIUM_FOODS: readonly Food[] = ['gochiso', 'protein'];
export const PREMIUM_PER_DAY = 1;
/** 対戦・夜のレースの支度で選べるエサ（その場の条件がいらない無料のもの）。 */
export const PLAIN_FOODS: readonly Food[] = ['pan', 'sakana', 'aona', 'cider'];

/** そのエサを、いま選べるか（D158）。weather は選んだレースの天気（はちみつ湯・氷のかけらは天気しだい。D242）。 */
export function foodAvailable(c: Career, f: Food, weather?: Weather): boolean {
  if (isBaseFood(f) || f === 'cider') return true;
  if (NEW_FOODS_V3.includes(f)) {
    if (rulesOf(c) < NEW_FOODS_RULES) return false;
    if (f === 'hachimitsu') return weather === 'ame';
    if (f === 'koori') return weather === 'hare';
    return true;
  }
  if (f === 'okayu') return c.motivation <= -1;
  if (f === 'cake') return c.races.length > 0 && c.races[c.races.length - 1]!.place === 1;
  // pt のエサ: 今日の卵だけ、1日1つ
  return c.eggNo === 0 && c.races.filter((r) => r.food !== undefined && PREMIUM_FOODS.includes(r.food)).length < PREMIUM_PER_DAY;
}

/** エサでその1戦だけ変わること（調子・気質。D158）。 */
export function foodRaceEffect(a: Ability, f: Food): { cond: number; ability: Ability } {
  const bump = (s: Stat) => ({ ...a, [s]: Math.min(2, statOf(a, s) + 1) });
  const lower = (x: Ability, s: Stat) => ({ ...x, [s]: Math.max(-STAT_MAX, statOf(x, s) - 1) });
  if (f === 'cake') return { cond: 0.03, ability: bump('weight') };
  if (f === 'gochiso') return { cond: 0.06, ability: bump('temper') };
  if (f === 'protein') return { cond: -0.04, ability: a };
  // 新しいエサ（D242）
  if (f === 'donguri') return { cond: 0, ability: lower(bump('grit'), 'temper') };
  if (f === 'hachimitsu') return { cond: FOOD_V3_COND.hachimitsu, ability: bump('weight') };
  if (f === 'koori') return { cond: FOOD_V3_COND.koori, ability: lower(a, 'temper') };
  return { cond: 0, ability: a };
}
/** 新しいエサ（D242）の、その1戦の調子（はちみつ湯は上がり、氷のかけらは少し下がる）。 */
const FOOD_V3_COND = { hachimitsu: 0.05, koori: -0.02 } as const;

/** エサでの調教の伸びの倍率（サイダーは半分・プロテインは3倍・木の実は1.5倍。D242）。 */
const FOOD_GROW = { cider: 0.5, protein: 3, kinomi: 1.5 } as const;

/** エサでの調教の伸びの倍率（D158）。 */
export const growRate = (f: Food | undefined): number => (f === 'cider' || f === 'protein' || f === 'kinomi' ? FOOD_GROW[f] : 1);

/**
 * エサでの調教の伸びの倍率の全部（とくべつなエサの倍率 × いつものエサと調教の区間がそろう倍率。D333）。
 * サーバーの伸びの計算と、画面のエサの札・あげたあとの1行で同じ数を使う。
 * @param date 卵の日（決まりの版を決める）
 */
export function foodGrow(date: string, f: Food | undefined, t: Training): number {
  const match = rulesFor(date) >= FOOD_LIKE_RULES && foodMatches(f, t) ? FOOD_MATCH_GROW : 1;
  return growRate(f) * match;
}

export type FoodMood = 'love' | 'normal' | 'sulk';

/** エサで上がる調子（好物・ふつう）と、すねたときの調子。 */
const FOOD_COND = { love: 0.06, normal: 0.02, sulk: -0.02 } as const;
/** 同じエサが続いてすねる確率: longStreak 回以上続いたら long、2回なら short（気性1あたり perTemper 上がる）。 */
const SULK = { longStreak: 3, long: 0.7, short: 0.4, perTemper: 0.05 } as const;

/**
 * エサの反応と、上がる調子。くいしんぼうは何でも大喜び。
 * 同じエサが続くと、好物でもときどき飽きて不機嫌になる（2回続けたあとは4割、3回以上は7割）。
 * @param history これまでにあげたエサ（古い順）
 * @param seed 不機嫌になるかのくじの種
 */
export function feed(
  a: Ability,
  f: Food,
  history: readonly Food[] = [],
  seed = 0,
): { cond: number; love: boolean; mood: FoodMood; text: string; hint: Section | null; dislike?: true } {
  const best = SECTIONS.reduce<Section>((x, s) => (a[s] > a[x] ? s : x), 'run');
  const fav = a.fav ?? BASE_FOODS.find((x) => FOOD_SECTION[x] === best)!;
  const love = hasTrait(a, 'kuishinbo') || f === fav;
  // きらいなエサ（版5。D277）: やる気が下がる。くいしんぼうにはない
  if (a.dislike === f && !hasTrait(a, 'kuishinbo'))
    return { cond: FOOD_COND.sulk, love: false, mood: 'sulk', text: `${FOOD_LABEL[f]}は口に合わないみたい……`, hint: null, dislike: true };
  let streak = 0;
  for (let k = history.length - 1; k >= 0 && history[k] === f; k--) streak++;
  // 気が強いとすねやすく、おっとりだとすねにくい
  const sulkRate =
    streak >= SULK.longStreak ? SULK.long + SULK.perTemper * statOf(a, 'temper') : streak >= 2 ? SULK.short + SULK.perTemper * statOf(a, 'temper') : 0;
  if (sulkRate > 0 && rng(seed)() < sulkRate) {
    return { cond: FOOD_COND.sulk, love, mood: 'sulk', text: `また${FOOD_LABEL[f]}？ ぷいっとそっぽを向いた……`, hint: null };
  }
  if (!isBaseFood(f)) {
    // とくべつなエサ（D158）: 区間の手がかりにはならない。くいしんぼうは何でも大喜び
    const SPECIAL_TEXT: Record<Exclude<Food, BaseFood>, string> = {
      cider: 'サイダーをごくごく。しゅわっと気分が上がった',
      okayu: 'おかゆで、ほっとひと息',
      cake: 'お祝いケーキに大喜び！ ちょっと食べすぎたかも',
      gochiso: '特上ごちそうに目の色が変わった！ 気合いが入りすぎ？',
      protein: hasTrait(a, 'kuishinbo') ? 'プロテインもぺろり！ おなかがちょっと重そう' : 'プロテインをぐびぐび。おなかがちょっと重そう',
      donguri: 'どんぐりをかりかり。根性がついた。少しのんびりした顔',
      hachimitsu: 'はちみつ湯で、体がぽかぽか。ちょっとおなかが重そう',
      koori: '氷のかけらをかじって、頭がすっきり。少し寒そう',
      kinomi: '木の実をこつこつ。体がしっかりしそう',
    };
    // 木の実（D242）は、くいしんぼうでも大喜びしない（やる気は上がらない）
    // 好物が木の実のカモ（版5。D277）は喜ぶ
    if (f === 'kinomi' && f !== a.fav) return { cond: FOOD_COND.normal, love: false, mood: 'normal', text: SPECIAL_TEXT[f], hint: null };
    return { cond: love ? FOOD_COND.love : FOOD_COND.normal, love, mood: love ? 'love' : 'normal', text: SPECIAL_TEXT[f], hint: null };
  }
  return love
    ? {
        cond: FOOD_COND.love,
        love,
        mood: 'love',
        text: hasTrait(a, 'kuishinbo') ? `${FOOD_LABEL[f]}をぺろり！ 何でもよく食べる` : `${FOOD_LABEL[f]}が大好物みたい！`,
        hint: hasTrait(a, 'kuishinbo') ? null : FOOD_SECTION[f],
      }
    : { cond: FOOD_COND.normal, love, mood: 'normal', text: `${FOOD_LABEL[f]}をもぐもぐ`, hint: null };
}

// ---------------------------------------------------------------- やる気（見えるパラメータ）

/** やる気（-2 絶不調 〜 +2 絶好調）。画面に出し、走りの速さに少し効く。 */
export type Motivation = -2 | -1 | 0 | 1 | 2;
export const MOTIVATION_LABEL: Record<Motivation, string> = { 2: '絶好調', 1: '好調', 0: 'ふつう', [-1]: '不調', [-2]: '絶不調' };
/** やる気1段あたりの速さ（区間の適性1つ分が 0.09）。 */
export const MOTIVATION_SPEED = 0.035;

/** やる気の端の値（-2〜+2）。 */
const MOTIVATION_MAX = 2;

/** 計算したやる気を、整数に丸めて -2〜2 の範囲に収める。 */
export function clampMotivation(m: number): Motivation {
  return Math.max(-MOTIVATION_MAX, Math.min(MOTIVATION_MAX, Math.round(m))) as Motivation;
}

/**
 * 出走前のやる気の変化（調教とエサ）。
 * ひと休みで上がり、同じ調教が続くとあきて下がる。好物で上がり、すねると下がる。
 */
export function motivationPrep(
  m: Motivation,
  training: Training | null,
  lastTraining: Training | null,
  mood: FoodMood | null,
  food: Food | null = null,
  a: Ability | null = null,
): { m: Motivation; notes: string[] } {
  let v: number = m;
  const notes: string[] = [];
  if (training === 'rest') {
    v++;
    notes.push('ひと休みで、やる気が上がった');
  } else if (training && training === lastTraining) {
    v--;
    notes.push('同じ調教が続いて、あきてきた');
  }
  if (mood === 'love') {
    v++;
    notes.push('好物で、やる気が上がった');
  } else if (mood === 'sulk') {
    v--;
    notes.push('すねて、やる気が下がった');
  }
  // とくべつなエサ（D158）。すねたときは効かない
  if (food && mood !== 'sulk') {
    if (food === 'cider') {
      if (a && hasTrait(a, 'majime')) notes.push('まじめなので、サイダーではしゃがない');
      else {
        v += a && hasTrait(a, 'ochoshi') ? 2 : 1;
        notes.push(a && hasTrait(a, 'ochoshi') ? 'サイダーで、ノリノリになった' : 'サイダーで、やる気が上がった');
      }
    } else if (food === 'okayu' || food === 'cake') {
      v++;
      notes.push(food === 'okayu' ? 'おかゆで、やる気を取りもどした' : 'お祝いケーキで、やる気が上がった');
    }
  }
  return { m: clampMotivation(v), notes };
}

/** 大負けとみなす割合の分母（頭数の下から 1/3）。 */
const BAD_PLACE_PART = 3;

/**
 * 大負け（そのレースの頭数の下から3分の1。6羽なら5着から、8羽なら6着から、10羽なら7着から。読みメモの rankBad と同じ切り方）。D136
 * 頭数がクラスで変わった（D126）ので、「5着以下」と決め打ちしない。
 */
export function badPlace(place: number, size = 6): boolean {
  return place > size - Math.ceil(size / BAD_PLACE_PART);
}

/** レースのあとのやる気の変化（勝つ・勝ち上がると上がり、大負け（badPlace）だと下がる）。size はそのレースの頭数。 */
/** 勝ち負けのほかに、やる気が動くときの手がかり（D157）。 */
export interface MoodCtx {
  ability: Ability;
  rec: Pick<RaceRecord, 'clues' | 'firstRank' | 'stage' | 'weather'>;
}

/** 寂しがりが「大勢と走れて」やる気が上がる頭数（この数以上）。 */
const SABISHIGARI_CROWD = 8;

/**
 * レースのあとのやる気。勝つ（昇級）と上がり、大きく負けると下がる。
 * 勝ち負けのほかにも動く（D157。ctx を渡したとき。1レースで動くのは1つまで）:
 * - 性格に合った出来事（負けず嫌いの惜しい2着・お調子者が先頭を走った・さびしがりが大勢と・目立ちたがりが大きなレースで）なら、負けても上がる（大負けなら下がらない）
 * - 区間で一番速かった・好きな天気で走った、なら大負けしても下がらない（よく起きるので、上げはしない。上げると腕の差が縮んだ）
 * - まじめなカモは、大きく負けても下がらない
 */
export function motivationAfterRace(m: Motivation, place: number, stageUp: boolean, size = 6, ctx?: MoodCtx): { m: Motivation; note: string | null } {
  if (place === 1 || stageUp) return { m: clampMotivation(m + 1), note: '勝って、やる気が上がった' };
  const bad = badPlace(place, size);
  if (ctx) {
    const a = ctx.ability;
    const rec = ctx.rec;
    const graded = rec.stage === 'junkessho' || rec.stage === 'g2' || rec.stage === 'kessho';
    const lift =
      hasTrait(a, 'makezugirai') && place === 2
        ? '惜しい2着。悔しくて、燃えている'
        : hasTrait(a, 'ochoshi') && rec.firstRank === 1
          ? '先頭を走れて、ご機嫌'
          : hasTrait(a, 'sabishigari') && size >= SABISHIGARI_CROWD
            ? '大勢と走れて、楽しそう'
            : hasTrait(a, 'medachi') && graded
              ? '大きなレースで、張り切っている'
              : null;
    if (lift) return bad ? { m, note: `負けたけれど、${lift}` } : { m: clampMotivation(m + 1), note: lift };
    if (bad) {
      const keep = (rec.clues?.sectionRanks ?? []).some((r) => r === 1)
        ? 'ひとつの区間で一番速かった。手ごたえをつかんだみたい'
        : rec.weather !== undefined && rec.weather === a.weather
          ? '今日の天気が、気持ちよかったみたい'
          : hasTrait(a, 'majime')
            ? 'まじめなので、大負けも気にしていない'
            : null;
      if (keep) return { m, note: keep === 'まじめなので、大負けも気にしていない' ? keep : `負けたけれど、${keep}` };
    }
  }
  if (bad) return { m: clampMotivation(m - 1), note: '負けが大きくて、やる気が下がった' };
  return { m, note: null };
}

/**
 * 段階ごとの相手の強さ（makeAbility の level）。
 * D124: 未勝利のまま引退を減らす（持ち主の「未勝利のまま引退はもっと減ったほうがいい」）。未勝利戦 0.95 → 0.72 で、でたらめでも未勝利脱出 55% → 77%。
 * 上がる人が増えた分、L から上を少し強くして、G1 と優勝の珍しさはそのまま（読みきった人の優勝 10% ほど、でたらめ 1% ほど。scripts/duck-skill.ts）。
 * D126: 重賞を8羽・G1 を10羽にした分、重賞と G1 の相手を少し弱くして、G1 と優勝の割合を戻した（G3 1.55 → 1.47、G2 1.85 → 1.77、G1 2.65 → 2.45）。
 */
export const OPPONENT_LEVEL: Record<Exclude<Stage, 'retired'>, number> = { maiden: 0.72, yosen: 1.35, junkessho: 1.47, g2: 1.77, kessho: 2.45 };

/**
 * クラスごとの頭数（D126。D150 で持ち主の「重賞は8艇立て。KAMO CUP だけ10艇立て」に）。G1 は8羽: 20時30分のあとの CPU の G1・おかわりの卵の G1・人が少ない夜の G1 メインレース。
 * 毎晩21時の KAMO CUP の組だけ10羽（src/core/duckcup.ts の CUP_MAX）。
 */
export const FIELD_SIZE: Record<Exclude<Stage, 'retired'>, number> = { maiden: 6, yosen: 6, junkessho: 8, g2: 8, kessho: 8 };

/** 出走できるレース（コース・天気・種）。 */
export interface RaceOption {
  course: Course;
  weather: Weather;
  seed: number;
  /** レースの格（重賞の G3 = junkessho・G2 = g2。D112。版2は L の格上挑戦の G3、G1 クラスの G1 = kessho もある。D204）。ないときはカモのクラス。 */
  grade?: 'junkessho' | 'g2' | 'kessho';
  /** レース名の番号（L・重賞の「〇〇ステークス」「〇〇賞」「〇〇記念」の〇〇。RACE_PREFIX の番号。D116）。G1 は「KAMO CUP」。 */
  title?: number;
  /** コースの状態（D161。昼のレース。なければ良）。 */
  going?: Going;
  /** KAMO CUP の札（D227。出走権をとったカモの最後の1戦。記録の cup になる）。 */
  cup?: number;
}

/** レース名の前半（独自の名前。実在のレース名は使わない。日本語・英語）。 */
export const RACE_PREFIX: readonly (readonly [string, string])[] = [
  ['さざなみ', 'Ripple'],
  ['せせらぎ', 'Brook'],
  ['水辺', 'Waterside'],
  ['青葉', 'Green Leaf'],
  ['朝もや', 'Morning Mist'],
  ['ひだまり', 'Sunny Spot'],
  ['白さぎ', 'Egret'],
  ['かもめ', 'Seagull'],
  ['はす池', 'Lotus Pond'],
  ['どんぐり', 'Acorn'],
  ['夕やけ', 'Sunset'],
  ['川べり', 'Riverside'],
  ['つゆ草', 'Dayflower'],
  ['ねぎ畑', 'Leek Field'],
  ['ぼたん雪', 'Snowflake'],
  ['春風', 'Spring Breeze'],
  ['いわし雲', 'Mackerel Sky'],
  ['水たまり', 'Puddle'],
  ['あめんぼ', 'Water Strider'],
  ['風車', 'Windmill'],
  ['灯台', 'Lighthouse'],
  ['かえで', 'Maple'],
  ['すいれん', 'Water Lily'],
  ['ほたる', 'Firefly'],
];
/** レース名の後半（格で決まる。名前を見れば格が分かる）。 */
export const RACE_SUFFIX: Record<'yosen' | 'junkessho' | 'g2', readonly [string, string]> = {
  yosen: ['ステークス', 'Stakes'],
  junkessho: ['賞', 'Prize'],
  g2: ['記念', 'Memorial'],
};
/** KAMO CUP（SG）のレース名（夜21時の組と、10羽そろうたびの組。D215）。 */
export const G1_NAME = 'KAMO CUP';
/** 版2の G1 クラスの CPU の G1 の札のレース名の後半（D215: KAMO CUP は G1 の上の SG になったので、CPU の G1 は「〇〇大賞」）。 */
export const G1_CARD_SUFFIX: readonly [string, string] = ['大賞', 'Grand Prix'];

/** ファイナルレース（D130。D207 で外した）の記録のレース名の番号。古い記録を読むために残す。 */
export const LAST_RACE_TITLE = -2;

/**
 * レース名（未勝利戦は名前なし。D116）。
 * @param stage そのレースの格（L = yosen・G3 = junkessho・G2 = g2・G1 = kessho）
 */
export function raceTitle(stage: Stage, title: number | undefined, en = false): string | null {
  // 毎晩21時15分のファイナルレース（title が -2。D130。D207 で外したが、古い記録の名前に使う）
  if (title === LAST_RACE_TITLE) return en ? 'Final Race' : 'ファイナルレース';
  // G1: 人が足りない夜のメインレース（title が -1。src/core/duckcup.ts の MAIN_TITLE）。版2の CPU の G1 の札（レース名の番号がある）は「〇〇大賞」（D215）。ほかは KAMO CUP
  if (stage === 'kessho') {
    if (title === -1) return en ? 'Main Race' : 'メインレース';
    if (title === undefined || title < 0) return G1_NAME;
    const g = RACE_PREFIX[title % RACE_PREFIX.length]!;
    return en ? `${g[1]} ${G1_CARD_SUFFIX[1]}` : `${g[0]}${G1_CARD_SUFFIX[0]}`;
  }
  if ((stage !== 'yosen' && stage !== 'junkessho' && stage !== 'g2') || title === undefined) return null;
  const p = RACE_PREFIX[title % RACE_PREFIX.length]!;
  const s = RACE_SUFFIX[stage];
  return en ? `${p[1]} ${s[1]}` : `${p[0]}${s[0]}`;
}

/**
 * 戦績（D239。持ち主の「何戦何勝みたいなかんじ」「主な勝ち〜みたいな表示」）。何戦何勝と、主な勝ち（いちばん上の格で勝ったレース。同じ格なら新しいほう）。
 */
export function careerRecord(c: { races: readonly RecordRace[] }): DuckRecord {
  let main: RecordRace | null = null;
  for (const r of c.races) if (r.place === 1 && (!main || classIndex(r.stage) >= classIndex(main.stage))) main = r;
  return {
    runs: c.races.length,
    wins: c.races.filter((r) => r.place === 1).length,
    main: main ? { stage: main.stage, ...(main.title === undefined ? {} : { title: main.title }) } : null,
    recent: c.races
      .slice(-RECENT_RUNS)
      .map((r) => r.place)
      .reverse(),
  };
}

/** 戦績に使う1戦（着順の帯のように、格・着順・レース名の番号だけでもよい）。 */
type RecordRace = Pick<RaceRecord, 'stage' | 'place' | 'title'>;

/** 戦績を「何戦何勝」と「主な勝ち 〇〇」に分ける（D241。カードでは2行で書く。勝ちがなければ main は null）。en は英語。 */
export function recordParts(c: { races: readonly RecordRace[] }, en = false): { head: string; main: string | null } {
  const { runs, wins, main } = careerRecord(c);
  const head = en ? `${runs} starts, ${wins} wins` : `${runs}戦${wins}勝`;
  if (!main) return { head, main: null };
  const name = raceTitle(main.stage, main.title, en) ?? (en && main.stage === 'maiden' ? 'Maiden race' : CLASS_LABEL[main.stage]);
  return { head, main: en ? `Best win: ${name}` : `主な勝ち ${name}` };
}

/** 戦績の1行（「5戦3勝・主な勝ち 〇〇」。勝ちがなければ「2戦0勝」）。en は英語。 */
export function recordLine(c: { races: readonly RecordRace[] }, en = false): string {
  const p = recordParts(c, en);
  if (!p.main) return p.head;
  return en ? `${p.head} · ${p.main}` : `${p.head}・${p.main}`;
}

/** 2戦目から（決勝のほか）選べるレースの数。 */
const RACE_CHOICES = 3;
/** 今週のイベントの天気・コースに寄せる確率（1つ目のレース）。 */
const EVENT_LEAN = 0.5;

/** 版2の L で、札の1つが格上の G3 になる確率（D204。持ち主の「3回に1回くらい」）。 */
const UPGRADE_CHANCE = 0.34;

/**
 * 次に出られるレース。未勝利戦は3つから選べる（得意なコースと天気で未勝利脱出をねらう）。トーナメントは1つに決まっている。
 * 版2（D204）: L は格上挑戦の G3 が出ることがあり、G1 クラスは G1・G2・G3 の3つから選ぶ。
 */

export function raceOptions(c: Career, playerKey: string): RaceOption[] {
  const no = c.races.length;
  // KAMO CUP の出走権（D227・D257）: 1つ目が KAMO CUP、そのあとにいつもの札（出るかは選べる。前に記録した「0番＝KAMO CUP」の手順も、同じに再現できる）
  const cup = hasKamoCupTicket(c) ? [kamoCupOption(c, playerKey)] : [];
  // 衰えきる戦数に届いたカモ（最後の1戦で G1 を勝った。D265）は、KAMO CUP だけ
  if (cup.length && kamoCupOnly(c)) return cup;
  // 最初のレースは、まだ何も読めないので選ばせない（1つだけ。初めての人が迷わず走らせられる）
  // 2戦目からは、決勝のほかは3つから選べる（得意なコースと天気をねらう）。決勝は1つに決まっている
  const v2 = careerV2(c);
  const count = no > 0 && (c.stage !== 'kessho' || v2) ? RACE_CHOICES : 1;
  // 今週の卵は、同じクラスの同じ戦目なら全員おなじレース表（D116。「今日の G2」が話題にできる。マッチングはクラスで組むので、相手の候補は分かれない）
  // おかわりの卵は、その人だけのレース表
  const card = c.eggNo === 0 ? `card:${c.date}:${c.stage}:${no}` : `opts:${playerKey}:${c.date}:${no}`;
  const r = rng(hashSeed(card));
  // 今週のイベント: その天気・コースが半分ほどの確率で出る（src/core/duckevent.ts）
  const ev = weekEvent(c.date);
  // その日に出るコース（版3から増える。D216）
  const pool = coursesFor(c.date);
  const used = new Set<string>();
  const out: RaceOption[] = [];
  for (let k = 0; k < count; k++) {
    const favored = (ev.courses ?? []).filter((id) => !used.has(id));
    // イベントの天気・コースに寄せるのは、未勝利戦で3つから選ぶときの1つ目だけ（選びがいを残し、トーナメントの天気は変えない。腕の差が縮まないように）
    const lean = r() < EVENT_LEAN && k === 0 && count > 1;
    const pickFavored = lean && favored.length > 0;
    // 乱数は先に1回だけ引く（find の中で引くと、比べるたびに別の数になり、どれにも当たらないことがある）
    const pick = r();
    const favoredCourse = pickFavored ? pool.find((x) => x.id === favored[Math.floor(pick * favored.length)]) : undefined;
    let course = favoredCourse ?? pool[Math.floor(pick * pool.length)]!;
    while (used.has(course.id)) course = pool[Math.floor(r() * pool.length)]!;
    used.add(course.id);
    const w = WEATHERS[Math.floor(r() * WEATHERS.length)]!;
    const weather = ev.weather && lean ? ev.weather : w;
    // レースの種（展開と CPU の相手）は人ごと。コース・天気・レース名・G2 の位置だけ全員おなじにして、上位の人の手順をそっくりまねても同じ結果にならないようにする（D117）
    out.push({ course, weather, seed: hashSeed(`race:${playerKey}:${card}:${k}`), going: goingOf(c.date) });
  }
  // 重賞: 3つのうち1つが G2（相手が強く、勝てば G1 にすぐ届く）、ほかは G3（D112）
  if (c.stage === 'junkessho') {
    const g2 = Math.floor(rng(hashSeed(`grade:${card}`))() * out.length);
    out.forEach((o, k) => (o.grade = k === g2 ? 'g2' : 'junkessho'));
  }
  // 版2（D204）: L は3回に1回ほど、札の1つが格上の G3。G1 クラスは G1（CPU）・G2・G3 の3つ
  if (v2 && c.stage === 'yosen' && count > 1) {
    const gr = rng(hashSeed(`upgrade:${card}`));
    if (gr() < UPGRADE_CHANCE) out[Math.floor(gr() * out.length)]!.grade = 'junkessho';
  }
  if (v2 && c.stage === 'kessho' && count > 1) {
    const order: ('kessho' | 'g2' | 'junkessho')[] = ['kessho', 'g2', 'junkessho'];
    const shift = Math.floor(rng(hashSeed(`grade:${card}`))() * order.length);
    out.forEach((o, k) => (o.grade = order[(k + shift) % order.length]));
  }
  // レース名（L・重賞。同じ表の中で重ならない。D116。版2の G1 クラスの G2・G3 にも）
  if (c.stage === 'yosen' || c.stage === 'junkessho' || (v2 && c.stage === 'kessho')) {
    const nr = rng(hashSeed(`title:${card}`));
    const used2 = new Set<number>();
    for (const o of out) {
      let t = Math.floor(nr() * RACE_PREFIX.length);
      while (used2.has(t)) t = (t + 1) % RACE_PREFIX.length;
      used2.add(t);
      o.title = t;
    }
  }
  return [...cup, ...out];
}

/**
 * レースの出走表（自分のカモ＋CPU のカモ5羽）。本番では、同じ時刻にエントリーした人のカモで埋め、足りない分だけ CPU にする。
 */
/** 自動マッチングで選ばれた、ほかの人のカモ（その人が同じ段で走ったときの記録）。 */
export interface Rival {
  name: string;
  look: number;
  ability: Ability;
  cond: number;
  tactic: Tactic;
  /** 持ち主の呼び名（プレイヤーの番号から作る。本名は持たない）。 */
  owner: string;
  /** ゴーストの番号（留守のあいだの成績に使う）。 */
  gid?: number;
  /** あなたの宿敵のカモ。 */
  nemesis?: boolean;
  /** 覚えていたわざ。 */
  waza?: Waza[];
  /** ついていた悪いくせ（D113）。 */
  kuse?: Kuse[];
  /** そのレースの前の戦績（D240。古いゴーストにはない）。 */
  record?: DuckRecord;
  /** リスナー参戦（D243）: 配信者の部屋に入ったリスナーのカモ（配信者から見て）。 */
  listener?: boolean;
  /** リスナー参戦（D243）: 入った部屋の配信者のカモ（リスナーから見て）。 */
  streamer?: boolean;
}

/** 出走表に戦績を出す決まりの版（D240）。 */
const FIELD_RECORD_RULES = 3;
/**
 * CPU（と戦績のない古いゴースト）の戦績の作り方（D240）: 格ごとの勝ちの数（base）に、強いほど勝ちを足す（区間の能力の平均が from を超えた分、最大 extraMax）。
 * 負けは 0〜lossMax。主な勝ちは、ひとつ下の格のレース（名前の番号は titles 通り）。
 */
const CPU_RECORD = {
  base: { maiden: 0, yosen: 1, junkessho: 2, g2: 2, kessho: 3, retired: 0 } as Record<Stage, number>,
  from: 4,
  extraMax: 4,
  lossMax: 6,
  /** 近走の負けの着順（lossFrom 着〜lossFrom+lossSpread-1 着）。 */
  lossFrom: 2,
  lossSpread: 5,
  titles: 100,
} as const;
/**
 * ライバルの戦績をクラスに合わせる決まりの版（D292。持ち主の「L だったら1勝か2勝、重賞なら L 勝ったカモ・重賞勝ち負けくらい、G1 なら重賞ウィナー」）。
 * 版4までは、強いほど勝ちを最大4つ足していて、L で5勝・重賞で6勝のカモが出ていた。
 */
const CLASS_RECORD_RULES = 5;
/** 版5の、格ごとに足せる勝ちの数の上限（L は1〜2勝・重賞は2〜3勝・G1 は3〜5勝）と、重賞から上の近走の負けの着順の幅（2〜4着。勝ち負け）。 */
const CPU_RECORD_V5 = { extraMax: { maiden: 0, yosen: 1, junkessho: 1, g2: 1, kessho: 2, retired: 0 } as Record<Stage, number>, gradedLossSpread: 3 } as const;
/** ひとつ下の格（主な勝ちに使う）。 */
const CLASS_BELOW: Record<Stage, Stage | null> = { maiden: null, yosen: 'maiden', junkessho: 'yosen', g2: 'junkessho', kessho: 'junkessho', retired: null };

/** CPU の戦績（D240）。格と能力から、種ごとに決まる（能力の乱数の並びは変えない）。版5からは、クラスに合った勝ちの数（D292）。 */
export function cpuRecord(stage: Stage, a: Ability, seed: number, rules = 1): DuckRecord {
  const v5 = rules >= CLASS_RECORD_RULES;
  const extraMax = v5 ? CPU_RECORD_V5.extraMax[stage] : CPU_RECORD.extraMax;
  const lossSpread = v5 && classIndex(stage) >= classIndex('junkessho') ? CPU_RECORD_V5.gradedLossSpread : CPU_RECORD.lossSpread;
  const r = rng(seed ^ SEED_SALT.fieldRecord);
  const mean = (a.run + a.swim + a.fly) / SECTIONS.length;
  const extra = Math.floor(r() * (Math.min(extraMax, Math.max(0, mean - CPU_RECORD.from)) + 1));
  const wins = CPU_RECORD.base[stage] + (stage === 'maiden' ? 0 : extra);
  const runs = wins + Math.floor(r() * (CPU_RECORD.lossMax + 1));
  const below = CLASS_BELOW[stage];
  const title = Math.floor(r() * CPU_RECORD.titles);
  // 近走（D253）: 戦績と食いちがわないように、最近の戦の勝ちの数を、勝ち・負けの数の中におさめる
  const n = Math.min(RECENT_RUNS, runs);
  const lo = Math.max(0, n - (runs - wins));
  const hi = Math.min(n, wins);
  let recentWins = lo + Math.floor(r() * (hi - lo + 1));
  const recent: number[] = [];
  for (let k = 0; k < n; k++) {
    const left = n - k;
    const win = recentWins > 0 && (recentWins >= left || r() < recentWins / left);
    if (win) recentWins--;
    recent.push(win ? 1 : CPU_RECORD.lossFrom + Math.floor(r() * lossSpread));
  }
  return { runs, wins, main: wins > 0 && below ? { stage: below, ...(below === 'maiden' ? {} : { title }) } : null, recent };
}

/** プレイヤーの番号などから、持ち主の呼び名を作る（「三丁目のたぬき」）。 */
export function ownerNickname(seed: string): string {
  const r = rng(hashSeed(`owner:${seed}`));
  return OWNER_PREFIX[Math.floor(r() * OWNER_PREFIX.length)]! + OWNER_CORE[Math.floor(r() * OWNER_CORE.length)]!;
}

/** 大舞台（G1）・おきあがり（大負けの次）のわざで上がる調子。 */
const WAZA_COND = 0.04;
/** 自分のカモの調子: ひと休みのとき（rest）と、そうでないときのぶれの幅（spread）。 */
const PLAYER_COND = { rest: 0.06, spread: 0.06 } as const;
/** CPU の相手の調子のぶれの幅。 */
const CPU_COND_SPREAD = 0.1;

/**
 * 出走表を作る。rivals（自動マッチングで選ばれたほかの人のカモ）があれば、自分以外の枠に先頭から入れ、足りない枠は CPU で埋める。
 */
export function nextField(
  c: Career,
  playerKey: string,
  training: Training,
  option?: RaceOption,
  extraCond = 0,
  tactic: Tactic = 'jizai',
  rivals: readonly Rival[] = [],
  size?: number,
): { field: Entrant[]; option: RaceOption } {
  const opt = option ?? raceOptions(c, playerKey)[0]!;
  const r = rng(opt.seed);
  const grade = opt.grade ?? (c.stage === 'retired' ? 'kessho' : c.stage);
  const level = OPPONENT_LEVEL[grade];
  // 頭数はクラスごと（D126）。未勝利戦・L の6羽は、乱数の引き方も前と同じ
  const lanes = size ?? (opt.cup !== undefined ? KAMO_CUP_FIELD : FIELD_SIZE[grade]);
  // KAMO CUP（D227）の、人のカモが足りない枠は、レジェンドのカモ（並びは種で混ぜる）
  const legends = opt.cup !== undefined ? shuffledLegends(opt.seed) : [];
  const playerLane = 1 + Math.floor(r() * lanes);
  const nameRng = rng(opt.seed ^ SEED_SALT.fieldName);
  // 相手の作戦と持ち主は別の乱数（能力の並びを変えないため）
  const extraRng = rng(opt.seed ^ SEED_SALT.fieldExtra);
  // 作戦のある出走表か（L から。版2からは未勝利戦も。D202）。自分の作戦は、選べるときだけ
  const tournament = tacticsInField(c);
  // 決まりの版4（D273）: CPU の強さをそろえ、その日の調子のぶれを足す
  const balanced = rulesOf(c) >= FIELD_BALANCE_RULES;
  // 選べない作戦（版2の日の大逃げなど。D234）は自在で走る
  const mine = canPickTactic(c) && tacticsFor(rulesOf(c)).includes(tactic) ? tactic : 'jizai';
  const used = new Set<string>([c.name]);
  const field: Entrant[] = [];
  let k = 0;
  // 戦績（D240。版3から）: 自分は本当の戦績、ゴーストは走ったときの戦績、CPU は格と能力から
  const withRecord = rulesOf(c) >= FIELD_RECORD_RULES;
  const rec = (rv: DuckRecord | undefined, a: Ability, lane: number) => (withRecord ? { record: rv ?? cpuRecord(grade, a, opt.seed + lane, rulesOf(c)) } : {});
  for (let lane = 1; lane <= lanes; lane++) {
    if (lane === playerLane) {
      const wz = c.waza ?? [];
      const lastRace = c.races.length ? c.races[c.races.length - 1]! : null;
      const wazaCond =
        (wz.includes('oobutai') && c.stage === 'kessho' ? WAZA_COND : 0) +
        (wz.includes('okiagari') && lastRace && badPlace(lastRace.place, lastRace.clues?.size) ? WAZA_COND : 0);
      field.push({
        name: c.name,
        lane,
        ability: train(c.ability, training),
        // 版4（D275）は、休ませるときも乱数を1回引く（引かないと、後ろの枠の CPU が入れかわっていた）
        cond: (training === 'rest' ? (balanced && r(), PLAYER_COND.rest) : (r() - RAND_CENTER) * PLAYER_COND.spread) + extraCond + wazaCond,
        look: c.look,
        isPlayer: true,
        tactic: mine,
        ...(wz.length ? { waza: [...wz] } : {}),
        ...(c.kuse?.length ? { kuse: [...c.kuse] } : {}),
        ...(withRecord ? { record: careerRecord(c) } : {}),
      });
      continue;
    }
    // 能力・調子・見た目を先に引き、名前は別の乱数で選ぶ（自分のカモの名前で、相手の強さが変わらないように）
    const ability = makeAbility(r, level, undefined, [], balanced);
    const cond = (r() - RAND_CENTER) * CPU_COND_SPREAD;
    const look = Math.floor(r() * LOOK_COUNT);
    const names = duckNamesFor(c.date);
    let nm = names[Math.floor(nameRng() * names.length)]!;
    while (used.has(nm)) nm = names[Math.floor(nameRng() * names.length)]!;
    used.add(nm);
    const t = tournament ? cpuTactic(rulesOf(c), extraRng()) : 'jizai';
    // 自動マッチングで選ばれたほかの人のカモがいれば、その枠はその人のカモ。いなければ CPU（持ち主なし）
    const rv = rivals[k++];
    if (rv)
      field.push({
        name: rv.name,
        lane,
        ability: rv.ability,
        cond: rv.cond,
        look: rv.look,
        // 版2までのレースに入った版3のゴースト（日をまたいだとき）は、前の作戦で走る（D245）
        tactic: tournament ? (tacticsFor(rulesOf(c)).includes(rv.tactic) ? rv.tactic : legacyTactic(rv.tactic)) : 'jizai',
        owner: rv.owner,
        ...(rv.nemesis ? { nemesis: true } : {}),
        ...(rv.listener ? { listener: true } : {}),
        ...(rv.streamer ? { streamer: true } : {}),
        ...(rv.waza?.length ? { waza: rv.waza } : {}),
        ...(rv.kuse?.length ? { kuse: rv.kuse } : {}),
        ...rec(rv.record, rv.ability, lane),
      });
    else if (opt.cup !== undefined) {
      const lg = legends.shift()!;
      const la = legendAbility(lg.name);
      field.push({ name: lg.name, lane, ability: la, cond: 0, look: lg.look, tactic: t, ...rec(undefined, la, lane) });
    } else field.push({ name: nm, lane, ability, cond, look, tactic: t, ...rec(undefined, ability, lane) });
  }
  // その日の調子のぶれ（D273。版4から）: 全員に、レースごとの乱れ（swing）をつける（別の乱数で。ほかの並びは変えない。cond には混ぜない。D275）
  if (balanced) {
    const sw = rng(opt.seed ^ SEED_SALT.daySwing);
    for (const e of field) e.swing = (sw() + sw() + sw() - SWING_CENTER) * 2 * DAY_SWING;
  }
  return { field, option: opt };
}

/** 1レースを走らせて、自分の着順と区間タイムを返す（試算・テスト用）。 */
/** みんなのカモの予想レースの頭数（予想の枠は1〜6）。 */
const FINAL_FIELD = 6;

/**
 * 今夜の予想レース（みんなのカモ）。日付だけで決まり、その日の全員が同じレースを予想して見られる。
 * 未勝利で終わった人も、いちばんの見せ場（決勝と賭け）に参加できるようにするため。本番では、その日の勝ち上がりのカモで組む。
 */
export function dailyFinal(date: string): { field: Entrant[]; option: RaceOption } {
  const key = `final:${date}`;
  const c: Career = { ...newCareer(date, key), stage: 'kessho' };
  const option = raceOptions(c, key)[0]!;
  // みんなのカモの予想レースは6羽のまま（予想の枠は1〜6）
  const { field } = nextField(c, key, 'rest', option, 0, 'jizai', [], FINAL_FIELD);
  const r = rng(option.seed ^ SEED_SALT.finalOwner);
  const owner = () => OWNER_PREFIX[Math.floor(r() * OWNER_PREFIX.length)]! + OWNER_CORE[Math.floor(r() * OWNER_CORE.length)]!;
  return {
    option,
    field: field.map((e) => {
      // 自分の席だった1羽も、決勝の強さのほかの人のカモにする
      if (!e.isPlayer) return e.owner ? e : { ...e, owner: owner() };
      return { ...e, isPlayer: false, ability: makeAbility(r, OPPONENT_LEVEL.kessho), owner: owner(), tactic: legacyTactic(cpuTactic(rulesOf(c), r())) };
    }),
  };
}

/** 出走表を作って1回だけ走らせ、出走表・結果・自分の枠・着順を返す（テスト・試算用。記録は進めない）。 */
export function runOnce(c: Career, playerKey: string, training: Training, option?: RaceOption, record = false, tactic: Tactic = 'jizai') {
  const { field, option: opt } = nextField(c, playerKey, training, option, 0, tactic);
  const result = simulateRace(field, opt.seed, opt.course, opt.weather, record);
  const me = field.findIndex((e) => e.isPlayer);
  return { field, option: opt, result, me, place: result.order.indexOf(me) + 1 };
}

/** 雨巧者・風よみを覚える着順（この着順以内）と、競り勝ちを覚える2着との差（秒、以内）。 */
const WAZA_WEATHER_PLACE = 3;
const SERIKACHI_MARGIN = 0.4;

/** このレースで覚えるわざ（1レースに1つまで。まだ覚えていないもので、場面が重なったら WAZA の順で先のもの）。 */
export function learnWaza(c: Career, rec: RaceRecord): Waza[] {
  const have = new Set(c.waza ?? []);
  const room = WAZA_MAX - have.size;
  if (room <= 0) return [];
  const prev = c.races[c.races.length - 1];
  const ok: Record<Waza, boolean> = {
    // 雨ぎらいのカモは、雨巧者を覚えない（D259。KUSE_FIT_FROM の日の卵から）
    amekosha: rec.weather === 'ame' && rec.place <= WAZA_WEATHER_PLACE && !(c.date >= KUSE_FIT_FROM && c.kuse?.includes('amegirai')),
    kazeyomi: rec.weather === 'kaze' && rec.place <= WAZA_WEATHER_PLACE,
    suashi: rec.lastBest === true,
    dash: rec.firstBest === true,
    serikachi: rec.place === 1 && rec.margin !== undefined && rec.margin <= SERIKACHI_MARGIN,
    // 名人のわざは、調教のコツで覚える（kotsuFrom）
    idaten: false,
    mizukaki: false,
    tsubasa: false,
    oobutai: rec.stage === 'kessho',
    okiagari: !!prev && badPlace(prev.place, prev.clues?.size) && rec.place <= 2,
  };
  const can = WAZA.filter((w) => ok[w] && !have.has(w));
  if (rulesOf(c) < WAZA_MIX_RULES) return can.slice(0, Math.min(room, WAZA_PER_RACE));
  // 版5（D295）: 覚えるかはくじ。覚えるなら、条件を満たしたわざの中から重みつきのくじで（条件のきびしいわざほど選ばれやすい）
  const r = rng(hashSeed(`waza:${c.date}:${c.eggNo}:${c.look}:${c.races.length}`));
  // ひらめき（D304）: 条件と関係なく、まだ持っていないわざを1つ覚えることがある
  const flash = r() < WAZA_MIX.flash;
  const pool = flash ? WAZA.filter((w) => !have.has(w)) : can;
  if (!pool.length) return [];
  if (!flash && r() >= WAZA_MIX.learn) return [];
  const v6 = rulesOf(c) >= WAZA_COMMON_RULES;
  const weightOf = (w: Waza): number => (v6 && WAZA_COMMON.includes(w) ? WAZA_MIX.commonWeight : WAZA_MIX.weight[w]);
  const total = pool.reduce((a, w) => a + weightOf(w), 0);
  let x = r() * total;
  let pick = pool[pool.length - 1]!;
  for (const w of pool) {
    x -= weightOf(w);
    if (x < 0) {
      pick = w;
      break;
    }
  }
  // 条件のゆるいわざ（スタートダッシュ・ラストスパート）は、選ばれても common の見込みでしか覚えない（D305。ほかに条件を満たすわざがないときも、決まりきらないように）
  if (!flash && v6 && WAZA_COMMON.includes(pick) && r() >= WAZA_MIX.common) return [];
  return [pick];
}

/** 覚えるわざをばらけさせる決まりの版（D295。持ち主の「おぼえるわざが一辺倒すぎる」。版4までは条件を満たしたわざの並びの先頭を毎回覚えていた）。 */
const WAZA_MIX_RULES = 5;
/** 版5の、条件を満たしたときに覚える見込みと、わざごとの選ばれやすさ（条件のゆるいラストスパート・スタートダッシュは小さく）。 */
const WAZA_MIX = {
  // D304: 60% → 30%（早く4つの枠が埋まって、よく出るわざに決まりきっていた。版5は戦数で引退しないので、条件を満たす回数も多い）
  learn: 0.3,
  /** ひらめきで、条件と関係なく1つ覚える見込み（1戦ごと。D304）。 */
  flash: 0.06,
  /** 条件のゆるいわざを、選ばれたあとに覚える見込みと、選ばれやすさ（版6。D305・D306）。 */
  common: 0.6,
  commonWeight: 0.6,
  // D304: よく出る雨巧者・風よみを下げ、競り勝ち・大舞台・おきあがり・名人を上げた。版6（D305・D306）は、条件のゆるいスタートダッシュ・ラストスパートを commonWeight にする
  weight: { amekosha: 1, kazeyomi: 1, suashi: 1, dash: 1, serikachi: 3, idaten: 2, mizukaki: 2, tsubasa: 2, oobutai: 3, okiagari: 3 } as Record<Waza, number>,
} as const;
/** 条件のゆるいわざ（最初・最後の区間がいちばん速い）。版6から、選ばれやすさを WAZA_MIX.commonWeight にし、選ばれても common の見込みでしか覚えない（D305・D306）。 */
const WAZA_COMMON: readonly Waza[] = ['suashi', 'dash'];
const WAZA_COMMON_RULES = 6;
/** 1レースで覚えるわざの数の上限（一度に何個も覚えると、ありがたみがない）。 */
export const WAZA_PER_RACE = 1;

/**
 * このレースのあとに直るくせ（D236。決まりの版3から。持ち主の「なにかをきっかけに出遅れ癖がなおる」）。
 * 出遅れぐせは、はじめて勝つ（自信がつく）か、ふれあう調教（人に慣れて、ゲートでおびえなくなる）で直る。
 * 版5（D277）は、ほかのくせも直る: ばてぐせ＝木の実で走りこみ・雨ぎらい＝雨のレースではちみつ湯・気おくれ＝どんぐりで3着まで・よそ見ぐせ＝氷のかけらでひと休み。
 */
function kuseCured(c: Career, rec: RaceRecord): Kuse[] {
  const v = rulesOf(c);
  const ok: Partial<Record<Kuse, boolean>> = {
    deokure: v >= DEOKURE_FIX_RULES && (rec.place === 1 || rec.training === 'fureai'),
    // 版5（D277）: ほかのくせも、エサと調教・レースの組み合わせで直る
    ...(v >= FOOD_LIKE_RULES
      ? {
          batekuse: rec.food === 'kinomi' && rec.training === 'run',
          amegirai: rec.food === 'hachimitsu' && rec.weather === 'ame',
          kiokure: rec.food === 'donguri' && rec.place <= KIOKURE_CURE_PLACE,
          yosomi: rec.food === 'koori' && rec.training === 'rest',
        }
      : {}),
  };
  return (c.kuse ?? []).filter((k) => ok[k]);
}
/** 気おくれが直る着順（この着までに入れば、どんぐりの根性で自信がつく。D277）。 */
const KIOKURE_CURE_PLACE = 3;

/** 引退の予告で試す、いちばん後ろの着順（いちばん多い頭数）。 */
const RISK_PLACE_MAX = 10;

/**
 * 引退の予告（D238。持ち主の「引退イベントが急だよね」）。次のレースで引退になるかを、着順ごとに前もって試す（advance と同じ計算なので、予告と実際がずれない）。
 * last は勝っても負けても最後のレース、lose は from 着以下なら引退（2 なら「勝てなければ」）。引退の心配がなければ null。
 * graded は「重賞を勝ったカモは6着以下で引退」の決まりによるもの（画面に理由を出す。D334）。
 */
export function retireRisk(c: Career, stage: Stage = c.stage): { kind: 'last' } | { kind: 'lose'; from: number; graded?: true } | null {
  if (c.stage === 'retired') return null;
  // KAMO CUP だけが残っているカモ（D265）は、次の1戦（KAMO CUP）で必ず引退
  if (kamoCupOnly(c)) return { kind: 'last' };
  // stage は走るレースの格（選んだレースの格。格上のレースは、4着以下の続きに数えない。D245）
  const out = (place: number) => advance(c, { stage, place, training: 'rest', splits: [] }, false).stage === 'retired';
  if (out(1)) return { kind: 'last' };
  const graded = retireByResults(c) && wonGraded(c.races);
  for (let p = 2; p <= RISK_PLACE_MAX; p++) if (out(p)) return graded ? { kind: 'lose', from: p, graded: true } : { kind: 'lose', from: p };
  return null;
}

/**
 * 着順を受けて、次の段階へ進める。
 * @param canLearn レースの出来事でわざを覚えてよいか（調教のコツで、このレースのわざをもう覚えたときは false）
 */
export function advance(c: Career, rec: RaceRecord, canLearn = true): Career {
  const races = [...c.races, rec];
  let { stage, prize, endReason } = c;
  let earn = c.earn ?? 0;
  let peak = c.peak ?? 0;
  // 版6（D311）: いまのクラスで4着以下が続いている回数
  let outRun = c.outRun ?? 0;
  // シーズン制（D106・D112）: 未勝利戦と L は1着で上のクラスへ。重賞は収得賞金がたまったら G1 へ。G1 の1着は優勝でシーズン終わり。7戦走ったら終わり
  if (stage !== 'retired' && rec.cup !== undefined && kamoCupRules(c)) {
    // 版3（D227）: KAMO CUP は最後の1戦。走ったら、勝っても負けても引退（G1 を勝っているので優勝の引退）
    const grade: Exclude<Stage, 'retired'> = 'kessho';
    prize += PLACE_PRIZE[grade][rec.place - 1] ?? 0;
    stage = 'retired';
    endReason = 'kanso';
  } else if (stage !== 'retired' && careerV2(c)) {
    // 版2（D204）: レースの格は記録のとおり（格上挑戦・G1 クラスの G2・G3 もある）
    const grade: Exclude<Stage, 'retired'> = rec.stage === 'retired' ? stage : rec.stage;
    prize += PLACE_PRIZE[grade][rec.place - 1] ?? 0;
    const win = rec.place === 1;
    // 版3（D224）: 1・2戦目で勝てば、L をとばして重賞へ（2歳・3歳戦のように）
    if (stage === 'maiden' && win) stage = rec.title === LAST_RACE_TITLE || (earlyStakesRules(c) && races.length <= EARLY_STAKES_RACES) ? 'junkessho' : 'yosen';
    else if (stage === 'yosen' && win && grade === 'junkessho') {
      // 格上挑戦の G3 を勝った: 重賞へ。勝った分の収得賞金も入る
      stage = 'junkessho';
      earn += GRADE_EARN.junkessho[0]!;
    } else if (stage === 'yosen' && win) stage = 'junkessho';
    else if (stage === 'junkessho' && (grade === 'junkessho' || grade === 'g2')) {
      earn += GRADE_EARN[grade][rec.place - 1] ?? 0;
      if (earn >= G1_LINE) stage = 'kessho';
    }
    if (stage === 'junkessho' && earn >= G1_LINE) stage = 'kessho';
    peak = Math.max(peak, classIndex(stage));
    // 引退: 4着以下が続く（L・重賞）／未勝利のまま7戦／成長の型の戦数で衰えきる。G1 を勝っていれば優勝の引退
    const resultRetire = rulesOf(c) >= RESULT_RETIRE_RULES;
    const streakNeed = resultRetire ? OUT_STREAK_V5[c.stage] : DAY_OUT_STREAK[c.stage];
    const life = GROWTH[growthOf(c)].life;
    // 早く重賞に上がったカモ（D224）は、3〜5戦目は試しの戦: 4着以下が続いても引退せず、勝てなければ5戦目のあとに L へ下がる
    const trial = stakesTrial(c, races);
    // 版5（D299）: 重賞を勝ったカモは、4着以下が続いても引退せず、6着以下を1回とったら引退。勝っていないカモは、4着以下が3回続いたら
    // 版6（D311）: 4着以下の続きは、そのときのクラスで数える（格上挑戦の G3・G1 クラスの G2 も数える）
    const runRules = rulesOf(c) >= OUT_RUN_RULES;
    outRun = rec.place >= DAY_OUT_PLACE ? (c.outRun ?? 0) + 1 : 0;
    const streak = runRules ? outRun : outStreak(races, c.stage);
    const out = resultRetire && wonGraded(c.races) ? rec.place >= GRADED_WINNER_OUT_PLACE : !trial && stage === c.stage && streakNeed && streak >= streakNeed;
    if (trial && stage === 'junkessho' && races.length === STAKES_TRIAL_LAST && !wonSincePromotion(races)) {
      stage = 'yosen';
      earn = 0;
    }
    // 衰えきる最後の1戦で G1 を勝ったら、引退の前に KAMO CUP の1戦だけ走れる（D265）
    const lastG1 =
      c.date >= LAST_G1_CUP_FROM && kamoCupRules(c) && !out && rec.stage === 'kessho' && rec.place === 1 && !races.some((r) => r.cup !== undefined);
    if (stage === 'maiden' && races.length >= maidenLimit(c)) {
      stage = 'retired';
      endReason = 'mishori';
    } else if (out || (resultRetire ? races.length >= DAY_RACES_MAX_V2 : races.length >= life && !lastG1)) {
      endReason = wonG1(races) ? 'kanso' : stage === 'maiden' ? 'mishori' : 'haitai';
      stage = 'retired';
    }
  } else if (stage !== 'retired') {
    // そのレースの格（重賞なら G3 か G2）
    const grade: Exclude<Stage, 'retired'> = stage === 'junkessho' && (rec.stage === 'g2' || rec.stage === 'junkessho') ? rec.stage : stage;
    prize += PLACE_PRIZE[grade][rec.place - 1] ?? 0;
    if (stage === 'kessho' && rec.place === 1) {
      stage = 'retired';
      endReason = 'kanso';
    } else if (stage === 'maiden' && rec.place === 1 && rec.title === LAST_RACE_TITLE) {
      // ファイナルレース（D130）の1着は、L をとばして重賞へ（一発逆転）
      stage = 'junkessho';
      peak = Math.max(peak, classIndex(stage));
    } else if ((stage === 'maiden' || stage === 'yosen') && rec.place === 1) {
      stage = CLASS_ORDER[CLASS_ORDER.indexOf(stage) + 1]!;
      peak = Math.max(peak, classIndex(stage));
    } else if (stage === 'junkessho') {
      earn += GRADE_EARN[grade as 'junkessho' | 'g2'][rec.place - 1] ?? 0;
      if (earn >= G1_LINE) {
        stage = 'kessho';
        peak = Math.max(peak, classIndex(stage));
      }
    }
    if (c.eggNo === 0) {
      // 今日の卵（D147）: G1 は夜の1戦で終わり／L・重賞は4着以下が続いたら引退／未勝利は7戦で引退／10戦まで
      const streakNeed = DAY_OUT_STREAK[c.stage];
      if (stage === 'kessho' && c.stage === 'kessho') {
        // G1 で負けた（勝てば上で優勝になっている）
        stage = 'retired';
        endReason = 'haitai';
      } else if (stage === c.stage && streakNeed && outStreak(races, c.stage) >= streakNeed) {
        stage = 'retired';
        endReason = 'haitai';
      } else if (stage === 'maiden' && races.length >= SEASON_RACES) {
        stage = 'retired';
        endReason = 'mishori';
      } else if (stage !== 'retired' && races.length >= DAY_RACES_MAX) {
        endReason = stage === 'maiden' ? 'mishori' : 'haitai';
        stage = 'retired';
      }
    } else if (stage !== 'retired' && races.length >= SEASON_RACES) {
      endReason = stage === 'maiden' ? 'mishori' : 'haitai';
      stage = 'retired';
    }
  }
  // 伸びの倍率: エサ（D158）。版2は成長の型の倍率もかける（D204）
  const v2 = careerV2(c);
  const typeGrow = v2 ? GROWTH[growthOf(c)].grow : 1;
  // 版5: いつものエサと同じ区間の調教は、伸びが大きい（D277。小魚 × 泳ぎこみ など）。エサの倍率は foodGrow にまとめた（D333）
  // 版5: ときどき、会心の調教で大きく伸びる（D294）
  const boost = boostAt(c, rec.training);
  let ability = grow(c.ability, rec.training, foodGrow(c.date, rec.food, rec.training) * typeGrow * (boost ? BOOST.mult : 1), rulesOf(c) >= WEAK_RULES);
  // 版2: 成長の型の peak 戦を過ぎると、1戦ごとに衰える
  if (v2 && races.length > GROWTH[growthOf(c)].peak) ability = shiftSections(ability, -DECLINE_PER_RACE);
  if (stage !== c.stage && stage !== 'retired') {
    ability = {
      ...ability,
      run: Math.min(APT_MAX, ability.run + GROW_ON_STAGE_UP),
      swim: Math.min(APT_MAX, ability.swim + GROW_ON_STAGE_UP),
      fly: Math.min(APT_MAX, ability.fly + GROW_ON_STAGE_UP),
    };
  }
  const stageUp = stage !== c.stage && stage !== 'retired';
  const motivation = motivationAfterRace(rec.motivation ?? c.motivation, rec.place, stageUp, rec.clues?.size, { ability: c.ability, rec }).m;
  const learned = canLearn ? learnWaza(c, rec) : [];
  const cured = kuseCured(c, rec);
  const last = { ...rec, ...(learned.length ? { learned } : {}), ...(cured.length ? { cured } : {}), ...(boost ? { boost: true as const } : {}) };
  const kuse = cured.length ? { kuse: (c.kuse ?? []).filter((k) => !cured.includes(k)) } : {};
  // クラスが上がる・下がったら数え直す（引退したときは、そのままにして理由のひとことに使う）
  if (stage !== c.stage && stage !== 'retired') outRun = 0;
  const run = rulesOf(c) >= OUT_RUN_RULES ? { outRun } : {};
  return { ...c, ...kuse, ...run, races: [...c.races, last], stage, prize, endReason, ability, motivation, waza: [...(c.waza ?? []), ...learned], earn, peak };
}

/**
 * 最後のレースで引退が決まったときの、理由のひとこと（D218。結果の画面に出す。持ち主の「F5を押すと引退しちゃった」）。
 * レースの決まりで引退していなければ空（まだ走れる・自分で引退させた・G1 を勝って優勝した 版1）。
 */
export function retireNote(c: Career): string {
  if (c.stage !== 'retired') return '';
  const races = c.races;
  const last = races[races.length - 1];
  if (!last) return '';
  const tail = '、このレースで引退です';
  if (last.stage === 'maiden' && races.length >= maidenLimit(c) && races.every((r) => r.stage === 'maiden'))
    return `未勝利戦を${maidenLimit(c)}戦で勝てなかったので${tail}`;
  // 版5（D299）からは、衰えきる戦数では引退しない。重賞を勝ったカモは6着以下で引退
  if (retireByResults(c)) {
    if (wonGraded(races.slice(0, -1)) && last.place >= GRADED_WINNER_OUT_PLACE && !wonG1(races))
      return `重賞を勝ったカモが${GRADED_WINNER_OUT_PLACE}着以下だったので${tail}`;
    if (races.length >= DAY_RACES_MAX_V2) return `今日走れる${DAY_RACES_MAX_V2}戦に届いたので${tail}`;
  } else if (careerV2(c)) {
    if (races.length >= GROWTH[growthOf(c)].life) return `力を出しきって衰えたので${tail}`;
  } else {
    if (last.stage === 'kessho') return '';
    if (races.length >= DAY_RACES_MAX) return `今日走れる${DAY_RACES_MAX}戦に届いたので${tail}`;
  }
  if (rulesOf(c) >= OUT_RUN_RULES) return !wonGraded(races) && (c.outRun ?? 0) >= OUT_RUN_NOTE ? `${DAY_OUT_PLACE}着以下が続いたので${tail}` : '';
  const need = DAY_OUT_STREAK[last.stage];
  if (need && outStreak(races, last.stage) >= need) return `${DAY_OUT_PLACE}着以下が続いたので${tail}`;
  return '';
}

/** シーズンを、走った分のところで終える（週が終わって7戦走れなかったとき。版2は、プレイヤーが「引退させる」を押したときも。D204）。 */
export function closeSeason(c: Career): Career {
  if (c.stage === 'retired') return c;
  return { ...c, stage: 'retired', endReason: wonG1(c.races) ? 'kanso' : c.stage === 'maiden' ? 'mishori' : 'haitai' };
}

/**
 * 現役生活の点の重み。上がれたクラス1つで top、優勝で champion、G1 の着順が noFinal 着（G1 を走っていない）より1つよいごとに perFinalPlace、
 * 重賞の収得賞金1で perEarn、いちばん上のクラスに1戦早く着くごとに perEarly、平均の着順が placeBase 着より1つよいごとに perPlace。
 */
const CAREER_SCORE = { top: 100, champion: 60, noFinal: 7, perFinalPlace: 6, perEarn: 12, perEarly: 2, placeBase: 6, perPlace: 0.2 } as const;

/** 現役生活の点（珍しさの比べ用）。どこまで勝ち上がったか＋着順。 */
export function careerScore(c: Career): number {
  // シーズン制（D106・D112）: どこまで上がれたか → 優勝 → G1 のいちばんよい着順 → 重賞の収得賞金 → いちばん上のクラスに何戦目で着いたか（早いほどよい）→ 平均の着順
  // 7戦目で上がった（上のクラスを走れなかった）ときも、上がったことは数える（peak）
  let top = c.peak ?? 0;
  for (const r of c.races) top = Math.max(top, classIndex(r.stage));
  const champion = c.races.some((r) => r.stage === 'kessho' && r.place === 1);
  const finals = c.races.filter((r) => r.stage === 'kessho').map((r) => r.place);
  const bestFinal = finals.length ? Math.min(...finals) : CAREER_SCORE.noFinal;
  const firstTop = c.races.findIndex((r) => classIndex(r.stage) === top);
  const early = firstTop >= 0 ? SEASON_RACES - firstTop : 0;
  const avgPlace = c.races.reduce((a, r) => a + r.place, 0) / Math.max(1, c.races.length);
  const earn = top === 2 ? Math.min(G1_LINE, c.earn ?? 0) : 0;
  return (
    top * CAREER_SCORE.top +
    (champion ? CAREER_SCORE.champion : 0) +
    (CAREER_SCORE.noFinal - bestFinal) * CAREER_SCORE.perFinalPlace +
    earn * CAREER_SCORE.perEarn +
    early * CAREER_SCORE.perEarly +
    (CAREER_SCORE.placeBase - avgPlace) * CAREER_SCORE.perPlace
  );
}

/**
 * 同じ卵から生まれた別のカモたち（育て方・レースの選び方はでたらめ）の現役生活を回し、自分が上位何%かを出す。
 * 本番では、30人に届けば、今週の卵を育てた全員と比べる（卵は一羽ずつちがう。D122）。
 */
export function rarityAmong(c: Career, trials = 500): { topPercent: number; trials: number } {
  const better = ghostsBetter(c, 0, trials);
  return { topPercent: topPercentOf(better, trials), trials };
}

/** 上位何%か（同じ点は自分より上に数えない）。 */
export function topPercentOf(better: number, trials: number): number {
  return Math.max(1, Math.ceil(((better + 1) / (trials + 1)) * 100));
}

/** ゴーストのエサのすねるくじの種の範囲（0〜この数-1）。 */
const GHOST_FEED_SEEDS = 1e9;

/**
 * ゴーストと比べるときに走らせるレースの数の上限（D284）。500羽を最後まで走らせると、1羽が8〜10戦するので本番の Workers で20秒をこえ、
 * 画面の待ち時間（10秒）に間に合わなかった。走らせたレースの数で区切る（Workers の時計は計算のあいだ進まないので、時間でなく数で決める）。
 */
export const GHOST_RACE_BUDGET = 600;
/** ゴーストの数の上限（現役生活の短い日でも、これより多くは比べない）。 */
export const GHOST_TRIALS_MAX = 500;
/** ゴーストの数の下限（上位1% を出せるように、99羽より多く比べる。topPercentOf を見る）。 */
export const GHOST_TRIALS_MIN = 100;

/** k 番目のゴースト（同じ卵から生まれ、育て方・レースの選び方がでたらめのカモ）の、引退までの現役生活。 */
export function ghostCareer(c: Career, k: number): Career {
  const choices: Training[] = ['run', 'swim', 'fly', 'rest'];
  const key = `ghost-${k}`;
  let g: Career = { ...newCareer(c.date, key), ability: c.egg, egg: c.egg };
  const r = rng(hashSeed(`ghost:${c.date}:${k}`));
  const foods: Food[] = [];
  while (g.stage !== 'retired') {
    const t = choices[Math.floor(r() * choices.length)]!;
    const f: Food = BASE_FOODS[Math.floor(r() * BASE_FOODS.length)]!;
    const opts = raceOptions(g, key);
    const opt = opts[Math.floor(r() * opts.length)]!;
    const last = g.races.length ? g.races[g.races.length - 1]!.training : null;
    const mot = motivationPrep(g.motivation, t, last, feed(g.ability, f, foods, Math.floor(r() * GHOST_FEED_SEEDS)).mood).m;
    foods.push(f);
    const tac = g.stage === 'maiden' ? 'jizai' : cpuTactic(rulesOf(g), r());
    const { field } = nextField(g, key, t, opt, mot * MOTIVATION_SPEED, tac);
    // 版3の日（D245）は、版3の計算で走らせる（版2までは前のまま、版1の計算）
    const res = simulateRace(field, opt.seed, opt.course, opt.weather, false, 'ryo', rulesOf(g) >= SIX_TACTICS_RULES ? rulesOf(g) : LEGACY_SIM_RULES);
    const me = field.findIndex((e) => e.isPlayer);
    g = advance(g, { stage: g.stage, place: res.order.indexOf(me) + 1, training: t, splits: res.splits[me]!, food: f, motivation: mot });
  }
  return g;
}

/**
 * 同じ卵の別のカモ（k0 番目から k1 番目の手前まで）のうち、自分より上だった数。
 * 画面が固まらないよう、画面側はこれを少しずつ呼ぶ。
 */
export function ghostsBetter(c: Career, k0: number, k1: number): number {
  const mine = careerScore(c);
  let better = 0;
  for (let k = k0; k < k1; k++) if (careerScore(ghostCareer(c, k)) > mine) better++;
  return better;
}

/** k0 番目から k1 番目の手前までのゴーストの点（careerScore）。ためておくのに使う（D285）。 */
export function ghostScores(c: Career, k0: number, k1: number): number[] {
  const out: number[] = [];
  for (let k = k0; k < k1; k++) out.push(careerScore(ghostCareer(c, k)));
  return out;
}

/**
 * ためておいたゴーストの点（scores。0 番目から順）と比べる（D285）。ためていなければ ghostRank と同じ。
 * 少しだけたまっていれば（GHOST_TRIALS_MIN 羽より少なければ）、続きのゴーストを GHOST_TRIALS_MIN 羽まで走らせる。
 */
export function poolRank(c: Career, scores: readonly number[]): { better: number; trials: number } {
  if (!scores.length) return ghostRank(c);
  const mine = careerScore(c);
  const pool = scores.slice(0, GHOST_TRIALS_MAX);
  let better = pool.filter((s) => s > mine).length;
  let k = pool.length;
  for (; k < GHOST_TRIALS_MIN; k++) if (careerScore(ghostCareer(c, k)) > mine) better++;
  return { better, trials: k };
}

/** k 羽のゴーストで、あわせて races 戦走らせたら、比べるのをやめてよいか（D284。少なくとも GHOST_TRIALS_MIN 羽、そこからは走らせたレースの数が予算に届くまで）。 */
export function ghostEnough(k: number, races: number, budget = GHOST_RACE_BUDGET): boolean {
  return k >= GHOST_TRIALS_MAX || (k >= GHOST_TRIALS_MIN && races >= budget);
}

/** ゴーストと比べ、自分より上だった数と、比べた数を返す（D284。どこまで比べるかは ghostEnough）。 */
export function ghostRank(c: Career, budget = GHOST_RACE_BUDGET): { better: number; trials: number } {
  const mine = careerScore(c);
  let better = 0;
  let races = 0;
  let k = 0;
  while (!ghostEnough(k, races, budget)) {
    const g = ghostCareer(c, k);
    races += g.races.length;
    if (careerScore(g) > mine) better++;
    k++;
  }
  return { better, trials: k };
}

/** 引退カードの珍しさの区切り（上位何%以内か）と、それぞれでもらえる pt。 */
const RARITY_LINE = { maboroshi: 1, densetsu: 3, mei: 10, ii: 30 } as const;
const RARITY_PT = { maboroshi: 300, densetsu: 150, mei: 60, other: 20 } as const;

/** 引退カードの珍しさに応じた pt。 */
export function rarityPoints(topPercent: number): number {
  return topPercent <= RARITY_LINE.maboroshi
    ? RARITY_PT.maboroshi
    : topPercent <= RARITY_LINE.densetsu
      ? RARITY_PT.densetsu
      : topPercent <= RARITY_LINE.mei
        ? RARITY_PT.mei
        : RARITY_PT.other;
}

/** 同じ卵の中の順位の二つ名（引退カードに載せる）。 */
export function rarityTitle(topPercent: number): string {
  return topPercent <= RARITY_LINE.maboroshi
    ? 'まぼろしのカモ'
    : topPercent <= RARITY_LINE.densetsu
      ? '伝説のカモ'
      : topPercent <= RARITY_LINE.mei
        ? '名カモ'
        : topPercent <= RARITY_LINE.ii
          ? 'いいカモ'
          : 'のびしろのカモ';
}

/** 読み当ての「性格」の選択肢の数。 */
const TRAIT_CHOICES = 4;

/** 読み当ての「性格」の選択肢（本当の性格1つと、ちがう性格3つ。並びは種で決まる）。 */
export function traitChoices(a: Ability, seed: number): Quirk[] {
  const r = rng(seed ^ SEED_SALT.traitChoices);
  const others = QUIRKS.filter((q) => q !== a.quirk && q !== a.quirk2);
  // 性格が2つあるカモは、2つとも入れる（どちらを選んでも当たり。読みメモに出た性格が選べないことがないように）
  const pick: Quirk[] = [a.quirk, ...(a.quirk2 ? [a.quirk2] : [])];
  while (pick.length < TRAIT_CHOICES) {
    const q = others[Math.floor(r() * others.length)]!;
    if (!pick.includes(q)) pick.push(q);
  }
  for (let i = pick.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pick[i], pick[j]] = [pick[j]!, pick[i]!];
  }
  return pick;
}

/** 引退の答え合わせのひとこと（「実は水が得意でした」）。 */
export function revealLines(a: Ability): string[] {
  const traits = [a.quirk, ...(a.quirk2 ? [a.quirk2] : [])].map((q) => QUIRK_NAME[q]).join('・');
  const best = SECTIONS.reduce<Section>((x, s) => (a[s] > a[x] ? s : x), 'run');
  const worst = SECTIONS.reduce<Section>((x, s) => (a[s] < a[x] ? s : x), 'run');
  return [
    `実は${SECTION_LABEL[best]}が得意でした`,
    `${SECTION_LABEL[worst]}は苦手でした`,
    `実は${WEATHER_LABEL[a.weather]}の日が得意でした`,
    `性格は${traits}でした`,
  ];
}

/** オス・メス（D127）。見た目の番号で決まる（半分ずつ）。見た目と名前だけで、能力には関係しない。 */
export type Sex = 'm' | 'f';
export const SEX_LABEL: Record<Sex, string> = { m: 'オス', f: 'メス' };
/** 見た目の番号から性別を決める（番号をかき混ぜて、オスとメスが半分ずつになるように）。 */
export function sexOf(look: number): Sex {
  // 着せ替えた番号（D214）は、生まれつきの番号で決める（かぶりものを変えても性別は変わらない）
  const born = look % LOOK_COUNT;
  // かけ算のいちばん上のビット（下のビットだと、体の色＝番号の一の位で性別が決まってしまう）
  return Math.imul(born + 1, SEX_HASH.mul) >>> SEX_HASH.topBit === 0 ? 'm' : 'f';
}

/** 見た目の番号の1けた（一の位・十の位・百の位がそれぞれ 0〜9）。 */
const LOOK_DIGIT = 10;

/**
 * 見た目の番号を部品に分ける（一の位が体の色・十の位が頭の模様・百の位がかぶりもの）。
 * 着せ替えた番号（1000 以上。dressedLook）は、千の位から1を引いたものが、かぶりもの（D214）。
 */
export function lookParts(look: number): { body: number; head: number; hat: number } {
  const dressed = Math.floor(look / LOOK_COUNT);
  const hat = dressed > 0 ? dressed - 1 : Math.floor(look / 100) % LOOK_DIGIT;
  return { body: look % LOOK_DIGIT, head: Math.floor(look / LOOK_DIGIT) % LOOK_DIGIT, hat };
}

/**
 * 着せ替えた見た目の番号（D214。お店のかぶりもの）。hat が null なら生まれつきのまま。
 * 百の位をそのまま置きかえると、番号から決める性別（sexOf）が変わってしまうので、
 * 生まれつきの番号（0〜999）に「(かぶりもの + 1) × 1000」を足す。絵を描くときだけ使い、図鑑・肩書き・記録は生まれつきの番号のまま。
 */
export function dressedLook(look: number, hat: number | null): number {
  if (hat === null) return look;
  return bornLook(look) + (hat + 1) * LOOK_COUNT;
}

/**
 * 着せ替えた見た目の番号から、生まれつきの見た目の番号（0〜999）にもどす（D217）。生まれつきの番号はそのまま。
 * レースの出走表には持ち主のかぶりものをかぶった番号が入るので、図鑑（一緒に走った見た目）に数えるときはこれでもどす。
 */
export function bornLook(look: number): number {
  return look % LOOK_COUNT;
}
