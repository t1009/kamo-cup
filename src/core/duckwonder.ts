/**
 * うれしい裏切り（決まりの版26。D418。持ち主の「人の期待を上回ることが発生すると、ゲームっておもしろくなる」「たまには裏切りがあっていい」）。
 * 画面が言ったことは守り、予告なしに、上にだけ外れる出来事。外れて損をすることはない。
 * - 覚醒: 後ろのほうにいたレースの終盤に、急に速くなる（1羽に1回まで。負けが続くほど起きやすい）。その力は引退まで少し残る
 * - 大化け: 「きたえる」の伸びが、メーターの5段を突き抜ける（会心の調教を、これに置きかえた）
 * - びっくり卵: 星のない巣の卵から、星つきなみのカモが生まれる
 * 数はシミュレーションで決めた。duckrace.ts から読むので、ここからは読み込まない。
 */
import { SECTIONS, type Section } from './duckcourse.ts';
import type { NestEgg } from './ducknest.ts';
import { hashSeed, rng } from './duckrng.ts';
import { rulesFor, rulesOf, SIDE_RULES, TIRED_RULES, WONDER_RULES } from './duckrules.ts';

/**
 * 覚醒: 起きるのは afterRaces 戦を走ったあとから。見込みは base ＋ 4着以下が続いた数×perLoss（max まで）。
 * レースの from〜until（全長に対する割合）で、半分より後ろにいたら起き、全長の gain 倍ぶん前に出る。grow は、そのあとずっと残る能力。
 */
export const AWAKE = { afterRaces: 2, base: 0.03, perLoss: 0.08, max: 0.25, from: 0.68, until: 0.76, gain: 0.12, grow: 0.4 } as const;
/** 大化け: 見込みと、伸びの倍率（ふつうの何回ぶんか）。区間の能力が below をこえていたら起きない（上限で切れて、伸びていないのに「何倍も伸びた」と言うことになる）。 */
export const BAKE = { chance: 0.1, grow: 4, below: 7 } as const;
/** びっくり卵: 見込みと、いくつ星の卵と同じ強さで生まれるか。 */
export const SURPRISE = { chance: 0.12, stars: 2 } as const;
/** 負けとみる着順（これより後ろ）。 */
const PODIUM = 3;

/** 起きるかを決めるのに見るもの（Career）。 */
export interface Duck {
  date: string;
  eggNo: number;
  look: number;
  races: readonly { place: number; awake?: true }[];
}
/** 出来事につく記録の印。 */
export interface WonderMarks {
  /** 大化けで、いつもの何倍も伸びた。 */
  bake?: true;
  /** このレースで覚醒した。 */
  awake?: true;
  /** チャンスの日（版31。D434）: 予告のあったチャンスの札を選んだ・選んだあとに分かった。 */
  lucky?: 'told' | 'hidden';
  /** 先着した昨日のカモの、引退の記録の番号（D466）。 */
  passed?: number;
}

/** そのカモの、その1戦のくじ（0 以上 1 未満。サーバーと画面で同じ）。 */
export const roll = (what: string, c: Duck): number => rng(hashSeed(`${what}:${c.date}:${String(c.eggNo)}:${String(c.look)}:${String(c.races.length)}`))();

/** 4着以下が、いま何回続いているか。 */
function losses(races: Duck['races']): number {
  const good = races.findLastIndex((r) => r.place <= PODIUM);
  return races.length - 1 - good;
}

/** 次の1戦で、後ろのほうにいたら覚醒するか。 */
export function awakens(c: Duck): boolean {
  if (rulesOf(c) < WONDER_RULES || c.races.length < AWAKE.afterRaces || c.races.some((r) => r.awake)) return false;
  return roll('awake', c) < Math.min(AWAKE.max, AWAKE.base + AWAKE.perLoss * losses(c.races));
}

/** 覚醒した1戦で、衰えないか（版33から。版32までは、衰えはじめたカモでは、覚醒の伸びが衰えで消えていた。D448）。 */
export const staysYoung = (c: { date: string }, race: WonderMarks): boolean => race.awake === true && rulesOf(c) >= TIRED_RULES;

