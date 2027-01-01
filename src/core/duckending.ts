/**
 * 引退のエンディング（D212）の中身。持ち主の「エンディングがあっさりすぎる。もうちょっと演出を」。
 * 読み当ての問題ごとの〇×と、一生の思い出の行（デビュー・初勝利・昇級・見せ場・G1・走った数。D286）。画面の演出は src/web/duck/ending-view.ts（お別れ）と answer-view.ts（答え合わせ）。
 */
import { bestSections } from './duckanswer.ts';
import { crownHead, MAIDEN_HEAD } from './duckhead.ts';
import { PHOTO_FINISH_TICKS, TICKS_PER_SEC } from './duckclock.ts';
import {
  advance,
  CLASS_LABEL,
  CLASS_ORDER,
  classIndex,
  growthOf,
  pastPeak,
  retireRisk,
  rulesOf,
  type Career,
  type Kuse,
  type RaceRecord,
  type Stage,
  winLevel,
  type Waza,
} from './duckrace.ts';
import { DAY_RACES_MAX_V2 } from './duckgrowth.ts';
import { GROWTH_PEAK_RULES } from './duckrules.ts';
import { careerHead, type QuizAnswer } from './duckturn.ts';

/** 読み当ての問題ごとの当たり外れ（quizHits と同じ決まり。いちばん得意な区間が同点なら、どれでも当たり）。 */
export function quizMarks(c: Career, q: QuizAnswer): { section: boolean; weather: boolean; trait: boolean } {
  const a = c.ability;
  return { section: bestSections(a).includes(q.section), weather: q.weather === a.weather, trait: q.trait === a.quirk || q.trait === a.quirk2 };
}

/** 見せ場の種類（D286）。 */
export type ShineKey = 'awake' | 'comeback' | 'bigWin' | 'photoWin' | 'streak' | 'photoLoss' | 'waza' | 'cured';

/** 勝ち方の見せ場。 */
export type WinShine = Extract<ShineKey, 'awake' | 'comeback' | 'bigWin' | 'photoWin'>;

/** 思い出の1行（key で文を決める。n は何戦目・何着・何戦、label はクラスの名前。見せ場は、そのレースの格・名前の番号・着差など）。 */
export interface Memory {
  key:
    | 'debut'
    | 'debutWin'
    | 'firstWin'
    | 'reach'
    | 'climb'
    | 'g1close'
    | 'gradedClose'
    | 'g1tries'
    | 'g1win'
    | 'final'
    | 'bestWin'
    | 'notYet'
    | 'races'
    | ShineKey;
  n?: number;
  label?: string;
  /** 初勝利の前に負けた数。 */
  losses?: number;
  /** まとめて上がったクラスの名前（下から順）。 */
  labels?: string[];
  /** 見せ場のレースの格と名前の番号（raceTitle で名前にする）。 */
  stage?: Stage;
  title?: number;
  /** 着差（計算の秒。画面には duckclock.ts の clockSec を通して出す）。 */
  margin?: number;
  /** 結果の画面で見せた着差（レースの時計の秒。勝ちなら2着との差。D460 より前の記録は、勝てなかった G1 だけ）。 */
  gap?: number;
  /** 着順（勝てなかった G1・覚醒したレース・最後の大舞台）。 */
  place?: number;
  /** 勝てなかった G1 の、着順のならび。 */
  places?: number[];
  /** 最後の大舞台の番号（finalName で名前にする。なければ、ふつうのレースで終わったカモの、最後の1戦）。 */
  cup?: number;
  /** G1・最後の大舞台の勝ち方（ふつうの勝ちなら、なし）。 */
  how?: WinShine;
  /** 連勝の数。 */
  wins?: number;
  waza?: Waza;
  kuse?: Kuse;
  /** 2着の数（結びの行）。 */
  seconds?: number;
  /** 勝ちの行につなげる、前の話（D460）。 */
  link?: MemoryLink;
  /** いちばん後ろの着順だったか（最後の1戦）。 */
  isTail?: boolean;
  /** 結びの行（races）の言い方。なければ、ふつうの言い方。 */
  closing?: Closing;
}
/** 勝ちの行につなげる、前の話（D460。「8戦目に負けたレースを、11戦目に勝つ。本物の筋書きなのに、ゲームが気づいていない」）: 前に負けた同じレース（n は何戦目か）・n 着以下なら引退の日だった。 */
export interface MemoryLink {
  kind: 'revenge' | 'brink';
  n: number;
}
/** 結びの言い方（D459）: 1度も負けなかった・最後の大舞台で優勝した・G1 を勝った・G1 で2〜3着・重賞を勝った・2着が多かった（D460）・1日の上限まで走った。 */
export type Closing = 'perfect' | 'crown' | 'top' | 'near' | 'graded' | 'often2nd' | 'all';
/** 「いつも、あと少しのところにいた」と言う、2着の数（これ以上）。 */
const OFTEN_SECOND = 3;
/** 2着の数。 */
const secondsOf = (races: readonly RaceRecord[]): number => races.filter((r) => r.place === 2).length;

