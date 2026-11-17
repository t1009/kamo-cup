/**
 * コース図を描く（D155）。assets/courses/ のドット絵を canvas に描き、レース中はカモの位置に点を置く。
 * 1マスを何ドットにするかは、決めた大きさに収まるよう整数で選ぶ（拡大はしない。image-rendering: pixelated）。
 * 自分のカモは赤の大きな点、ほかのカモは黒の点。
 */
import { COURSE_MAPS } from '../../generated/art.ts';
import { mapPoint } from '../../core/coursemap.ts';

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
 * コース図を canvas に描く。返り値で、カモの位置（m。出走表の順）を渡すと点を描き直す。
 * @param me 自分のカモの番号（出走表の順。いなければ -1）
 * @param mini レースを選ぶ札の小さいコース図
 */
export function drawCourseMap(canvas: HTMLCanvasElement, courseId: string, colors: Record<string, string>, me = -1, mini = false): (ps: readonly number[]) => void {
  const m = COURSE_MAPS[courseId];
  const ctx = canvas.getContext('2d');
  if (!m || !ctx) return () => undefined;
  const cell = cellFor(courseId, mini ? MINI_MAX : HUD_MAX);
  canvas.width = (m.rows[0]?.length ?? 0) * cell;
  canvas.height = m.rows.length * cell;
  ctx.imageSmoothingEnabled = false;
  const base = () => {
    m.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const key = m.legend[ch];
      if (!key) return;
      ctx.fillStyle = colors[key] ?? '#000';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }));
  };
  const dot = (p: number, size: number, color: string) => {
    const q = mapPoint(m.path, p);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(q.x * cell - size / 2), Math.round(q.y * cell - size / 2), size, size);
  };
  base();
  return (ps) => {
    base();
    ps.forEach((p, i) => {
      if (i !== me) dot(p, 2, colors.ink ?? '#000');
    });
    if (me >= 0 && ps[me] !== undefined) {
      dot(ps[me]!, 4, colors.ink ?? '#000');
      dot(ps[me]!, 2, colors.red ?? '#f00');
    }
  };
}

/** 画面の中の小さいコース図（canvas[data-cmini="コースの id"]）を描く（まだ描いていないものだけ）。 */
export function paintMiniMaps(root: ParentNode, colors: Record<string, string>): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-cmini]:not([data-painted])').forEach((c) => {
    drawCourseMap(c, c.dataset.cmini ?? '', colors, -1, true);
    c.dataset.painted = '1';
  });
}
