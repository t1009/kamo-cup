/**
 * コース図（D155）: コースを上から見た小さなドット絵。assets/courses/<コースの id>.json に、文字の格子で置く。
 * 走路は、S（スタート）から G（ゴール）まで、たて・よこにつながった1マス幅の道。区間の色は R（陸）・W（水）・F（空）。
 * ほかの文字は景色（池・木・家など）。走路の曲がり角は、コースのカーブ（Course.curves）の中だけに置く。
 * ビルドとテストで、走路の色の並びと曲がり角の場所を、レースの計算（COURSES）と照らし合わせる。
 */
import { RACE_LEN, kindAt, type Course, type Section } from './duckrace.ts';

/** コース図の元データ（assets/courses/*.json。ドット絵と同じ legend と rows）。 */
export interface CourseMapSource {
  name: string;
  note?: string;
  legend: Record<string, string | null>;
  rows: string[];
}

/** 走路の文字と区間（S と G は、それぞれ最初と最後の区間）。 */
export const TRACK_KIND: Record<string, Section | 'start' | 'goal'> = { R: 'run', W: 'swim', F: 'fly', S: 'start', G: 'goal' };

/** 走路のマス（S から G への順）。 */
export type MapPath = { x: number; y: number }[];

/**
 * 走路をたどる（S から、たて・よこの隣の走路をたどって G まで）。枝分かれや途切れがあればエラーの文を返す。
 */
export function tracePath(rows: readonly string[]): { path: MapPath; errors: string[] } {
  const errors: string[] = [];
  const at = (x: number, y: number): string => rows[y]?.[x] ?? '';
  const isTrack = (x: number, y: number) => at(x, y) in TRACK_KIND;
  const find = (ch: string) => {
    const out: { x: number; y: number }[] = [];
    rows.forEach((r, y) => Array.from(r).forEach((c, x) => c === ch && out.push({ x, y })));
    return out;
  };
  const starts = find('S');
  const goals = find('G');
  if (starts.length !== 1) errors.push(`S（スタート）が ${starts.length} 個あります（1個にする）`);
  if (goals.length !== 1) errors.push(`G（ゴール）が ${goals.length} 個あります（1個にする）`);
  if (errors.length) return { path: [], errors };
  const path: MapPath = [starts[0]!];
  const seen = new Set([`${starts[0]!.x},${starts[0]!.y}`]);
  for (;;) {
    const cur = path[path.length - 1]!;
    if (at(cur.x, cur.y) === 'G') break;
    const next = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([dx, dy]) => ({ x: cur.x + dx!, y: cur.y + dy! }))
      .filter((p) => isTrack(p.x, p.y) && !seen.has(`${p.x},${p.y}`));
    if (next.length !== 1) {
      errors.push(`走路が (${cur.x},${cur.y}) で${next.length ? '枝分かれ' : '途切れ'}しています`);
      return { path, errors };
    }
    path.push(next[0]!);
    seen.add(`${next[0]!.x},${next[0]!.y}`);
  }
  const all = rows.reduce((n, r) => n + Array.from(r).filter((c) => c in TRACK_KIND).length, 0);
  if (all !== path.length) errors.push(`S から G の道に入っていない走路のマスが ${all - path.length} 個あります`);
  return { path, errors };
}

/** 区間を調べるとき、ゴールちょうどを避けて手前に寄せる幅（m）。 */
const GOAL_MARGIN = 0.01;

/** マスの左上から真ん中までの幅（マス）。 */
const CELL_HALF = 0.5;

/** 走路の k 番目のマスが、何 m の地点か（S が 0 m、G が RACE_LEN）。 */
export const meterOf = (k: number, n: number): number => (n <= 1 ? 0 : (k / (n - 1)) * RACE_LEN);

/**
 * コース図が、レースの計算のコースと合っているか（区間の色の並びと、曲がり角の場所）。合っていなければエラーの文。
 * - 区間の色: 走路の各マスの色が、その地点の区間（となりのマスの地点までの幅は許す）
 * - 曲がり角: カーブの外に曲がり角がない（となりのマスの幅は許す）。どのカーブにも曲がり角がある
 */
