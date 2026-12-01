/**
 * 説明のショート S4「ハナ差の1日」（縦・約29秒。D358・D359）の台本。5組のレビューの2回目（「独走で離れる・写真判定の決着を見せない・問いがない」）を受けて、
 * 1羽の1日を、問いと答えのある物語にした: いちばんの山（KAMO CUP の写真判定）を先に見せ →「今朝は卵だった」→「得意は？」→ 調教の手ごたえ →
 * 2戦目は2着（あと0.2秒）→ それでも G1 で1着 → KAMO CUP の写真判定 → くちばしの差の1枚 → 優勝 → 引退カードで答え合わせ。
 * 3回目のレビュー（「縦の中に横長の細い帯・カモが小さい・写真判定の写真がない・負けの画面で答えがばれる・止めの場面が長い」）を受けて、D359 で
 * レースは自分のカモを追うカメラ（follow。縦いっぱいに2倍）、ほかの場面も2倍（くちばしの差は3倍）で出し、負けの画面は「よかったのは陸の区間」の行を外した。
 * 材料は scripts/duck-video.ts の録画（KEEP_RAW=1 の raw/session.json。ロング動画と同じカモ）。上のほうに字幕が焼きこまれているので、y が 90 より上は切り出さない。
 */
import type { Crop, Short } from './kit.ts';

/** 自分のカモを追うカメラの切り出し（レースの絵の高さいっぱい・横は半分。2倍で縦の絵の場所をうめる）。 */
const FOLLOW: Crop = { x: 0, y: 196, w: 180, h: 224 };

/** S4 の台本（字幕は2行まで）。答えは、この録画のカモ（陸・晴れ）。 */
export const S4: Short = {
  id: 's4',
  top: 90,
  end: '遊び方の全部は\n関連動画で',
  scenes: [
    {
      id: 'photo1',
      caption: 'ハナ差の写真判定。\n勝ったのは…',
      mark: 'cupGoal',
      plus: -3.8,
      sec: 2.2,
      crop: FOLLOW,
      zoom: 2,
      follow: true,
      se: [{ file: 'start', at: 0 }],
    },
    {
      id: 'egg',
      caption: '今朝、卵から\n生まれたカモ',
      mark: 'hatched',
      plus: -2.5,
      sec: 2.2,
      crop: { x: 90, y: 420, w: 180, h: 170 },
      zoom: 2,
      se: [{ file: 'hatch', at: 1.4 }],
    },
    { id: 'ask', caption: 'このカモの得意は？\n陸・水・空', mark: 'hatched', plus: 0.8, sec: 2, crop: { x: 90, y: 210, w: 180, h: 170 }, zoom: 2 },
    { id: 'feel', caption: '調教の手ごたえで\n得意を探る', mark: 'paddock2', plus: 6.1, sec: 2, crop: { x: 112, y: 198, w: 180, h: 54 }, zoom: 2 },
    {
      id: 'loss',
      caption: '2戦目は2着\nあと0.2秒',
      mark: 'race',
      markAt: 1,
      plus: 4.1,
      sec: 2,
      crop: { x: 85, y: 215, w: 180, h: 105 },
      zoom: 2,
      freeze: true,
    },
    {
      id: 'climb',
      caption: 'それでも その日のうちに\nG1 で1着',
      mark: 'g1End',
      plus: 0.7,
      sec: 2,
      crop: { x: 45, y: 212, w: 180, h: 84 },
      zoom: 2,
      freeze: true,
      se: [{ file: 'levelup', at: 0 }],
    },
    { id: 'pack', caption: '最後の1戦 KAMO CUP\n▼がこのカモ', mark: 'cupGoal', plus: -7.5, sec: 2.5, crop: FOLLOW, zoom: 2, follow: true },
    { id: 'photo2', caption: 'ハナ差の写真判定…', mark: 'cupGoal', plus: -4.5, sec: 2.9, crop: FOLLOW, zoom: 2, follow: true },
    {
      id: 'nose',
      caption: 'くちばしの差は…',
      mark: 'cupGoal',
      plus: -1.62,
      sec: 1.8,
      crop: { x: 180, y: 230, w: 120, h: 162 },
      zoom: 3,
      freeze: true,
      se: [{ file: 'tap', at: 0 }],
    },
    {
      id: 'win',
      caption: 'KAMO CUP 優勝！',
      mark: 'cupEnd',
      plus: 0.7,
      sec: 1.8,
      crop: { x: 80, y: 225, w: 180, h: 95 },
      zoom: 2,
      freeze: true,
      se: [{ file: 'win', at: 0 }],
    },
    {
      id: 'card',
      caption: '引退カードで\n答え合わせ',
      mark: 'card',
      plus: 1.5,
      sec: 2,
      crop: { x: 0, y: 245, w: 360, h: 178 },
      zoom: 1,
      se: [{ file: 'card', at: 0 }],
    },
    { id: 'answer', caption: '得意は「陸・晴れ」\nあなたのカモは？', mark: 'card', plus: 3.5, sec: 2.5, crop: { x: 150, y: 398, w: 120, h: 18 }, zoom: 3 },
  ],
};
