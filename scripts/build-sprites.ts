/**
 * assets/ のドット絵とパレットを検証し、画面から使える形に書き出す。
 * - src/generated/art.ts … アプリ用（TypeScript から import）
 * コース図（assets/courses/。D155）は、走路の色の並びと曲がり角を、レースの計算のコース（COURSES）と照らし合わせる。
 *
 * 使い方: npm run sprites
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { validateSprite, type Sprite } from '../src/pixel/svg.ts';
import { COURSES } from '../src/core/duckrace.ts';
import { checkCourseMap, tracePath, type CourseMapSource, type MapPath } from '../src/core/coursemap.ts';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const palettes = JSON.parse(readFileSync(join(root, 'assets/palettes.json'), 'utf8')) as {
  keys: string[];
  themes: Record<string, { name: string; colors: Record<string, string> }>;
};

const errors: string[] = [];
for (const [id, t] of Object.entries(palettes.themes)) {
  const ks = Object.keys(t.colors);
  if (ks.length !== 16) errors.push(`パレット ${id} の色数が ${ks.length}（16にする）`);
  for (const k of palettes.keys) if (!t.colors[k]) errors.push(`パレット ${id} に ${k} がありません`);
}

const sprites: Record<string, Sprite> = {};
const dir = join(root, 'assets/sprites');
for (const f of readdirSync(dir)
  .filter((x) => x.endsWith('.json'))
  .sort()) {
  const id = basename(f, '.json');
  const s = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Sprite;
  errors.push(...validateSprite(id, s, palettes.keys));
  sprites[id] = s;
}

// コース図（D155）: どのコースにも1枚。走路をたどって、レースの計算のコースと合っているかを見る
const maps: Record<string, { legend: Record<string, string | null>; rows: string[]; path: MapPath }> = {};
for (const course of COURSES) {
  let src: CourseMapSource;
  try {
    src = JSON.parse(readFileSync(join(root, 'assets/courses', `${course.id}.json`), 'utf8')) as CourseMapSource;
  } catch {
    errors.push(`コース図 ${course.id}: assets/courses/${course.id}.json が読めません`);
    continue;
  }
  errors.push(...validateSprite(`コース図 ${course.id}`, { name: src.name, legend: src.legend, rows: src.rows }, palettes.keys));
  errors.push(...checkCourseMap(course, src));
  maps[course.id] = { legend: src.legend, rows: src.rows, path: tracePath(src.rows).path };
}

if (errors.length) {
  process.stderr.write(errors.join('\n') + '\n');
  process.exit(1);
}

mkdirSync(join(root, 'src/generated'), { recursive: true });
writeFileSync(
  join(root, 'src/generated/art.ts'),
  `// 自動生成（npm run sprites）。直接編集せず assets/ を直すこと。\n` +
    `import type { Sprite } from '../pixel/svg.ts';\n` +
    `export const PALETTES: Record<string, { name: string; colors: Record<string, string> }> = ${JSON.stringify(palettes.themes)};\n` +
    `export const SPRITES: Record<string, Sprite> = ${JSON.stringify(sprites)};\n` +
    `/** コース図（assets/courses/。D155）。path は走路のマスの、S から G への順。 */\n` +
    `export const COURSE_MAPS: Record<string, { legend: Record<string, string | null>; rows: string[]; path: Array<{ x: number; y: number }> }> = ${JSON.stringify(maps)};\n`,
);

process.stdout.write(
  `ドット絵 ${Object.keys(sprites).length} 枚、コース図 ${Object.keys(maps).length} 枚、パレット ${Object.keys(palettes.themes).length} 種を書き出しました\n`,
);
