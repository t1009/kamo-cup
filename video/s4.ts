/**
 * 説明のショート S4「読んで選んで勝つ」（縦・約26秒。D358・D359・D365・D366）の台本。
 * D365 で1羽の1日を「読む → 選ぶ → 勝つ」の順に見せる形にした。5回目の5組のレビュー（docs/reviews/2026-12-01-youtube-guide.md）の
 * 「字が切れたコマが雑」「字の壁」「答えを教えられた感じ（デビュー戦に水が映らない・字幕が先に言う・雨が後出し）」「写真判定が小さい」「終わりの札が長い」を受けて、D366 で:
 * 切り出しは字が切れないところだけ（切れる行は入れない）・デビュー戦は水の区間で前へ出るところ・結果の画面で「このカモの得意は？」と問い、区間の順位（陸3位・水2位）を大きく・
 * ふれあうは「信頼が上がった」とハートの1行・読みメモの「水 得意」は答え合わせのように後で・レースの札の並びで「どれを選ぶ？」・G1 はレースの絵で・
 * 写真判定はゆっくり見せてから止める・答えは「水」だけ（雨は手がかりがないので言わない）・終わりの札は短く（最初の写真判定へ戻ってくり返して見えるように）。
 * 止める場面は 1.5秒まで。レースは自分のカモを追うカメラ（follow。縦いっぱいに2倍。D359）。
 * 材料は scripts/remotion-rec.ts の録画（s4。字幕を重ねていないので、上のほうも切り出せる。カモは scripts/story-plan.ts で探した）。
 */
import type { Crop, Short } from './kit.ts';

/** 自分のカモを追うカメラの切り出し（レースの絵の高さいっぱい・横は半分。2倍で縦の絵の場所をうめる）。 */
const FOLLOW: Crop = { x: 0, y: 196, w: 180, h: 224 };
/** 結果の画面の、着順の箱と「1着まで あと〇秒」「よかったのは〇〇の区間」の2行（右の端まで字が入るところ。D366）。 */
const RESULT: Crop = { x: 94, y: 215, w: 180, h: 135 };
/** 結果の画面の、着順の箱だけ（その下の行は横に長くて切れるので入れない。D366）。 */
const PLACE: Crop = { x: 94, y: 215, w: 180, h: 75 };
/** 写真判定の1枚: ゴールの線と、くちばし差のカモたち（CSS。札が出る直前。ゆっくり見せる場面と止める場面で同じところ）。 */
export const NOSE: Crop = { x: 165, y: 222, w: 120, h: 162 };
/** 写真判定の札が出る直前（KAMO CUP のゴールの印からの秒。ロング動画とサムネイルも同じところ）。 */
export const NOSE_AT = -1.75;
/** ゆっくり見せる場面の秒と、録画の何分の1の速さか（始まりは、止める場面の NOSE_AT で終わるように計算する）。 */
const NOSE_SEC = 1.6;
const NOSE_SLOW = 2;

/**
 * S4 とロング動画のカモ（scripts/story-plan.ts の findStoryPlan で探した。鍵は kamoKey(録画の塩, pid)。D365）と、字幕に書いた答え。
 * 名前と、KAMO CUP の前までのレースの数の上限は、探したときの値（録画の道具とテストが同じ値で計画を作りなおす）。
 * debut は1戦目の区間の順位（陸・水・空の順。コースにない区間は 0）と着順。札の「陸3位・水2位」がこれと合うかは tests/video-shorts.test.ts が確かめる
 * （Remotion の束に src/core を入れないよう、札は字のまま書く）。ロングの「2着。」はここから作る。
 * 探しなおしたら、ここと字幕の「水」なども直す。録画の道具（scripts/remotion-rec.ts の s4）とテスト（tests/story-plan.test.ts）が、計画と合うかを確かめる。
 */
export const S4_STORY = {
  day: '2026-12-07',
  pid: '625c54485551424072dc8a07bac89372',
  name: 'ガー子',
  maxTurns: 10,
  debut: { ranks: [3, 2, 0], place: 2 },
  answer: { section: 'swim', weather: 'ame' },
} as const;