/** 大差の勝ちとする着差（計算の秒）。 */
const BIG_WIN_SEC = 0.5;
/** くちばし差とする着差（計算の秒。写真判定の札と同じ境目）。 */
const PHOTO_SEC = PHOTO_FINISH_TICKS / TICKS_PER_SEC;
/** 出だしでおくれたとする、最初の区間の速さの順位（これより下）。 */
const COMEBACK_FIRST_RANK = 4;
/** 連勝として出す数（これ以上。2連勝は、付け足しに見えたので言わない。D459）。 */
const STREAK_MIN = 3;
/** 「一度も負けなかった」と言う、いちばん少ない戦数。 */
const PERFECT_RACES = 3;
/** 見せ場を選ぶとき、上のクラスのレースを先にするための重み（着差や区間の順位より大きい数）。 */
const CLASS_WEIGHT = 10;
/** 重賞のクラスの番号（結びの言い方に使う）。 */
const GRADED_CLASS = 2;
/** 見せ場の行の数の上限。 */
const SHINE_MAX = 2;
/** 見せ場を選ぶ順（前ほど先に選ぶ）。 */
const SHINE_ORDER: readonly ShineKey[] = ['awake', 'comeback', 'bigWin', 'photoWin', 'streak', 'photoLoss', 'waza', 'cured'];

/** レースの見せ場の行（そのレースの格・名前の番号つき）。 */
function shineOf<Key extends Memory['key']>(key: Key, i: number, r: RaceRecord, more: Partial<Memory> = {}): Memory & { key: Key } {
  return { n: i + 1, stage: r.stage, ...(r.title !== undefined ? { title: r.title } : {}), ...more, key };
}

/** いちばん後ろの着順だったか。 */
const tailOf = ({ place, clues }: RaceRecord): Pick<Memory, 'isTail'> => (clues?.size === place ? { isTail: true } : {});

/** そのレースの着差（計算の秒と、結果の画面で見せた秒）。 */
function timeOf({ margin, gap }: RaceRecord): Pick<Memory, 'margin' | 'gap'> {
  return { ...(margin === undefined ? {} : { margin }), ...(gap === undefined ? {} : { gap }) };
}

/** そのレースの、勝ち方か負け方の見せ場と、選ぶ重み。覚醒したレースは、そのことだけを言う（D457）。 */
function raceShines(r: RaceRecord, i: number): [Memory & { key: ShineKey }, number][] {
  const level = classIndex(r.stage);
  if (r.awake) return [[shineOf('awake', i, r, { place: r.place }), level]];
  const { margin = 0, firstRank = 0 } = r;
  const photo = r.margin !== undefined && margin < PHOTO_SEC;
  if (r.place === 2 && photo) return [[shineOf('photoLoss', i, r, timeOf(r)), level]];
  const found: [Memory & { key: ShineKey }, number][] = [];
  if (r.place !== 1) return found;
  if (firstRank >= COMEBACK_FIRST_RANK) found.push([shineOf('comeback', i, r, timeOf(r)), level * CLASS_WEIGHT + firstRank]);
  if (margin >= BIG_WIN_SEC) found.push([shineOf('bigWin', i, r, timeOf(r)), level * CLASS_WEIGHT + margin]);
  if (photo) found.push([shineOf('photoWin', i, r, timeOf(r)), level]);
  return found;
}

