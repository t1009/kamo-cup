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
    // index.html（まさか中継）と duck.html（カモ杯の試作）
    rollupOptions: { input: { main: resolve(root, 'index.html'), duck: resolve(root, 'duck.html') } },
  },
  server: { proxy: { '/api': 'http://localhost:8787', '/og': 'http://localhost:8787', '/s': 'http://localhost:8787' } },
});
