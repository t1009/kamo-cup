/**
 * コース図を描く（D155）。assets/courses/ のドット絵を canvas に描き、レース中はカモの位置に点を置く。
 * 1マスを何ドットにするかは、決めた大きさに収まるよう整数で選ぶ（拡大はしない。image-rendering: pixelated）。
 * 自分のカモは赤の大きな点、ほかのカモは黒の点。点は横の位置（フリーレーン）の分だけ、走路の左右へずらす（ラチは進む向きの左。D156）。
 */
import { COURSE_MAPS } from '../../generated/art.ts';
import { mapPoint } from '../../core/coursemap.ts';
import type { Going } from '../../core/duckrace.ts';

/** レースの上の欄のコース図の大きさの上限（ドット）と、1マスのドット数の上限。 */
const HUD_MAX = { w: 100, h: 72, cell: 4 };
/** レースを選ぶ札の小さいコース図。 */
const MINI_MAX = { w: 64, h: 44, cell: 2 };

/** 決めた大きさに収まる、1マスのドット数（2以上。コース図がなければ 0）。 */
function cellFor(courseId: string, max: { w: number; h: number; cell: number }): number {
  const m = COURSE_MAPS[courseId];
  if (!m) return 0;
  const w = m.rows[0]?.length ?? 1;
  return Math.max(2, Math.min(max.cell, Math.floor(max.w / w), Math.floor(max.h / m.rows.length)));
}

/** コース図があるか。 */
export const hasCourseMap = (courseId: string): boolean => !!COURSE_MAPS[courseId];

/**
 * コース図を canvas に描く。返り値で、カモの位置（m）と横の位置（0 ラチ沿い〜1 いちばん外。出走表の順）を渡すと点を描き直す。
 * @param me 自分のカモの番号（出走表の順。いなければ -1）
 * @param mini レースを選ぶ札の小さいコース図
 */
export function drawCourseMap(
  canvas: HTMLCanvasElement,
  courseId: string,
  colors: Record<string, string>,
  me = -1,
  mini = false,
  going: Going = 'ryo',
): (ps: readonly number[], lats?: readonly number[]) => void {
  const m = COURSE_MAPS[courseId];
  const ctx = canvas.getContext('2d');
  if (!m || !ctx) return () => undefined;
  const cell = cellFor(courseId, mini ? MINI_MAX : HUD_MAX);
  canvas.width = (m.rows[0]?.length ?? 0) * cell;
  canvas.height = m.rows.length * cell;
  ctx.imageSmoothingEnabled = false;
  const base = () => {
    m.rows.forEach((row, y) =>
      Array.from(row).forEach((ch, x) => {
        const key = m.legend[ch];
        if (!key) return;
        ctx.fillStyle = colors[key] ?? '#000';
        ctx.fillRect(x * cell, y * cell, cell, cell);
        // コースの状態（D161）: やや重・重なら、陸の走路に水たまりの点
        if (ch === 'R' && going !== 'ryo' && (x * 7 + y * 3) % (going === 'omo' ? 2 : 3) === 0) {
          ctx.fillStyle = colors.sea ?? '#00f';
          ctx.fillRect(x * cell + Math.floor(cell / 2), y * cell + Math.floor(cell / 2), 1, 1);
        }
      }),
    );
  };
  const dot = (p: number, lat: number, size: number, color: string) => {
    // ラチ沿い（0）は左へ 0.45 マス、いちばん外（1）は右へ 0.45 マス
    const q = mapPoint(m.path, p, (0.5 - lat) * 0.9);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(q.x * cell - size / 2), Math.round(q.y * cell - size / 2), size, size);
  };
  base();
  return (ps, lats = []) => {
    base();
    ps.forEach((p, i) => {
      if (i !== me) dot(p, lats[i] ?? 0.5, 2, colors.ink ?? '#000');
    });
    if (me >= 0 && ps[me] !== undefined) {
      dot(ps[me], lats[me] ?? 0.5, 4, colors.ink ?? '#000');
      dot(ps[me], lats[me] ?? 0.5, 2, colors.red ?? '#f00');
    }
  };
}

/** 画面の中の小さいコース図（canvas[data-cmini="コースの id"]）を描く（まだ描いていないものだけ）。 */
export function paintMiniMaps(root: ParentNode, colors: Record<string, string>): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-cmini]:not([data-painted])').forEach((c) => {
    drawCourseMap(c, c.dataset.cmini ?? '', colors, -1, true, (c.dataset.going as Going | undefined) ?? 'ryo');
    c.dataset.painted = '1';
  });
}