/** 勝ち方の見せ場。 */
const WIN_SHINES: ReadonlySet<Memory['key']> = new Set<WinShine>(['comeback', 'bigWin', 'photoWin']);
/** そのレースの勝ちを言う行。 */
const WON_KEYS: ReadonlySet<Memory['key']> = new Set<Memory['key']>([...WIN_SHINES, 'debutWin', 'firstWin', 'bestWin', 'g1win']);
/** 勝ち方か（覚醒して勝ったのもふくむ）。 */
const isHow = (key: ShineKey): key is WinShine => key === 'awake' || WIN_SHINES.has(key);
/** そのレースの勝ち方（ふつうの勝ち・負けなら空）。 */
function howOf(r: RaceRecord, i: number): Pick<Memory, 'how'> {
  if (r.place !== 1) return {};
  const how = raceShines(r, i)
    .map(([memory]) => memory.key)
    .find((key) => isHow(key));
  return how ? { how } : {};
}
/** いつも残す見せ場か（覚醒したレースと、勝ち方）。 */
const strong = (m: Memory): boolean => m.key === 'awake' || WIN_SHINES.has(m.key);
/** 一生の見せ場の候補（種類ごとに1つ。上のクラスのレース・大きい差を選ぶ）。*/
function shines(races: readonly RaceRecord[]): Memory[] {
  const pick = new Map<ShineKey, { m: Memory; w: number }>();
  const offer = (m: Memory & { key: ShineKey }, w: number) => {
    const old = pick.get(m.key);
    if (!old || w > old.w) pick.set(m.key, { m, w });
  };
  let run = 0;
  races.forEach((r, i) => {
    for (const [memory, weight] of raceShines(r, i)) offer(memory, weight);
    run = r.place === 1 ? run + 1 : 0;
    if (run >= STREAK_MIN) offer({ key: 'streak', n: i + 1, wins: run, stage: r.stage }, run);
    const w = r.learned?.[0];
    if (w && !pick.has('waza')) offer(shineOf('waza', i, r, { waza: w }), 0);
    const k = r.cured?.[0];
    if (k && !pick.has('cured')) offer(shineOf('cured', i, r, { kuse: k }), 0);
  });
  const found = SHINE_ORDER.flatMap((k) => pick.get(k)?.m ?? []);
  // 同じレースの勝ち方を、2行で言わない（D456）
  return found.filter((x, i) => !WIN_SHINES.has(x.key) || !found.slice(0, i).some((y) => WIN_SHINES.has(y.key) && y.n === x.n));
}

/** 見せ場を言わないレースにする（着順だけ残す）。 */
const plain = ({ stage, place, training, splits }: RaceRecord): RaceRecord => ({ stage, place, training, splits });

/** G1（最後の大舞台もふくむ）の勝ちか。 */
const isG1Win = (r: RaceRecord): boolean => r.stage === 'kessho' && r.place === 1;

/** 惜しかった G1 とする、1着との差の上限（計算の秒。画面の時計で、およそ2秒）。 */
const G1_NEAR_SEC = 0.35;
/** 着順を先に見る、G1 の着（これ以内なら、着差が大きくても思い出にする。D459）。 */
const G1_MEDAL = 3;
/** G1 の思い出を選ぶ順（3着以内は着順で、ほかは着差で）。 */
const medalOf = (r: RaceRecord): number => Math.min(r.place, G1_MEDAL + 1);
/** 勝てなかったカモの、いちばんよかった G1（3着以内ならいちばん上の着順、なければ着差のいちばん小さいもの。勝ったか、出ていないか、大きく離されていればなし。D454・D459）。 */
function closeG1(races: readonly RaceRecord[]): Memory[] {
  if (races.some((r) => isG1Win(r))) return [];
  const runs = races.flatMap((r, i) => (r.stage === 'kessho' && r.margin !== undefined ? [{ r, i, margin: r.margin }] : []));
  const best = runs.toSorted((a, b) => medalOf(a.r) - medalOf(b.r) || a.margin - b.margin)[0];
  if (!best || (best.r.place > G1_MEDAL && best.margin > G1_NEAR_SEC)) return [];
  const { r, i, margin } = best;
  const { title } = r;
  // くちばし差の2着は、見せ場と同じ言い方にする（くやしい2着を、2行で言わない）
  if (r.place === 2 && margin < PHOTO_SEC) return [shineOf('photoLoss', i, r, timeOf(r))];
  return [{ key: 'g1close', n: i + 1, stage: r.stage, place: r.place, ...timeOf(r), ...(title === undefined ? {} : { title }) }];
}