/** S4 の台本（字幕は2行まで）。答えは、この録画のカモ（水）。 */
export const S4: Short = {
  id: 's4',
  top: 0,
  end: 'このカモの1日は\n関連動画で',
  endSec: 1.5,
  scenes: [
    {
      id: 'photo1',
      caption: 'くちばし差の写真判定。\n勝ったのは…',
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
      plus: 0.6,
      sec: 1.2,
      crop: { x: 90, y: 225, w: 180, h: 140 },
      zoom: 2,
      se: [{ file: 'hatch', at: 0 }],
    },
    // デビュー戦の最後の水の区間（▼のカモが前のカモに並ぶところ）
    { id: 'debut', caption: '1戦目は おまかせで出走\n▼がこのカモ', mark: 'race1', plus: 16, sec: 2, crop: FOLLOW, zoom: 2, follow: true },
    // 問い: 結果の画面に、ふりかえりの区間の順位を大きく重ねる（答えは言わない）
    {
      id: 'ask',
      caption: 'このカモの得意は？\n陸・水・空',
      mark: 'clue',
      plus: 0.8,
      sec: 2,
      crop: RESULT,
      zoom: 2,
      badge: '陸3位・水2位',
      badgePx: 128,
    },
    {
      id: 'trust',
      caption: '2戦目は「ふれあう」\n信頼が上がると…',
      mark: 'trust2',
      plus: 1,
      sec: 1.5,
      crop: { x: 45, y: 96, w: 180, h: 32 },
      zoom: 2,
      se: [{ file: 'tap', at: 0 }],
    },
    { id: 'memo', caption: '読みメモに「水 得意」\n読みどおり', mark: 'memo3', plus: 1, sec: 1.5, crop: { x: 16, y: 162, w: 180, h: 66 }, zoom: 2 },
    // レースの札の並び（晴れの3区間・陸だけ・水が長い「合いそう」）
    { id: 'pick', caption: 'どれを選ぶ？\n水が長いのは「合いそう」', mark: 'list3', plus: 0.4, sec: 1.2, crop: { x: 20, y: 96, w: 320, h: 425 }, zoom: 1 },
    // 押したあとの1枚（選んだ印の枠と、区間の帯と「合いそう」。題と下の説明の行は横に長くて切れるので入れない）
    {
      id: 'picked',
      caption: '「合いそう」の\n水のレースを選ぶ',
      mark: 'fit3',
      plus: 3.5,
      sec: 0.8,
      crop: { x: 26, y: 66, w: 180, h: 50 },
      zoom: 2,
      freeze: true,
      se: [{ file: 'tap', at: 0 }],
    },
    { id: 'swim', caption: 'レースでも\n水の区間で前へ', mark: 'race3', plus: 13, sec: 2, crop: FOLLOW, zoom: 2, follow: true },
    { id: 'win3', caption: '読みが当たって\n1着！', mark: 'win3', plus: 0.8, sec: 1, crop: PLACE, zoom: 2, freeze: true, se: [{ file: 'win', at: 0 }] },
    {
      id: 'g1',
      caption: 'その日のうちに\nG1 も1着',
      mark: 'g1Goal',
      plus: -3.2,
      sec: 1.5,
      crop: FOLLOW,
      zoom: 2,
      follow: true,
      se: [{ file: 'levelup', at: 1 }],
    },
    { id: 'pack', caption: '最後の1戦 KAMO CUP\n▼がこのカモ', mark: 'cupGoal', plus: -4.6, sec: 2, crop: FOLLOW, zoom: 2, follow: true },
    // 写真判定: ゴールの線へ、ゆっくり（半分の速さ）→ くちばしが線にかかったところで止める
    {
      id: 'nose',
      caption: 'くちばし差の\n写真判定…',
      mark: 'cupGoal',
      plus: NOSE_AT - NOSE_SEC / NOSE_SLOW,
      sec: NOSE_SEC,
      crop: NOSE,
      zoom: 3,
      slow: NOSE_SLOW,
    },
    {
      id: 'hold',
      caption: 'くちばし差の\n写真判定…',
      mark: 'cupGoal',
      plus: NOSE_AT,
      sec: 1.2,
      crop: NOSE,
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
      crop: { x: 86, y: 215, w: 180, h: 110 },
      zoom: 2,
      freeze: true,
      se: [{ file: 'win', at: 0 }],
    },
    // 答えは引退カードの「得意」。スマホでも読めるように大きな札でも出す（雨は手がかりを見せていないので、札では言わない。D366）
    {
      id: 'answer',
      caption: '答え合わせ\n読みどおり 水が得意',
      mark: 'card',
      plus: 1.5,
      sec: 2,
      crop: { x: 0, y: 92, w: 360, h: 180 },
      zoom: 1,
      badge: '水',
      se: [{ file: 'card', at: 0 }],
    },
  ],
};
