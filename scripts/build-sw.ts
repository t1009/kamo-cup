/**
 * Service Worker（src/web/sw.ts）を dist/sw.js にする（npm run build の最後。vite build のあと）。
 * dist の中の画面の本体・アイコン・manifest をしまう一覧にし、その中身から版を決める（中身が変われば、新しい Service Worker になる）。
 * 音（dist/sound）は大きいので最初にはしまわず、鳴らしたときにしまう。プレスキット（dist/press）はしまわない。
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = 'dist';

/** dist の中のファイル（/ から始まる道）。 */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [`/${relative(DIST, p).replace(/\\/g, '/')}`];
  });
}

/** 「競走ガモに生まれたら」（D430）だけで使うファイルか。 */
const isLifePage = (p: string): boolean => p === '/life.html' || p.startsWith('/assets/life-');

// プレスキット（D181）は記事を書く人のためのもので大きいので、「競走ガモに生まれたら」（D430）はゲームとは別のページなので、遊ぶ人の端末にはしまわない
const files = walk(DIST)
  .filter((p) => p !== '/sw.js' && p !== '/_headers' && !p.startsWith('/sound/') && !p.startsWith('/press/') && !p.endsWith('.map') && !isLifePage(p))
  .sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(DIST, f)));
const version = hash.digest('hex').slice(0, 12);

await build({
  entryPoints: ['src/web/sw.ts'],
  outfile: join(DIST, 'sw.js'),
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2022',
  define: { __PRECACHE__: JSON.stringify(files), __VERSION__: JSON.stringify(version) },
  logLevel: 'warning',
});
process.stdout.write(`Service Worker: dist/sw.js（版 ${version}・しまうファイル ${files.length}）\n`);