/** 重賞を勝てなかったカモの、いちばん惜しかった重賞（2着か3着。G1 はのぞく。D460。「0.6秒差の2着が、お別れに出てこない」）。 */
function closeGraded(races: readonly RaceRecord[]): Memory[] {
  if (races.some((r) => r.place === 1 && classIndex(r.stage) >= GRADED_CLASS)) return [];
  const runs = races.flatMap((r, i) => (r.stage === 'junkessho' || r.stage === 'g2' ? [{ r, i, margin: r.margin ?? Infinity }] : []));
  const best = runs
    .filter(({ r, margin }) => r.place > 1 && r.place <= G1_MEDAL && margin < Infinity)
    .toSorted((a, b) => a.r.place - b.r.place || a.margin - b.margin)[0];
  // 覚醒したレースは、見せ場の行が言う
  if (!best || best.r.awake) return [];
  const { r, i, margin } = best;
  // くちばし差の2着は、見せ場と同じ言い方にする（G1 と同じ）
  if (r.place === 2 && margin < PHOTO_SEC) return [shineOf('photoLoss', i, r, timeOf(r))];
  return [shineOf('gradedClose', i, r, { place: r.place, ...timeOf(r) })];
}

/** 惜しくもなかった G1 の挑戦（挑んだ数と着順。D459。「G1 に3回挑んだ話が、1行もない」）。勝ったか、惜しかった G1 を言うカモは、なし。 */
function triedG1(races: readonly RaceRecord[], told: readonly Memory[]): Memory[] {
  const runs = races.flatMap((r, i) => (r.stage === 'kessho' ? [{ place: r.place, n: i + 1 }] : []));
  if (runs.length === 0 || told.length > 0 || races.some((r) => isG1Win(r))) return [];
  return [{ key: 'g1tries', n: runs.at(-1)!.n, places: runs.map(({ place }) => place) }];
}

/** いちばん大きな勝ち（同じ大きさなら、あとのもの）。 */
const biggest = <T extends { r: RaceRecord }>(wins: readonly T[]): T | undefined => wins.toSorted((a, b) => winLevel(a.r.stage) - winLevel(b.r.stage)).at(-1);

/** いちばん上のクラスの勝ち（L より上。G1 を勝ったカモは、その行があるので言わない。D459。辛口レビューの「いちばんの勝ちを忘れる引退式があるか」）。 */
function bestWin(races: readonly RaceRecord[], firstWin: number): Memory[] {
  const wins = races.flatMap((r, i) => (r.place === 1 && i !== firstWin && classIndex(r.stage) > 0 ? [{ r, i }] : []));
  const best = biggest(wins);
  if (!best || races.some((r) => isG1Win(r))) return [];
  const { r, i } = best;
  return [{ key: 'bestWin', n: i + 1, stage: r.stage, ...(r.title === undefined ? {} : { title: r.title }), ...timeOf(r) }];
}

/** いちばん強い時期の前に引退した、G1 を勝っていない晩成のカモか（D459。「いちばん悔しい事実を、表の1行にするな」）。 */
const beforePeak = (c: Career): boolean =>
  !c.races.some((r) => isG1Win(r)) && rulesOf(c) >= GROWTH_PEAK_RULES && growthOf(c) === 'bansei' && !pastPeak(c, c.races.length);

