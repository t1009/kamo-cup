/**
 * assets/ のドット絵とパレットを検証し、画面から使える形に書き出す。
 * - src/generated/art.ts … アプリ用（TypeScript から import）
 * - design/shared/art.js  … 静的なデザイン案用（file:// で開ける classic script）
 *
 * 使い方: npm run sprites
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { build } from 'esbuild';
import { spriteToSvg, validateSprite, type Sprite } from '../src/pixel/svg.ts';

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
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const id = basename(f, '.json');
  const s = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Sprite;
  errors.push(...validateSprite(id, s, palettes.keys));
  sprites[id] = s;
}

if (errors.length) {
  process.stderr.write(errors.join('\n') + '\n');
  process.exit(1);
}

const data = { palettes: palettes.themes, sprites };
mkdirSync(join(root, 'src/generated'), { recursive: true });
writeFileSync(
  join(root, 'src/generated/art.ts'),
  `// 自動生成（npm run sprites）。直接編集せず assets/ を直すこと。\n` +
    `import type { Sprite } from '../pixel/svg.ts';\n` +
    `export const PALETTES: Record<string, { name: string; colors: Record<string, string> }> = ${JSON.stringify(palettes.themes)};\n` +
    `export const SPRITES: Record<string, Sprite> = ${JSON.stringify(sprites)};\n`,
);

// デザイン案用: 描画関数とデータを1つの classic script にまとめる
const entry = join(root, 'src/generated/_design-entry.ts');
writeFileSync(
  entry,
  `import { spriteToSvg, spriteRects, spriteSize, sceneToSvg, silhouette } from '../pixel/svg.ts';
import { buildScene } from '../pixel/scenes.ts';\n` +
    `import { PALETTES, SPRITES } from './art.ts';\n` +
    `(globalThis as any).ART = { PALETTES, SPRITES, spriteToSvg, spriteRects, spriteSize, sceneToSvg, silhouette, buildScene };\n`,
);
await build({ entryPoints: [entry], bundle: true, format: 'iife', outfile: join(root, 'design/shared/art.js'), logLevel: 'error' });
// ファビコンはマサカエルのドット絵から作る
writeFileSync(join(root, 'src/web/public/favicon.svg'), spriteToSvg(sprites.masakaeru!, palettes.themes.yoru!.colors, 1, { title: 'まさか村' }));
process.stdout.write(`ドット絵 ${Object.keys(sprites).length} 枚、パレット ${Object.keys(palettes.themes).length} 種を書き出しました\n`);
