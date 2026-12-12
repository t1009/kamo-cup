/**
 * 説明のショート（D346・D347。video/s1.ts・s2.ts・s3.ts）の台本の決まり: ドット絵を整数倍で出す・録画の焼きこまれた字幕（top より上）を切り出さない・
 * 切り出しが絵の場所に収まる（はみ出すと字幕の帯にかぶる）・止める場面は録画のコマを1枚だけ使う・効果音はゲームの素材にある・
 * 名前（材料のフォルダ・場面）が重ならない。
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FPS, OUT_PER_CSS, PICTURE_H, SIZE, VIEW, endSecOf, framesOf, sourceFps, sourceFrames, totalFrames } from '../video/kit.ts';
import { SHORTS } from '../video/shorts.ts';
import { ranksText } from '../src/core/duckmemo.ts';
import { SECTION_LABEL, WEATHER_LABEL } from '../src/core/duckrace.ts';
import { S4, S4_STORY } from '../video/s4.ts';
import { SFX } from '../src/web/duck/sound-data.ts';

/** 止める場面の長さの上限（秒。D365）。 */
const FREEZE_MAX_SEC = 1.5;
/** S4 の終わりの札の長さの上限（秒。D366。5回目のレビューの「終わりの札 3.5秒が長い」）。 */
const S4_END_MAX_SEC = 1.5;
/** 使わない競馬の言葉（カモは「くちばし差」。D366）。 */
const HANA = 'ハナ差';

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

  it('止める場面は録画のコマを1枚、ほかは出す長さの分。長さは S1 25秒・S2 15.5秒・S3 17秒・S4 26.2秒（終わりの札をふくむ。D371）', () => {
    for (const short of SHORTS)
      for (const scene of short.scenes) expect(sourceFrames(scene), `${short.id}/${scene.id}`).toBe(scene.freeze ? 1 : framesOf(scene));
    expect(SHORTS.map((short) => totalFrames(short) / FPS)).toEqual([25, 15.5, 17, 26.2]);
  });

  it('S4 は「読む → 選ぶ → 勝つ」を順に見せ、止める場面は短く（D365・D366・D368・D371。デビュー戦の走り → 結果で問う → ふれあうのアニメ → レースの札を選ぶ → 1着のゴール）', () => {
    const s4 = SHORTS.find((s) => s.id === 's4')!;
    const marks = s4.scenes.map((s) => s.mark);
    const order = ['race1', 'clue', 'fureai2', 'pick3', 'race3', 'goal3', 'g1Goal', 'cupGoal', 'card'].map((m) => marks.lastIndexOf(m));
    expect(order.every((k) => k >= 0)).toBe(true);
    expect(order.toSorted((a, b) => a - b)).toEqual(order);
    for (const scene of s4.scenes.filter((s) => s.freeze)) expect(scene.sec, scene.id).toBeLessThanOrEqual(FREEZE_MAX_SEC);
  });

  it('S4 は、答えを言う前に「得意は？」と問い、終わりの札は短い（D366。5回目のレビューの「教えられた感じ」「終わりの札が長い」）', () => {
    const s4 = SHORTS.find((s) => s.id === 's4')!;
    const ask = s4.scenes.findIndex((s) => s.caption.includes('得意は？'));
    expect(ask).toBeGreaterThan(0);
    expect(s4.scenes.slice(0, ask).some((s) => `${s.caption}${s.badge ?? ''}`.includes(SECTION_LABEL[S4_STORY.answer.section]))).toBe(false);
    // 答え合わせより前に、答え（「空 得意」「得意は空」）を字幕や札で言わない（7回目のレビューの「読みメモが答えを言うので、読みどおりが空々しい」。D371）
    const label = SECTION_LABEL[S4_STORY.answer.section];
    const tells = new RegExp(String.raw`${label}\s*が?得意|得意は「?${label}`);
    const answer = s4.scenes.findIndex((s) => s.mark === 'card');
    expect(
      s4.scenes
        .slice(0, answer)
        .filter((s) => tells.test(`${s.caption}${s.badge ?? ''}`))
        .map((s) => s.id),
    ).toEqual([]);
    expect(endSecOf(s4)).toBeLessThanOrEqual(S4_END_MAX_SEC);
  });

  it('字幕・札・ロング動画・サムネイル・投稿文に、競馬の言葉「ハナ差」を使わない（D366。カモは「くちばし差」）', () => {
    for (const short of SHORTS) {
      expect(short.end, short.id).not.toContain(HANA);
      for (const scene of short.scenes) expect(`${scene.caption}${scene.badge ?? ''}`, `${short.id}/${scene.id}`).not.toContain(HANA);
    }
    // docs/ は公開リポジトリに入れないので、クローンしただけのときはない（D378）
    for (const file of ['scripts/duck-guide-video.ts', 'scripts/build-thumb.ts', 'docs/sns/youtube-explainer.md'].filter((f) => existsSync(f)))
      expect(readFileSync(file, 'utf8'), file).not.toContain(HANA);
  });

  it('ゆっくり見せる場面は、録画より遅く（slow は1以上）、次の止める場面の印のところで終わる（D366。つなぎめでコマが飛ばない）', () => {
    for (const short of SHORTS)
      for (const [k, scene] of short.scenes.entries()) {
        if (scene.slow === undefined) continue;
        expect(scene.slow, `${short.id}/${scene.id}`).toBeGreaterThanOrEqual(1);
        expect(sourceFps(scene)).toBe(FPS * scene.slow);
        const next = short.scenes[k + 1];
        if (next?.freeze && next.mark === scene.mark) expect(scene.plus + scene.sec / scene.slow, scene.id).toBeCloseTo(next.plus, 3);
      }
  });

  it('絵の上に重ねる字の大きさは 16 の倍数（DotGothic16 のドットをにじませない）', () => {
    for (const short of SHORTS) for (const scene of short.scenes) if (scene.badgePx !== undefined) expect(scene.badgePx % 16, scene.id).toBe(0);
  });

  // 音の素材のファイル（src/web/public/sound/）は公開リポジトリに入れないので、ゲームの効果音の名前（SFX）で確かめる（D378）
  it('効果音は、ゲームの効果音の名前にあって、場面の中で鳴る', () => {
    for (const short of SHORTS)
      for (const scene of short.scenes)
        for (const cue of scene.se ?? []) {
          expect(cue.file in SFX, cue.file).toBe(true);
          expect(cue.at, `${short.id}/${scene.id}`).toBeLessThan(scene.sec);
        }
  });
});

