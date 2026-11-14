import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, 'src/web');

export default defineConfig({
  root: 'src/web',
  publicDir: 'public',
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    // KAMO CUP の画面（duck.html）
    rollupOptions: { input: { duck: resolve(root, 'duck.html') } },
  },
  server: { proxy: { '/api': 'http://localhost:8787', '/og': 'http://localhost:8787', '/k': 'http://localhost:8787' } },
});
