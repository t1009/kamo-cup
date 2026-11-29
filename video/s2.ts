/**
 * 説明のショート S2「今日生まれて、今日引退」（約15秒。docs/sample/video-plan.pdf の S2。D346）の台本。
 * 結果（引退カード）から始めて、1日を早回しで見せ、最後に「関連動画」でロング動画へ誘う。
 * 材料は scripts/duck-video.ts の録画（KEEP_RAW=1 の raw/session.json）。字幕が上のほうに焼きこまれているので、y が 90 より上は切り出さない。
 */
import type { Short } from './kit.ts';

/** S2 の台本（字幕は2行まで。1行10字ほど）。 */
export const S2: Short = {
  id: 's2',
  top: 90,
  end: '1日の全部は\n関連動画で',
  scenes: [
    { id: 'card', caption: 'このカモ、今日生まれて\n今日引退した', mark: 'card', plus: 1, sec: 2.5, crop: { x: 0, y: 220, w: 360, h: 190 }, zoom: 1 },
    { id: 'egg', caption: '0時に卵が届く', mark: 'egg', plus: 1, sec: 2.5, crop: { x: 0, y: 200, w: 360, h: 380 }, zoom: 1 },
    { id: 'name', caption: '名前をつけて\nすぐ出走', mark: 'named', plus: -1.5, sec: 2.5, crop: { x: 0, y: 210, w: 360, h: 430 }, zoom: 1 },
    { id: 'up', caption: '勝てば上のクラスへ', mark: 'up', plus: -1, sec: 2.5, crop: { x: 0, y: 100, w: 360, h: 300 }, zoom: 1 },
    {
      id: 'g1',
      caption: 'その日のうちに G1',
      mark: 'g1Goal',
      plus: 0.3,
      sec: 2.5,
      crop: { x: 0, y: 100, w: 360, h: 350 },
      zoom: 1,
      freeze: true,
      badge: '1着！',
    },
  ],
};