export function checkCourseMap(course: Course, src: CourseMapSource): string[] {
  const { path, errors } = tracePath(src.rows);
  if (errors.length) return errors.map((e) => `${course.id}: ${e}`);
  const n = path.length;
  const step = RACE_LEN / (n - 1);
  const kinds = (m: number) => [m - step, m, m + step].map((x) => kindAt(course, Math.max(0, Math.min(RACE_LEN - GOAL_MARGIN, x))));
  path.forEach((p, k) => {
    const ch = src.rows[p.y]![p.x]!;
    const kind = TRACK_KIND[ch]!;
    if (kind === 'start' || kind === 'goal') return;
    if (!kinds(meterOf(k, n)).includes(kind))
      errors.push(
        `${course.id}: (${p.x},${p.y}) は ${Math.round(meterOf(k, n))}m の地点で、区間は ${kindAt(course, Math.min(RACE_LEN - GOAL_MARGIN, meterOf(k, n)))} です（${ch} になっています）`,
      );
  });
  // 曲がり角と、その向き（画面は下が +y なので、外積が負なら左に曲がった。D156）
  const turns: { m: number; cross: number }[] = [];
  for (let k = 1; k < n - 1; k++) {
    const a = path[k - 1]!;
    const b = path[k]!;
    const c = path[k + 1]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (b.x - a.x !== c.x - b.x || b.y - a.y !== c.y - b.y) turns.push({ m: meterOf(k, n), cross });
  }
  const inCurve = (m: number, cv: { from: number; to: number }) => m >= cv.from - step && m <= cv.to + step;
  for (const t of turns)
    if (!course.curves.some((cv) => inCurve(t.m, cv))) errors.push(`${course.id}: ${Math.round(t.m)}m の地点で曲がっていますが、カーブではありません`);
  for (const cv of course.curves) {
    const here = turns.filter((t) => inCurve(t.m, cv));
    if (!here.length) errors.push(`${course.id}: ${cv.from}〜${cv.to}m のカーブで曲がっていません`);
    const net = here.reduce((a, t) => a + t.cross, 0);
    if (here.length && (cv.dir === 'L' ? net >= 0 : net <= 0))
      errors.push(
        `${course.id}: ${cv.from}〜${cv.to}m のカーブは ${cv.dir === 'L' ? '左' : '右'}に曲がるはずですが、コース図では${net < 0 ? '左' : net > 0 ? '右' : 'まっすぐ'}です`,
      );
  }
  return errors;
}

/**
 * 何 m の地点が、コース図のどこか（マスの中心。マスのあいだは直線でつなぐ。スタートより後ろはスタートのマス）。
 * side を渡すと、進む向きの左（ラチの側）へ side マスずらす（フリーレーンの横の位置。D156）。
 */
export function mapPoint(path: MapPath, meter: number, side = 0): { x: number; y: number } {
  const p = mapCenter(path, meter);
  if (!side || path.length < 2) return p;
  const n = path.length;
  const k = Math.max(0, Math.min(n - 2, Math.floor((Math.max(0, Math.min(RACE_LEN, meter)) / RACE_LEN) * (n - 1))));
  const dx = path[k + 1]!.x - path[k]!.x;
  const dy = path[k + 1]!.y - path[k]!.y;
  // 画面は下が +y なので、進む向き (dx, dy) の左は (dy, -dx)
  return { x: p.x + dy * side, y: p.y - dx * side };
}

/** 走路の真ん中の場所。 */
function mapCenter(path: MapPath, meter: number): { x: number; y: number } {
  const n = path.length;
  if (!n) return { x: 0, y: 0 };
  const f = Math.max(0, Math.min(n - 1, (meter / RACE_LEN) * (n - 1)));
  const k = Math.min(n - 2, Math.floor(f));
  const a = path[Math.max(0, k)]!;
  const b = path[Math.min(n - 1, k + 1)]!;
  const t = f - k;
  return { x: a.x + CELL_HALF + (b.x - a.x) * t, y: a.y + CELL_HALF + (b.y - a.y) * t };
}
