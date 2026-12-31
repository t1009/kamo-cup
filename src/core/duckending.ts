/**
 * 引退のエンディング（D212）の中身。持ち主の「エンディングがあっさりすぎる。もうちょっと演出を」。
 * 読み当ての問題ごとの〇×と、一生の思い出の行（デビュー・初勝利・昇級・見せ場・G1・走った数。D286）。画面の演出は src/web/duck/main.ts。
 */
import { PHOTO_FINISH_TICKS, TICKS_PER_SEC } from './duckclock.ts';
import { advance, CLASS_LABEL, CLASS_ORDER, SECTIONS, classIndex, type Career, type Kuse, type RaceRecord, type Stage, type Waza } from './duckrace.ts';
import type { QuizAnswer } from './duckturn.ts';

/** 読み当ての問題ごとの当たり外れ（quizHits と同じ決まり。いちばん得意な区間が同点なら、どれでも当たり）。 */
export function quizMarks(c: Career, q: QuizAnswer): { section: boolean; weather: boolean; trait: boolean } {
  const a = c.ability;
  const top = Math.max(...SECTIONS.map((x) => a[x]));
  return { section: a[q.section] === top, weather: q.weather === a.weather, trait: q.trait === a.quirk || q.trait === a.quirk2 };
}

/** 見せ場の種類（D286）。 */
export type ShineKey = 'awake' | 'comeback' | 'bigWin' | 'photoWin' | 'streak' | 'photoLoss' | 'waza' | 'cured';

/** 思い出の1行（key で文を決める。n は何戦目・何着・何戦、label はクラスの名前。見せ場は、そのレースの格・名前の番号・着差など）。 */
export interface Memory {
  key: 'debut' | 'debutWin' | 'firstWin' | 'reach' | 'climb' | 'g1close' | 'g1win' | 'races' | ShineKey;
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
  /** 勝てなかった G1 の、結果の画面で見せた1着との差（レースの時計の秒）。 */
  gap?: number;
  /** 着順（勝てなかった G1・覚醒したレース）。 */
  place?: number;
  /** 連勝の数。 */
  wins?: number;
  waza?: Waza;
  kuse?: Kuse;
}

/** 大差の勝ちとする着差（計算の秒）。 */
const BIG_WIN_SEC = 0.5;
/** クチバシ差とする着差（計算の秒。写真判定の札と同じ境目）。 */
const PHOTO_SEC = PHOTO_FINISH_TICKS / TICKS_PER_SEC;
/** 出だしでおくれたとする、最初の区間の速さの順位（これより下）。 */
const COMEBACK_FIRST_RANK = 4;
/** 連勝として出す数（これ以上）。 */
const STREAK_MIN = 2;
/** 見せ場を選ぶとき、上のクラスのレースを先にするための重み（着差や区間の順位より大きい数）。 */
const CLASS_WEIGHT = 10;
/** 見せ場の行の数の上限。 */
const SHINE_MAX = 2;
/** 見せ場を選ぶ順（前ほど先に選ぶ）。 */
const SHINE_ORDER: readonly ShineKey[] = ['awake', 'comeback', 'bigWin', 'photoWin', 'streak', 'photoLoss', 'waza', 'cured'];

/** レースの見せ場の行（そのレースの格・名前の番号つき）。 */
function shineOf(key: ShineKey, i: number, r: RaceRecord, more: Partial<Memory> = {}): Memory & { key: ShineKey } {
  return { n: i + 1, stage: r.stage, ...(r.title !== undefined ? { title: r.title } : {}), ...more, key };
}

/** そのレースの、勝ち方か負け方の見せ場と、選ぶ重み。覚醒したレースは、そのことだけを言う（D457）。 */
function raceShines(r: RaceRecord, i: number): [Memory & { key: ShineKey }, number][] {
  const level = classIndex(r.stage);
  if (r.awake) return [[shineOf('awake', i, r, { place: r.place }), level]];
  const { margin = 0, firstRank = 0 } = r;
  const photo = r.margin !== undefined && margin < PHOTO_SEC;
  if (r.place === 2 && photo) return [[shineOf('photoLoss', i, r, { margin }), level]];
  const found: [Memory & { key: ShineKey }, number][] = [];
  if (r.place !== 1) return found;
  if (firstRank >= COMEBACK_FIRST_RANK) found.push([shineOf('comeback', i, r, { margin }), level * CLASS_WEIGHT + firstRank]);
  if (margin >= BIG_WIN_SEC) found.push([shineOf('bigWin', i, r, { margin }), level * CLASS_WEIGHT + margin]);
  if (photo) found.push([shineOf('photoWin', i, r, { margin }), level]);
  return found;
}

