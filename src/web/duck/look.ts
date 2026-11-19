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
}
interface Parts {
  bodies: { id: string; name: string; color: string }[];
  heads: Overlay[];
  hats: Overlay[];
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

/** 枠の色（1〜6は競艇と同じ 1白・2黒・3赤・4青・5黄・6緑。毎晩21時の KAMO CUP の10羽のために 7橙・8桃・9水色・10灰。D125）。 */
export const LANE_COLOR = ['white', 'ink', 'red', 'sea', 'yellow', 'leaf', 'orange', 'rose', 'sky', 'stone'] as const;

/** 見た目の名前（「クリーム・青首・王冠」）。 */
export function lookName(look: number): string {
  const p = lookParts(look);
  // 先頭はオス・メス（D127）
  const names = [SEX_LABEL[sexOf(look)], PARTS.bodies[p.body]!.name, PARTS.heads[p.head]!.name, PARTS.hats[p.hat]!.name].filter(
    (x) => x !== 'ふつう' && x !== 'なし',
  );
  return names.join('・');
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
  for (const o of [PARTS.heads[p.head]!, PARTS.hats[p.hat]!]) {
    o.rows.forEach((row, y) =>
      Array.from(row).forEach((ch, x) => {
        if (ch !== '.' && o.legend[ch]) grid[y]![x] = o.legend[ch]!;
      }),
    );
  }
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
