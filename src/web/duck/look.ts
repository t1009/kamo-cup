/**
 * カモの見た目を組み立てて、小さな canvas に描いておく（体の色・頭の模様・かぶりもの・枠の色 × 6コマ）。
 * 絵のデータは assets/kamo/（frames.json と parts.json）。拡大は表示側で整数倍にする。
 */
import framesJson from '../../../assets/kamo/frames.json';
import facesJson from '../../../assets/kamo/faces.json';
import partsJson from '../../../assets/kamo/parts.json';
import { lookParts, SEX_LABEL, sexOf } from '../../core/duckrace.ts';

export type Frame = 'run1' | 'run2' | 'swim1' | 'swim2' | 'fly1' | 'fly2' | 'joy' | 'sad' | 'smile' | 'droopy';
/** 表情のコマ（もとのコマに、頭の部品のあとで点を置く。D164）。 */
type FaceFrame = 'smile' | 'droopy';

interface Overlay {
  id: string;
  name: string;
  legend: Record<string, string>;
  rows: string[];
  /** くちばしの色（くちばしの色を変える、頭のもようだけ）。 */
  beak?: string;
}
interface Parts {
  bodies: { id: string; name: string; color: string }[];
  heads: Overlay[];
  hats: Overlay[];
  /** 羽のもよう（体の色のところだけに描く。D402）。 */
  patterns: Overlay[];
  /** 体の色に近くて見えないときに置きかえる色（もようの色 → 体の色 → かわりの色）。 */
  contrast: Record<string, Record<string, string>>;
}
const PARTS = partsJson as unknown as Parts;
const FRAMES = framesJson as unknown as {
  legend: Record<string, string | null>;
  frames: Record<Exclude<Frame, FaceFrame>, string[]>;
  drake: Record<string, [number, number][]>;
};
const FACES = facesJson as unknown as Record<FaceFrame, { base: Exclude<Frame, FaceFrame>; dots: [number, number, string][] }>;
/** 顔だけ変える絵（にっこり・しょんぼり）か。元の絵に目や口のドットを重ねて作る。 */
const isFace = (f: Frame): f is FaceFrame => f === 'smile' || f === 'droopy';

/** 枠の色（1〜6は競艇と同じ 1白・2黒・3赤・4青・5黄・6緑。毎晩21時の KAMO CUP の10羽のために 7橙・8桃・9水色・10灰。D125。12羽の KAMO CUP のために 11茶・12深緑。パレットの残りで、ほかの10色といちばん離れた2色。D442）。 */
export const LANE_COLOR = ['white', 'ink', 'red', 'sea', 'yellow', 'leaf', 'orange', 'rose', 'sky', 'stone', 'bark', 'moss'] as const;
/** 番号を白で書く、暗い枠の色。 */
const DARK_LANES: ReadonlySet<string> = new Set(['ink', 'red', 'sea', 'bark', 'moss']);
/** その枠の番号の色。 */
export const laneInk = (lane: number): 'white' | 'ink' => (DARK_LANES.has(LANE_COLOR[lane - 1] ?? '') ? 'white' : 'ink');

/** 見た目の名前（「クリーム・青首・水玉・王冠」）。 */
export function lookName(look: number): string {
  const p = lookParts(look);
  // 先頭はオス・メス（D127）
  const names = [
    SEX_LABEL[sexOf(look)],
    PARTS.bodies[p.body]!.name,
    PARTS.heads[p.head]!.name,
    PARTS.patterns[p.pattern]!.name,
    PARTS.hats[p.hat]!.name,
  ].filter((x) => x !== 'ふつう' && x !== 'なし');
  return names.join('・');
}

/** 版22で足した頭のもよう（D402）の、はじめの番号。 */
const LATE_HEADS = 10;
/** 頭の上（かぶりものがのるところ）の行の数。 */
const CROWN_ROWS = 5;
/** くちばしのある、いちばん下の行（それより下の 'o' は足）。 */
const BEAK_BOTTOM = 8;

/** 重ねる部品の、色のある点を1つずつ渡す。 */
function eachDot(o: Overlay, put: (x: number, y: number, color: string) => void): void {
  for (const [y, row] of o.rows.entries())
    for (let x = 0; x < row.length; x++) {
      const color = o.legend[row.charAt(x)];
      if (color) put(x, y, color);
    }
}

