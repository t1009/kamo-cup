/**
 * 説明のショート S2 の台本（D346。video/s2.ts）の決まり: ドット絵を整数倍で出す・前の動画の字幕が焼きこまれた上のほうを切り出さない・
 * 切り出しが絵の場所に収まる（はみ出すと字幕の帯にかぶる）・止める場面は録画のコマを1枚だけ使う。
 */
import { describe, expect, it } from 'vitest';
import { BAKED_CAPTION_BOTTOM, END_SEC, FPS, OUT_PER_CSS, PICTURE_H, S2, S2_FRAMES, SIZE, VIEW, framesOf, sourceFrames } from '../video/s2.ts';

describe('説明のショート S2 の台本（D346）', () => {
  it('録画の1画素を、ショートの整数の画素で出す', () => {
    expect(Number.isInteger(OUT_PER_CSS)).toBe(true);
    for (const scene of S2) expect(Number.isInteger(scene.zoom) && scene.zoom >= 1, scene.id).toBe(true);
  });

  it('切り出しは、録画の中・焼きこまれた字幕より下で、絵の場所に収まる', () => {
    for (const scene of S2) {
      const { crop } = scene;
      expect(crop.y, scene.id).toBeGreaterThanOrEqual(BAKED_CAPTION_BOTTOM);
      expect(crop.x + crop.w, scene.id).toBeLessThanOrEqual(VIEW.width);
      expect(crop.y + crop.h, scene.id).toBeLessThanOrEqual(VIEW.height);
      expect(crop.w * OUT_PER_CSS * scene.zoom, scene.id).toBeLessThanOrEqual(SIZE.width);
      expect(crop.h * OUT_PER_CSS * scene.zoom, scene.id).toBeLessThanOrEqual(PICTURE_H);
    }
  });

  it('止める場面は録画のコマを1枚、ほかは出す長さの分。全体は場面と終わりの札の合計', () => {
    for (const scene of S2) expect(sourceFrames(scene), scene.id).toBe(scene.freeze ? 1 : framesOf(scene));
    expect(S2_FRAMES).toBe(S2.reduce((sum, scene) => sum + framesOf(scene), 0) + END_SEC * FPS);
  });
});