/** 結びの言い方（当てはまらなければ、ふつう）。 */
function closingOf(races: readonly RaceRecord[]): Closing | undefined {
  const last = races.at(-1);
  if (races.length >= PERFECT_RACES && races.every((r) => r.place === 1)) return 'perfect';
  if (last?.cup !== undefined && last.place === 1) return 'crown';
  const g1 = Math.min(...races.filter((r) => r.stage === 'kessho').map((r) => r.place));
  if (g1 === 1) return 'top';
  if (g1 <= G1_MEDAL) return 'near';
  if (races.some((r) => r.place === 1 && classIndex(r.stage) >= GRADED_CLASS)) return 'graded';
  if (secondsOf(races) >= OFTEN_SECOND) return 'often2nd';
  return races.length >= DAY_RACES_MAX_V2 ? 'all' : undefined;
}

/** まだ1戦も走っていないころにもどしたカモ。 */
const unraced = (c: Career): Career => ({ ...c, stage: 'maiden', races: [], earn: 0, outRun: 0, peak: 0, endReason: null });
/** 卵からはじめて、before 戦まで走ったところのカモ。 */
function careerAt(c: Career, before: number): Career {
  let now = unraced(c);
  for (const race of c.races.slice(0, before)) now = advance(now, race, false);
  return now;
}
/** 勝ったレース（何戦目か）につなげる、前の話: 負ければ引退の日だった・同じ名前のレースに、前に出たときは負けていた。なければ undefined。 */
function linkOf(c: Career, n: number): MemoryLink | undefined {
  const { stage, title, cup } = c.races[n - 1]!;
  if (cup !== undefined) return undefined;
  const lost = title === undefined ? -1 : c.races.slice(0, n - 1).findLastIndex((r) => r.stage === stage && r.title === title && r.cup === undefined);
  if (lost !== -1 && c.races[lost]!.place > 1) return { kind: 'revenge', n: lost + 1 };
  const risk = retireRisk(careerAt(c, n - 1), stage);
  return risk?.kind === 'lose' ? { kind: 'brink', n: risk.from } : undefined;
}
/** 勝ちの行に、前の話をつなげる。 */
function linked(c: Career, memory: Memory): Memory {
  const isWin = WON_KEYS.has(memory.key) || (memory.key === 'awake' && memory.place === 1);
  const link = isWin && memory.n !== undefined ? linkOf(c, memory.n) : undefined;
  return link ? { ...memory, link } : memory;
}

/** 上がったクラスと、そのクラスではじめて走った戦目 n・上がった日の戦目 at（下から順）。格上に挑んだだけのクラスは入れない（D456。L のまま引退したのに「重賞までかけ上がった」と出ていた）。クラスだけ上がって、走っていない G1 も入れない（D459。2着までで上がる G2 のあと、G1 に出ないまま引退したとき）。 */
function climbs(c: Career): { n: number; at: number; label: string }[] {
  const out: { n: number; at: number; label: string }[] = [];
  let now = unraced(c);
  for (const race of c.races) {
    now = advance(now, race, false);
    // 上がったクラスで走るのは、次のレースから
    const n = Math.min(now.races.length + 1, c.races.length);
    for (let level = out.length + 1; level <= (now.peak ?? 0); level++) out.push({ n, at: now.races.length, label: CLASS_LABEL[CLASS_ORDER[level]!] });
  }
  const ranG1 = c.races.some((r) => r.stage === 'kessho');
  return out.filter(({ label }) => ranG1 || label !== CLASS_LABEL.kessho);
}

/** 最後の大舞台（KAMO CUP・KAMO DERBY）の行。走っていなければ、なし（D459。「最後の一戦を語らない引退式があるか」）。 */
function finalRace(races: readonly RaceRecord[]): Memory[] {
  const i = races.findIndex((r) => r.cup !== undefined);
  const r = races[i];
  if (r?.cup === undefined) return [];
  const { cup, place } = r;
  return [{ key: 'final', n: i + 1, cup, place, ...tailOf(r), ...howOf(r, i), ...timeOf(r) }];
}

