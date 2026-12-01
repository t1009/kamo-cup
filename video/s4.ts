/**
 * 説明のショート S4「ハナ差の1日」（縦・約30秒。D358）の台本。5組のレビューの2回目（「面白いは0組。独走で離れる・写真判定の決着を見せない・問いがない」）を受けて、
 * 1羽の1日を、問いと答えのある物語にした: いちばんの山（KAMO CUP の写真判定）を先に見せ →「今朝は卵だった」→「得意は？」→ 調教の手ごたえ →
 * 2戦目は2着（あと0.2秒）→ それでも G1 へ → KAMO CUP の写真判定 → 優勝 → 引退カードで答え合わせ。
 * 材料は scripts/duck-video.ts の録画（KEEP_RAW=1 の raw/session.json。ロング動画と同じカモ）。上のほうに字幕が焼きこまれているので、y が 90 より上は切り出さない。
 */
import type { Crop, Short } from './kit.ts';

/** レースの絵（KAMO CUP の 10羽）。 */
const RACE: Crop = { x: 0, y: 196, w: 360, h: 224 };

/** S4 の台本（字幕は2行まで）。答えは、この録画のカモ（陸・晴れ）。 */
export const S4: Short = {
  id: 's4',
  top: 90,
  end: '遊び方の全部は\n関連動画で',
  scenes: [
    { id: 'photo1', caption: 'ハナ差の写真判定。\n勝ったのは…', mark: 'cupGoal', plus: -3.3, sec: 3.3, crop: RACE, zoom: 1, se: [{ file: 'start', at: 0 }] },
    {
      id: 'egg',
      caption: '今朝、卵から\n生まれたカモ',
      mark: 'hatched',
      plus: -2.5,
      sec: 2.5,
      crop: { x: 0, y: 360, w: 360, h: 180 },
      zoom: 1,
      se: [{ file: 'hatch', at: 1.5 }],
    },
    { id: 'ask', caption: 'このカモの得意は？\n陸・水・空', mark: 'hatched', plus: 0.8, sec: 2.5, crop: { x: 0, y: 150, w: 360, h: 180 }, zoom: 1 },
    { id: 'feel', caption: '調教の手ごたえで\n得意を探る', mark: 'paddock2', plus: 6.1, sec: 2, crop: { x: 0, y: 104, w: 360, h: 160 }, zoom: 1 },
    {
      id: 'loss',
      caption: '2戦目は2着\nあと0.2秒',
      mark: 'race',
      markAt: 1,
      plus: 4.1,
      sec: 2.2,
      crop: { x: 0, y: 220, w: 360, h: 180 },
      zoom: 1,
      freeze: true,
    },
    {
      id: 'climb',
      caption: 'それでも\nその日のうちに G1 へ',
      mark: 'up',
      markAt: -1,
      plus: -0.3,
      sec: 2.2,
      crop: { x: 0, y: 110, w: 360, h: 180 },
      zoom: 1,
      se: [{ file: 'levelup', at: 0 }],
    },
    { id: 'pack', caption: '最後の1戦\nKAMO CUP', mark: 'cupGoal', plus: -7.5, sec: 3, crop: RACE, zoom: 1 },
    { id: 'photo2', caption: 'ハナ差の写真判定…', mark: 'cupGoal', plus: -3.3, sec: 3.3, crop: RACE, zoom: 1 },
    {
      id: 'win',
      caption: 'KAMO CUP 優勝！',
      mark: 'cupEnd',
      plus: 0.7,
      sec: 2.2,
      crop: { x: 0, y: 200, w: 360, h: 180 },
      zoom: 1,
      freeze: true,
      badge: '1着！',
      se: [{ file: 'win', at: 0 }],
    },
    {
      id: 'answer',
      caption: '答え合わせ\n得意は「陸・晴れ」',
      mark: 'card',
      plus: 1.5,
      sec: 3,
      crop: { x: 0, y: 245, w: 360, h: 178 },
      zoom: 1,
      se: [{ file: 'card', at: 0 }],
    },
  ],
};
