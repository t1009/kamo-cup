/**
 * すべてのひな形 × すべての結果の場面を1枚の PNG に並べる（見た目の点検用）。
 * 使い方: tsx scripts/preview-scenes.ts <出力.png> [before]
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { drawText } from '../src/pixel/text.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import village from '../content/village.json';

const out = process.argv[2] ?? 'scenes.png';
// before を付けると、比較用に置いた src/pixel/scenes-before.ts（git show で取り出した前の版）を使う
const modPath = process.argv[3] === 'before' ? '../src/pixel/scenes-before.ts' : '../src/pixel/scenes.ts';
const mod = (await import(modPath)) as typeof import('../src/pixel/scenes.ts');
const S = 4;
const W = 48 * S + 16;
const H = 32 * S + 40;
const ts = (village as { templates: Array<{ id: string; resident: string; scene: string; options: Array<{ label: string; icon: string; burnt?: boolean; fx?: string | null }> }> }).templates;
const r = new Raster(W * 3 + 8, H * ts.length + 8, 'ink');
ts.forEach((t, row) => {
  t.options.forEach((o, col) => {
    const x = 8 + col * W;
    const y = 8 + row * H;
    const sc = mod.buildScene({ scene: t.scene, resident: t.resident, icon: o.icon, burnt: o.burnt, fx: o.fx }, SPRITES);
    r.scene(sc.layers, x, y, S);
    drawText(r, process.argv.includes('--ids') ? `${t.id} / ${o.label}` : o.label, x, y + 32 * S + 6, 'cream', 1);
  });
});
writeFileSync(out, await encodePng(r, PALETTES.yoru!.colors, async (raw) => new Uint8Array(deflateSync(raw))));
process.stdout.write(`書き出し: ${out}\n`);