describe('区間の順位の札（S4 の「このカモの得意は？」。6回目のレビュー）', () => {
  it('S4_STORY.debut の区間の順位と同じ（コースにない区間は書かない。札は1区間1行）', () => {
    expect(S4.scenes.find((x) => x.mark === 'clue')?.badge).toBe(ranksText(S4_STORY.debut.ranks).replaceAll('・', '\n'));
    expect(ranksText([0, 1, 5])).toBe('水 1位・空 5位');
  });

  it('答えの札は S4_STORY の得意の区間と天気、G1 の字幕は何戦目か（引退カードの「得意」「〇戦」と合う。7回目のレビュー。D371）', () => {
    expect(S4.scenes.at(-1)?.badge).toBe(`${SECTION_LABEL[S4_STORY.answer.section]}・${WEATHER_LABEL[S4_STORY.answer.weather]}`);
    expect(S4.scenes.find((x) => x.mark === 'g1Goal')?.caption).toContain(`${String(S4_STORY.g1Race)}戦目`);
  });

  it('1着と優勝は、着順の箱ではなくカモが映る絵で（7回目のレビューの「箱だけで画面が空く」。D371）', () => {
    for (const short of [S4]) expect(short.scenes.filter((x) => x.mark === 'win3' || x.mark === 'cupEnd').map((x) => x.id)).toEqual([]);
    const long = readFileSync('scripts/duck-guide-video.ts', 'utf8');
    for (const mark of ['memo3', 'win3', 'cupEnd']) expect(long, mark).not.toContain(`from: '${mark}'`);
  });
});
