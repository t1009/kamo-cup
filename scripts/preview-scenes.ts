/**
 * すべての場面（伏せ札・開いた札）を1枚の PNG に並べる（見た目の点検用）。
 * 使い方: tsx scripts/preview-scenes.ts <出力.png>
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Raster, encodePng } from '../src/pixel/raster.ts';
import { drawText } from '../src/pixel/text.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { buildScene, SCENE_KINDS, SCENE_H, SCENE_W } from '../src/pixel/scenes.ts';

const out = process.argv[2] ?? 'scenes.png';
const S = 4;
const W = SCENE_W * S + 16;
const H = SCENE_H * S + 32;
const r = new Raster(W * 2 + 8, H * SCENE_KINDS.length + 8, 'ink');
SCENE_KINDS.forEach((kind, row) => {
  [true, false].forEach((fuse, col) => {
    const x = 8 + col * W;
    const y = 8 + row * H;
    const sc = buildScene({ kind, fuse }, SPRITES);
    r.scene(sc.layers, x, y, S);
    drawText(r, `${kind}${fuse ? '（伏せ）' : ''}`, x, y + SCENE_H * S + 6, 'cream', 1);
  });
});
writeFileSync(out, await encodePng(r, PALETTES.jikkyo!.colors, async (raw) => new Uint8Array(deflateSync(raw))));
process.stdout.write(`書き出し: ${out}\n`);
