/**
 * 説明のショート S4「読んで選んで勝つ」（縦・約29秒。D358・D359・D365）の台本。
 * 4回目の5組のレビュー（docs/reviews/2026-12-01-youtube-guide.md）の「走りから読む手がかりが映っていない。答えが後出しに見える」
 * 「止めの場面が長い」を受けて、D365 で1羽の1日を「読む → 選ぶ → 勝つ」の順に見せる形にした:
 * いちばんの山（KAMO CUP の写真判定）を先に見せ →「今朝生まれたカモ」→ 1戦目は「おまかせで出走」→ 結果の「よかったのは水の区間」（手がかり）→
 * 2戦目はおすすめの「ふれあう」→ 3戦目は読みメモの「水 得意」と札の「合いそう」で選んで1着 → G1 → KAMO CUP の写真判定 → 優勝 → 引退カードの答え。
 * 止める場面は 1.5秒まで。レースは自分のカモを追うカメラ（follow。縦いっぱいに2倍。D359）。
 * 材料は scripts/remotion-rec.ts の録画（s4。字幕を重ねていないので、上のほうも切り出せる。カモは scripts/story-plan.ts で探した）。
 */
import type { Crop, Short } from './kit.ts';

/** 自分のカモを追うカメラの切り出し（レースの絵の高さいっぱい・横は半分。2倍で縦の絵の場所をうめる）。 */
const FOLLOW: Crop = { x: 0, y: 196, w: 180, h: 224 };
/** 結果の画面の着順と、その下の2行（「よかったのは水の区間」「〇〇へ昇級！」など）。 */
const RESULT: Crop = { x: 88, y: 215, w: 180, h: 135 };

/**
 * S4 とロング動画のカモ（scripts/story-plan.ts の findStoryPlan で探した。鍵は kamoKey(録画の塩, pid)。D365）と、字幕に書いた答え。
 * 探しなおしたら、字幕（「よかったのは水」「水・雨」など）も直す。録画の道具（scripts/remotion-rec.ts の s4）とテストが、答えが合うかを確かめる。
 */
export const S4_STORY = { day: '2026-12-07', pid: '625c54485551424072dc8a07bac89372', answer: { section: 'swim', weather: 'ame' } } as const;

/** S4 の台本（字幕は2行まで）。答えは、この録画のカモ（水・雨）。 */
export const S4: Short = {
  id: 's4',
  top: 0,
  end: '遊び方の全部は\n関連動画で',
  scenes: [
    {
      id: 'photo1',
      caption: 'ハナ差の写真判定。\n勝ったのは…',
      mark: 'cupGoal',
      plus: -3.6,
      sec: 2,
      crop: FOLLOW,
      zoom: 2,
      follow: true,
      se: [{ file: 'start', at: 0 }],
    },
    {
      id: 'egg',
      caption: '今朝生まれたカモ。\n得意は隠れている',
      mark: 'hatched',
      plus: -1.6,
      sec: 2,
      crop: { x: 90, y: 395, w: 180, h: 185 },
      zoom: 2,
      se: [{ file: 'hatch', at: 0.5 }],
    },
    { id: 'debut', caption: '1戦目は\n「おまかせで出走」', mark: 'debut', plus: 0.6, sec: 2, crop: { x: 0, y: 100, w: 360, h: 400 }, zoom: 1 },
    { id: 'clue', caption: '結果に手がかり\n「よかったのは水」', mark: 'clue', plus: 0.8, sec: 2, crop: RESULT, zoom: 2 },
    { id: 'bond', caption: '2戦目は おすすめの\n「ふれあう」', mark: 'bond', plus: 0.6, sec: 2, crop: { x: 20, y: 300, w: 180, h: 170 }, zoom: 2 },
    { id: 'memo', caption: '信頼が上がると\n読みメモに「水 得意」', mark: 'memo3', plus: 0.8, sec: 2, crop: { x: 10, y: 105, w: 180, h: 125 }, zoom: 2 },
    { id: 'fit', caption: '水の長いレースを\n「合いそう」で選ぶ', mark: 'fit3', plus: 0.8, sec: 2, crop: { x: 28, y: 100, w: 180, h: 140 }, zoom: 2 },
    { id: 'win3', caption: '読みが当たって\n1着！', mark: 'win3', plus: 0.8, sec: 1.5, crop: RESULT, zoom: 2, freeze: true, se: [{ file: 'win', at: 0 }] },
    {
      id: 'g1',
      caption: 'その日のうちに\nG1 で1着',
      mark: 'g1End',
      plus: 0.8,
      sec: 1.5,
      crop: { x: 60, y: 115, w: 180, h: 170 },
      zoom: 2,
      freeze: true,
      se: [{ file: 'levelup', at: 0 }],
    },
    { id: 'pack', caption: '最後の1戦 KAMO CUP\n▼がこのカモ', mark: 'cupGoal', plus: -6.5, sec: 3, crop: FOLLOW, zoom: 2, follow: true },
    // 写真判定の札が出る直前の1枚（くちばしがゴールの線にかかったカモ2羽）
    {
      id: 'nose',
      caption: 'くちばしの差は…',
      mark: 'cupGoal',
      plus: -1.78,
      sec: 1.5,
      crop: { x: 160, y: 230, w: 120, h: 162 },
      zoom: 3,
      freeze: true,
      se: [{ file: 'tap', at: 0 }],
    },
    {
      id: 'win',
      caption: 'KAMO CUP 優勝！',
      mark: 'cupEnd',
      plus: 0.8,
      sec: 1.5,
      crop: { x: 88, y: 215, w: 180, h: 110 },
      zoom: 2,
      freeze: true,
      se: [{ file: 'win', at: 0 }],
    },
    // 答えは引退カードの「得意 水・雨」。スマホでも読めるように、大きな札でも出す（4回目のレビューの「答え合わせが小さい」）
    {
      id: 'answer',
      caption: '答え合わせ\n隠れていた得意は',
      mark: 'card',
      plus: 1.5,
      sec: 2.5,
      crop: { x: 0, y: 92, w: 360, h: 180 },
      zoom: 1,
      badge: '水・雨',
      se: [{ file: 'card', at: 0 }],
    },
  ],
};
