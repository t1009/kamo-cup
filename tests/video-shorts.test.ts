/**
 * 説明のショート（D346・D347。video/s1.ts・s2.ts・s3.ts）の台本の決まり: ドット絵を整数倍で出す・録画の焼きこまれた字幕（top より上）を切り出さない・
 * 切り出しが絵の場所に収まる（はみ出すと字幕の帯にかぶる）・止める場面は録画のコマを1枚だけ使う・効果音はゲームの素材にある・
 * 名前（材料のフォルダ・場面）が重ならない。
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FPS, OUT_PER_CSS, PICTURE_H, SIZE, VIEW, framesOf, sourceFrames, totalFrames } from '../video/kit.ts';
import { SHORTS } from '../video/shorts.ts';

/** 止める場面の長さの上限（秒。D365）。 */
const FREEZE_MAX_SEC = 1.5;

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

  it('止める場面は録画のコマを1枚、ほかは出す長さの分。長さは S1 25秒・S2 15.5秒・S3 17秒・S4 28.5秒（終わりの札をふくむ。D365）', () => {
    for (const short of SHORTS)
      for (const scene of short.scenes) expect(sourceFrames(scene), `${short.id}/${scene.id}`).toBe(scene.freeze ? 1 : framesOf(scene));
    expect(SHORTS.map((short) => totalFrames(short) / FPS)).toEqual([25, 15.5, 17, 28.5]);
  });

  it('S4 は「読む → 選ぶ → 勝つ」を順に見せ、止める場面は短く（D365。4回目のレビューの「手がかりが映らず答えが後出し」「止めの場面が長い」）', () => {
    const s4 = SHORTS.find((s) => s.id === 's4')!;
    const marks = s4.scenes.map((s) => s.mark);
    const order = ['debut', 'clue', 'bond', 'memo3', 'fit3', 'win3', 'card'].map((m) => marks.indexOf(m));
    expect(order.every((k) => k >= 0)).toBe(true);
    expect(order.toSorted((a, b) => a - b)).toEqual(order);
    for (const scene of s4.scenes.filter((s) => s.freeze)) expect(scene.sec, scene.id).toBeLessThanOrEqual(FREEZE_MAX_SEC);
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