/** ふつうのレースで終わったカモの、最後の1戦: 惜しかったか（2着か3着。D459。「0.3秒差の2着だったのに、ひとことも無い」）、重賞か G1 なら何着でも（D460。「最後の G1 を、なかったことにした」）。told は、もうほかの行で言った戦目。 */
function lastRace(races: readonly RaceRecord[], told: ReadonlySet<number | undefined>): Memory[] {
  const r = races.at(-1)!;
  const { stage, title, place } = r;
  if (r.cup !== undefined || place === 1 || r.margin === undefined || told.has(races.length)) return [];
  // 大きく負けた日は、名前のある大きなレースのときだけ言う
  if (place > G1_MEDAL && (title === undefined || classIndex(stage) < GRADED_CLASS)) return [];
  return [{ key: 'final', n: races.length, stage, place, ...tailOf(r), ...timeOf(r), ...(title === undefined ? {} : { title }) }];
}

/** はじめて G1 を勝った日の行。 */
function firstG1(races: readonly RaceRecord[]): Memory[] {
  const i = races.findIndex((r) => r.cup === undefined && isG1Win(r));
  const r = races[i];
  if (!r) return [];
  return [
    {
      key: 'g1win',
      n: i + 1,
      stage: r.stage,
      ...(r.title === undefined ? {} : { title: r.title }),
      ...timeOf(r),
      ...howOf(r, i),
    },
  ];
}

/** デビューと結びのあいだの行が、これより多ければ、付け足しの行を言わない。 */
const BUSY_LINES = 3;
/** 付け足しの行（昇級・わざ・くせ）。 */
const FILLERS: ReadonlySet<Memory['key']> = new Set<Memory['key']>(['reach', 'climb', 'waza', 'cured']);
/** 話すことが多いカモは、付け足しの行を言わない（D459。山場の勝ちと、昇級の知らせが、同じ重さで並んでいた）。 */
function trim(lines: readonly Memory[]): Memory[] {
  const main = lines.filter((m) => !FILLERS.has(m.key));
  return main.length >= BUSY_LINES ? main : [...main, ...lines.filter((m) => FILLERS.has(m.key)).slice(0, BUSY_LINES + 1 - main.length)];
}

/** ふつうの成績のカモと、重賞までのカモが、結びで名前を出すレース（いちばん大きな勝ち。同じ大きさなら、あとのもの。D460）。 */
function proudRace(races: readonly RaceRecord[]): Pick<Memory, 'stage' | 'title'> {
  const best = biggest(races.flatMap((r) => (r.place === 1 && r.cup === undefined ? [{ r }] : [])))?.r;
  return best ? { stage: best.stage, ...(best.title === undefined ? {} : { title: best.title }) } : {};
}

/**
 * 一生の思い出の行（上から順に、ふりかえる順）。D286: デビュー → 初勝利（連敗のあとなら、その数）→ 昇級（2つ以上はまとめて1行）→
 * 見せ場（覚醒・差し切り・大差・くちばし差・連勝・わざ・くせが直った から2つまで）→ 勝てなかった G1 のうち、いちばん惜しかったもの（あれば、見せ場を1つ減らして、いつもここ。D454）→ G1 の勝ち → 最後の大舞台 → 走った数と勝った数。
 * G1 の勝ち・最後の大舞台は、勝ち方までその行で言うので、見せ場には入れない（同じ勝ちを2行で言わない。D459）。
 */
