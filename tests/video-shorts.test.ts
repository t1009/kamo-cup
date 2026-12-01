/**
 * 説明のショート（D346・D347。video/s1.ts・s2.ts・s3.ts）の台本の決まり: ドット絵を整数倍で出す・録画の焼きこまれた字幕（top より上）を切り出さない・
 * 切り出しが絵の場所に収まる（はみ出すと字幕の帯にかぶる）・止める場面は録画のコマを1枚だけ使う・効果音はゲームの素材にある・
 * 名前（材料のフォルダ・場面）が重ならない。
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FPS, OUT_PER_CSS, PICTURE_H, SIZE, VIEW, framesOf, sourceFrames, totalFrames } from '../video/kit.ts';
import { SHORTS } from '../video/shorts.ts';

describe('説明のショートの台本（D346・D347）', () => {
  it('S1〜S4 がそろい、名前が重ならない', () => {
    expect(SHORTS.map((s) => s.id)).toEqual(['s1', 's2', 's3', 's4']);
    for (const short of SHORTS) expect(new Set(short.scenes.map((s) => s.id)).size, short.id).toBe(short.scenes.length);
  });

  it('録画の1画素を、ショートの整数の画素で出す', () => {
    expect(Number.isInteger(OUT_PER_CSS)).toBe(true);
    for (const short of SHORTS) for (const scene of short.scenes) expect(Number.isInteger(scene.zoom) && scene.zoom >= 1, `${short.id}/${scene.id}`).toBe(true);
  });

  it('切り出しは、録画の中・焼きこまれた字幕より下で、絵の場所に収まる', () => {
    for (const short of SHORTS)
      for (const { id, crop, zoom } of short.scenes) {
        const name = `${short.id}/${id}`;
        expect(crop.y, name).toBeGreaterThanOrEqual(short.top);
        expect(crop.x + crop.w, name).toBeLessThanOrEqual(VIEW.width);
        expect(crop.y + crop.h, name).toBeLessThanOrEqual(VIEW.height);
        expect(crop.w * OUT_PER_CSS * zoom, name).toBeLessThanOrEqual(SIZE.width);
        expect(crop.h * OUT_PER_CSS * zoom, name).toBeLessThanOrEqual(PICTURE_H);
      }
  });

  it('止める場面は録画のコマを1枚、ほかは出す長さの分。長さは S1 25秒・S2 15.5秒・S3 17秒・S4 28.9秒（終わりの札をふくむ。D359）', () => {
    for (const short of SHORTS)
      for (const scene of short.scenes) expect(sourceFrames(scene), `${short.id}/${scene.id}`).toBe(scene.freeze ? 1 : framesOf(scene));
    expect(SHORTS.map((short) => totalFrames(short) / FPS)).toEqual([25, 15.5, 17, 28.9]);
  });

  it('効果音は、ゲームの素材にあって、場面の中で鳴る', () => {
    for (const short of SHORTS)
      for (const scene of short.scenes)
        for (const cue of scene.se ?? []) {
          expect(existsSync(`src/web/public/sound/se/${cue.file}.mp3`), cue.file).toBe(true);
          expect(cue.at, `${short.id}/${scene.id}`).toBeLessThan(scene.sec);
        }
  });
});