/** 勝ち方の見せ場。 */
const WIN_SHINES: ReadonlySet<Memory['key']> = new Set(['comeback', 'bigWin', 'photoWin']);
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

/** 惜しかった G1 とする、1着との差の上限（計算の秒。画面の時計で、およそ2秒）。 */
const G1_NEAR_SEC = 0.35;
/** 勝てなかったカモの、いちばん惜しかった G1（着差のいちばん小さいもの。勝ったか、出ていないか、大きく離されていればなし。D454）。 */
function closeG1(races: readonly RaceRecord[]): Memory[] {
  if (races.some((r) => r.stage === 'kessho' && r.place === 1)) return [];
  const runs = races.flatMap((r, i) => (r.stage === 'kessho' && r.margin !== undefined ? [{ r, i, margin: r.margin }] : []));
  const best = runs.toSorted((a, b) => a.margin - b.margin)[0];
  if (!best || best.margin > G1_NEAR_SEC) return [];
  const { r, i, margin } = best;
  const { title, gap } = r;
  // クチバシ差の2着は、見せ場と同じ言い方にする（くやしい2着を、2行で言わない）
  if (r.place === 2 && margin < PHOTO_SEC) return [shineOf('photoLoss', i, r, { margin })];
  return [
    { key: 'g1close', n: i + 1, stage: r.stage, place: r.place, margin, ...(gap === undefined ? {} : { gap }), ...(title === undefined ? {} : { title }) },
  ];
}

/** 上がったクラスと、そのクラスになった戦目（下から順）。格上に挑んだだけのクラスは入れない（D456。L のまま引退したのに「重賞までかけ上がった」と出ていた）。 */
function climbs(c: Career): { n: number; label: string }[] {
  const out: { n: number; label: string }[] = [];
  let now: Career = { ...c, stage: 'maiden', races: [], earn: 0, outRun: 0, peak: 0, endReason: null };
  for (const race of c.races) {
    now = advance(now, race, false);
    // 上がったクラスで走るのは、次のレースから
    const n = Math.min(now.races.length + 1, c.races.length);
    for (let level = out.length + 1; level <= (now.peak ?? 0); level++) out.push({ n, label: CLASS_LABEL[CLASS_ORDER[level]!] });
  }
  return out;
}

/**
 * 一生の思い出の行（上から順に、ふりかえる順）。D286: デビュー → 初勝利（連敗のあとなら、その数）→ 昇級（2つ以上はまとめて1行）→
 * 見せ場（覚醒・差し切り・大差・クチバシ差・連勝・わざ・くせが直った から2つまで）→ 勝てなかった G1 のうち、いちばん惜しかったもの（あれば、見せ場を1つ減らして、いつもここ。D454）→ G1 の勝ち → 走った数と勝った数。
 */
export function careerMemories(c: Career): Memory[] {
  const out: Memory[] = [];
  const first = c.races[0];
  if (!first) return out;
  out.push(first.place === 1 ? { key: 'debutWin' } : { key: 'debut', n: first.place });
  const firstWin = c.races.findIndex((r) => r.place === 1);
  if (firstWin > 0) out.push({ key: 'firstWin', n: firstWin + 1, losses: firstWin });
  // 上がったクラス（L・重賞・G1）。2つ以上なら、まとめて1行
  const reach = climbs(c);
  if (reach.length === 1) out.push({ key: 'reach', n: reach[0]!.n, label: reach[0]!.label });
  if (reach.length > 1) out.push({ key: 'climb', n: reach.at(-1)!.n, labels: reach.map((x) => x.label) });
  // 惜しかった G1 を言うカモは、見せ場を1つ減らして、行の数をそろえる（D454。レビューの「お別れが前半の話で終わる」）
  const near = closeG1(c.races);
  out.push(
    ...shines(c.races)
      .filter((x) => x.key !== near[0]?.key)
      .slice(0, SHINE_MAX - near.length)
      .sort((x, y) => (x.n ?? 0) - (y.n ?? 0)),
    ...near,
  );
  if (c.races.some((r) => r.stage === 'kessho' && r.place === 1)) out.push({ key: 'g1win' });
  out.push({ key: 'races', n: c.races.length, wins: c.races.filter((r) => r.place === 1).length });
  return out;
}