/** くちばし（足より上の 'o'）の色を変える。 */
function recolorBeak(grid: (string | null)[][], base: Exclude<Frame, FaceFrame>, color: string): void {
  for (const [y, row] of FRAMES.frames[base].slice(0, BEAK_BOTTOM + 1).entries())
    for (let x = 0; x < row.length; x++) if (row.charAt(x) === 'o') grid[y]![x] = color;
}

/**
 * 16×16 の格子（パレットのキー、null は透明）を組み立てる。
 * @param sex オスの巻き毛を描く（D127。ロゴの絵では描かない）
 */
export function duckGrid(look: number, lane: number, frame: Frame, sex = true): (string | null)[][] {
  const p = lookParts(look);
  const body = PARTS.bodies[p.body]!.color;
  const zekken = lane >= 1 ? LANE_COLOR[lane - 1]! : body;
  const base = isFace(frame) ? FACES[frame].base : frame;
  const grid = FRAMES.frames[base].map((row) =>
    Array.from(row).map((ch) => {
      if (ch === 'c') return body;
      if (ch === 'z') return zekken;
      return FRAMES.legend[ch] ?? null;
    }),
  );
  const [head, hat] = [PARTS.heads[p.head]!, PARTS.hats[p.hat]!];
  // 体の色に近くて見えない色は、見える色に置きかえる（版22で足したもようだけ。前の見た目は変えない。D402）
  const seen = (color: string): string => PARTS.contrast[color]?.[body] ?? color;
  // 羽のもようは、体の色のところだけ（ゼッケンと枠の線は残す）
  const plain = (x: number, y: number): boolean => ['c', lane >= 1 ? 'c' : 'z'].includes(FRAMES.frames[base][y]?.[x] ?? '');
  eachDot(PARTS.patterns[p.pattern]!, (x, y, color) => {
    if (plain(x, y)) grid[y]![x] = seen(color);
  });
  if (head.beak) recolorBeak(grid, base, head.beak);
  const late = p.head >= LATE_HEADS;
  const crowned = hat.rows.slice(0, CROWN_ROWS).some((row) => /[^.]/.test(row));
  eachDot(head, (x, y, color) => {
    // 足した頭のもようの、頭の上に出るところは、頭の上にのるかぶりものの下にかくれる
    if (!late || !crowned || y >= CROWN_ROWS) grid[y]![x] = late && y >= CROWN_ROWS ? seen(color) : color;
  });
  eachDot(hat, (x, y, color) => {
    grid[y]![x] = color;
  });
  // オスは、しっぽの上に巻き毛（本物のマガモのオスにある、くるんと上がった羽）
  if (sex && sexOf(look) === 'm') for (const [x, y] of FRAMES.drake[base] ?? FRAMES.drake.default ?? []) grid[y]![x] = 'ink';
  // 表情（D164）: 頭の部品の上から、目とほっぺを置く（_ は目の左どなりの色）
  if (isFace(frame)) {
    const around = grid[6]![10] ?? body;
    for (const [x, y, ch] of FACES[frame].dots) grid[y]![x] = ch === 'k' ? 'ink' : ch === 'r' ? 'rose' : around;
  }
  return grid;
}

/** カモの絵の1辺のドット数（16×16）。 */
const DUCK_PX = 16;

const cache = new Map<string, HTMLCanvasElement>();

/** 1倍の大きさのカモの絵（canvas）。左向きにするときは flip。 */
export function duckCanvas(look: number, lane: number, frame: Frame, colors: Record<string, string>): HTMLCanvasElement {
  const key = `${look}:${lane}:${frame}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = DUCK_PX;
  c.height = DUCK_PX;
  const ctx = c.getContext('2d')!;
  duckGrid(look, lane, frame).forEach((row, y) =>
    row.forEach((k, x) => {
      if (!k) return;
      ctx.fillStyle = colors[k]!;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  cache.set(key, c);
  return c;
}

/** 画面に置くカモの SVG（DOM 用。scale は整数）。 */
export function duckSvg(look: number, lane: number, frame: Frame, colors: Record<string, string>, scale: number): string {
  const rects: string[] = [];
  duckGrid(look, lane, frame).forEach((row, y) =>
    row.forEach((k, x) => {
      if (k) rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[k]}"/>`);
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DUCK_PX * scale}" height="${DUCK_PX * scale}" viewBox="0 0 ${DUCK_PX} ${DUCK_PX}" shape-rendering="crispEdges" style="image-rendering:pixelated">${rects.join('')}</svg>`;
}