/** その1戦の「きたえる」で、大化けするか（c は走る前のカモ。区間をきたえた日だけ。1戦目と、走ったら引退する KAMO CUP では起きない。版31からは duckluck.ts の planEvent）。 */
export function bakesIn(c: Duck & { ability: Record<Section, number> }, race: { plan?: string; cup?: number; training: string }): boolean {
  const section = SECTIONS.find((s) => s === race.training);
  if (!section || (race.plan ?? 'drill') !== 'drill' || race.cup !== undefined) return false;
  if (rulesOf(c) < WONDER_RULES || rulesOf(c) >= SIDE_RULES || c.races.length === 0 || c.ability[section] > BAKE.below) return false;
  return roll('bake', c) < BAKE.chance;
}

/** その日の eggNo 羽目に割る巣の卵が、びっくり卵か。 */
export const isSurprise = (egg: NestEgg | null | undefined, date: string, eggNo: number): boolean =>
  egg?.stars === 0 && rulesFor(date) >= WONDER_RULES && rng(hashSeed(`egg:${String(egg.id)}:${date}:${String(eggNo)}`))() < SURPRISE.chance;

/** 生まれつきの強さを決める卵（びっくり卵なら、星つきの卵とみなす）。 */
export const bornEgg = (egg: NestEgg | undefined, date: string, eggNo: number): NestEgg | undefined =>
  egg && isSurprise(egg, date, eggNo) ? { ...egg, stars: SURPRISE.stars } : egg;

/** レースの中の覚醒。 */
export interface Awakening {
  /** i のカモが、もう覚醒したか。 */
  on: (i: number) => boolean;
  /** この tick で覚醒したか（prog は進み 0〜1、rank は 0 が先頭）。 */
  starts: (i: number, prog: number, rank: number) => boolean;
  /** 覚醒した分で、この tick に余計に進む距離（m）。 */
  push: (i: number, prog: number) => number;
}
/** レースの中の覚醒を数える（印 awake のあるカモだけ。なければ何もしない）。 */
export function awakening(field: readonly { awake?: boolean }[], raceLength: number): Awakening {
  /** 覚醒したときの進みと、もう前に出た分（m）。 */
  const runs = new Map<number, { from: number; done: number }>();
  return {
    on: (i) => runs.has(i),
    starts: (i, prog, rank) => {
      const now = field[i]?.awake === true && !runs.has(i) && prog >= AWAKE.from && prog < AWAKE.until && rank >= Math.floor(field.length / 2);
      if (now) runs.set(i, { from: prog, done: 0 });
      return now;
    },
    push: (i, prog) => {
      const run = runs.get(i);
      if (!run) return 0;
      const due = AWAKE.gain * raceLength * Math.min(1, (prog - run.from) / (1 - run.from));
      const step = due - run.done;
      run.done = due;
      return step;
    },
  };
}

/**
 * 覚醒したあとの、そのカモの弱気な実況（キツネのひとこと）を外す（「覚醒だ！」のすぐあとに「力尽きた……」と言わないように）。本当に転んだときなどは残す。
 * 画面に出すときだけ使う。レースの結果には残し、性格や気質の手がかりは読みメモにたまる。
 */
export function withoutWorry<E extends { tick: number; who: string; i?: number; hap?: string }>(
  events: E[],
  effects: readonly { i: number; kind: string; from: number }[],
): E[] {
  const awoke = effects.find((x) => x.kind === 'awake');
  if (!awoke) return events;
  return events.filter((event) => event.i !== awoke.i || event.tick < awoke.from || event.who !== 'kitsune' || event.hap !== undefined);
}

/**
 * 会心の調教（D294。持ち主の「たまに調教でかなり成長するようにもしてほしい」）: 版5から版25まで、区間の調教で、chance の見込みで伸びが mult 倍。
 * 版26からは大化けに置きかえた。
 */
export const BOOST = { chance: 0.12, mult: 2.5 } as const;
/** 会心の調教が始まった決まりの版。 */
const BOOST_RULES = 5;

/** この1戦の調教が、会心の調教になるか（D294）。 */
export function boostAt(c: Duck, training: string): boolean {
  const rules = rulesOf(c);
  if (rules < BOOST_RULES || rules >= WONDER_RULES || !SECTIONS.includes(training as Section)) return false;
  return roll('boost', c) < BOOST.chance;
}
