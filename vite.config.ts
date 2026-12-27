import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fillBootHtml } from './scripts/boot-html.ts';

const root = resolve(import.meta.dirname, 'src/web');

export default defineConfig({
  root: 'src/web',
  publicDir: 'public',
  // 読み込み中の画面に、ゲームの色とドット絵の卵を入れる（D386）
  plugins: [{ name: 'boot-html', transformIndexHtml: fillBootHtml }],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    // KAMO CUP の画面（duck.html）と、「競走ガモに生まれたら」（life.html。D430）
    rollupOptions: { input: { duck: resolve(root, 'duck.html'), life: resolve(root, 'life.html') } },
  },
  server: { proxy: { '/api': 'http://localhost:8787', '/og': 'http://localhost:8787', '/k': 'http://localhost:8787', '/umaretara': 'http://localhost:8787' } },
});