export function careerMemories(c: Career): Memory[] {
  const out: Memory[] = [];
  const first = c.races[0];
  if (!first) return out;
  out.push(first.place === 1 ? { key: 'debutWin', ...howOf(first, 0), ...timeOf(first) } : { key: 'debut', n: first.place });
  const firstWin = c.races.findIndex((r) => r.place === 1);
  if (firstWin > 0) {
    const won = c.races[firstWin]!;
    out.push({ key: 'firstWin', n: firstWin + 1, losses: firstWin, ...howOf(won, firstWin), ...timeOf(won) });
  }
  // 上がったクラス（L・重賞・G1）。2つ以上なら、まとめて1行
  const reach = climbs(c);
  if (reach.length === 1) out.push({ key: 'reach', n: reach[0]!.n, label: reach[0]!.label });
  if (reach.length > 1) out.push({ key: 'climb', n: reach.at(-1)!.at, labels: reach.map((x) => x.label) });
  // はじめての勝ちは、勝ち方までその行で言うので、見せ場に入れない（同じ日の話を2行でしていた。D459）
  // 惜しかった G1 を言うカモは、見せ場を1つ減らして、行の数をそろえる（D454。レビューの「お別れが前半の話で終わる」）
  const closeG = closeG1(c.races);
  const near = closeG.length > 0 ? closeG : closeGraded(c.races);
  const g1 = firstG1(c.races);
  const final = finalRace(c.races);
  const closing = closingOf(c.races);
  const told = new Set([...g1, ...final].map((x) => x.n));
  if (firstWin !== -1) told.add(firstWin + 1);
  const shown = shines(c.races.map((r, i) => (told.has(i + 1) ? plain(r) : r)))
    .filter((x) => x.key !== near[0]?.key && !(x.key === 'streak' && closing === 'perfect'))
    .slice(0, SHINE_MAX - Math.max(near.length, g1.length));
  // いちばんの勝ちが、見せ場の行にまだなければ、見せ場を1つゆずる（覚醒したレースは残す）
  const top = bestWin(c.races, firstWin).filter((x) => !shown.some((y) => y.n === x.n && strong(y)));
  const kept = [...shown.filter((x) => strong(x)), ...shown.filter((x) => !strong(x))];
  out.push(...kept.slice(0, Math.max(1, SHINE_MAX - near.length - g1.length - top.length)), ...top, ...near, ...g1, ...final);
  const [debut, ...lines] = [...out, ...triedG1(c.races, closeG)];
  const rest = [...lines, ...lastRace(c.races, new Set(lines.filter((x) => !FILLERS.has(x.key)).map((x) => x.n)))];
  return [
    debut!,
    ...trim(rest)
      .toSorted((x, y) => (x.n ?? 0) - (y.n ?? 0))
      .map((memory) => linked(c, memory)),
    ...(beforePeak(c) ? [{ key: 'notYet' } as const] : []),
    {
      key: 'races',
      n: c.races.length,
      wins: c.races.filter((r) => r.place === 1).length,
      ...(closing ? { closing } : {}),
      ...(closing === undefined || closing === 'graded' ? proudRace(c.races) : {}),
      ...(closing === 'often2nd' ? { seconds: secondsOf(c.races) } : {}),
    },
  ];
}

/** お別れで、いちばん光らせる行（勝ちを言う行のうち、いちばん大きな勝ち。最後の大舞台がいちばん上。同じ大きさなら、あとのもの）。勝てなかったカモは、なし（D459。「一生に一度の勝ちが、事務連絡の5行目だ」）。 */
export function brightest(c: Career): Memory | undefined {
  const won = careerMemories(c)
    .map((m) => (m.key === 'debutWin' ? { ...m, n: 1 } : m))
    .filter((m) => WON_KEYS.has(m.key) || ((m.key === 'awake' || m.key === 'final') && m.place === 1));
  const size = (m: Memory): number => winLevel(c.races[m.n! - 1]!.stage) + (m.cup === undefined ? 0 : 1);
  return won.toReversed().toSorted((a, b) => size(b) - size(a))[0];
}

/**
 * 引退カードの成績の札に出す見出し（D459）。careerHead のとおり。ただし G1 を勝ったカモは、最後の大舞台で負けても「G1 優勝」。
 * お別れの絵の見出し（farewellHead）も、ここから作る（「G2 勝ち」と送られて、次のカードが「G1 2着」だった）。
 */
export function shownHead(c: Career): string {
  return crownHead(careerHead(c), c.races);
}

/** 誇れる成績でない見出し（「L まで」「G1 出走」）。 */
const PLAIN_HEAD = /(?:まで| 出走)$/;
/** お別れの絵に出す成績（「KAMO DERBY 優勝」「G1 優勝」「G1 2着」「G2 勝ち」）。重賞の勝ちも、G1 の3着以内もなければ null（D459）。 */
export function farewellHead(c: Career): string | null {
  const head = shownHead(c);
  return head === MAIDEN_HEAD || PLAIN_HEAD.test(head) ? null : head;
}
