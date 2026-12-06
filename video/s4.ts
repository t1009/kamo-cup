/**
 * 説明のショート S4「読んで選んで勝つ」（縦・約26秒。D358・D359・D365・D366）の台本。
 * D365 で1羽の1日を「読む → 選ぶ → 勝つ」の順に見せる形にした。5回目の5組のレビュー（docs/reviews/2026-12-01-youtube-guide.md）の
 * 「字が切れたコマが雑」「字の壁」「答えを教えられた感じ」「写真判定が小さい」「終わりの札が長い」を受けて、D366 で:
 * 切り出しは字が切れないところだけ（切れる行は入れない）・結果の画面で「このカモの得意は？」と問い、区間の順位を大きく・
 * 写真判定はゆっくり見せてから止める・答えは得意の区間だけ（天気は手がかりがないので言わない）・終わりの札は短く（最初の写真判定へ戻ってくり返して見えるように）。
 * 6回目のレビュー（問いと答えが同じ画面・手がかりの差が1つ・ふれあうが字だけ・写真判定が小さい）を受けて、D368 で:
 * 手がかりがはっきりしたカモ（空だけ1位。答えは空と風）に撮りなおし・問いの画面には答えの行を入れない・問いと読みメモのあいだにふれあうのアニメ・
 * 札の並びはやめて選んだ札の1枚・写真判定はゴールの線にかかる2羽だけに寄せる。
 * 止める場面は 1.5秒まで。レースは自分のカモを追うカメラ（follow。縦いっぱいに2倍。D359）。
 * 材料は scripts/remotion-rec.ts の録画（s4。字幕を重ねていないので、上のほうも切り出せる。カモは scripts/story-plan.ts で探した）。
 */
import type { Crop, Short } from './kit.ts';

/** 自分のカモを追うカメラの切り出し（レースの絵の高さいっぱい・横は半分。2倍で縦の絵の場所をうめる）。 */
const FOLLOW: Crop = { x: 0, y: 196, w: 180, h: 224 };
/** 問いの場面: 結果の画面の、着順の箱と「1着まで あと〇秒」の行まで（その下の答えの行「よかったのは〇〇の区間」は入れない。D368）。 */
const ASK: Crop = { x: 84, y: 208, w: 180, h: 117 };
/** ふれあうのアニメ（96×64 ドットを3倍。録画の道具が、画面の上から TOP_GAP の高さへ動かして撮る。D368）。 */
const MINI: Crop = { x: 0, y: 90, w: 360, h: 210 };
/** 押したあとの、選んだ札の1枚（題・区間の帯・「合いそう」・コースの区間の行。D368）。 */
const PICKED: Crop = { x: 0, y: 40, w: 360, h: 110 };
/** デビュー戦の空の区間（▼のカモが後ろから上がってくる。スタートの印からの秒）と、3戦目の空の区間（先頭を行く）。 */
const DEBUT_AT = 13.5;
const RACE3_AT = 11;
/** 結果の画面の、着順の箱だけ（その下の行は横に長くて切れるので入れない。D366）。 */
const PLACE: Crop = { x: 84, y: 215, w: 180, h: 75 };
/**
 * 写真判定の1枚: ゴールの線と、くちばし差の2羽（自分のカモと2番。CSS。札が出る直前。ゆっくり見せる場面と止める場面で同じところ）と倍率。
 * 前はゴールの近くのカモたちが入る大きさで、だれとの差か分からなかった（6回目のレビュー）ので、D368 で2羽だけに寄せた。サムネイルも同じところ（ロング動画は横長なので、同じ2羽を左右に広く）。
 */
export const NOSE: Crop = { x: 178, y: 206, w: 90, h: 105 };
const NOSE_ZOOM = 4;
/** 写真判定の札が出る直前（KAMO CUP のゴールの印からの秒。ロング動画とサムネイルも同じところ）。 */
export const NOSE_AT = -1.8;
/** ゆっくり見せる場面の秒と、録画の何分の1の速さか（始まりは、止める場面の NOSE_AT で終わるように計算する）。 */
const NOSE_SEC = 1.6;
const NOSE_SLOW = 2;
/** 写真判定へつなぐ、KAMO CUP の追うカメラの秒。 */
const PACK_SEC = 2;

/**
 * S4 とロング動画のカモ（scripts/story-plan.ts の findStoryPlan で探した。鍵は kamoKey(録画の塩, pid)。D365）と、字幕に書いた答え。
 * 名前と、KAMO CUP の前までのレースの数の上限は、探したときの値（録画の道具とテストが同じ値で計画を作りなおす）。
 * debut は1戦目の区間の順位（陸・水・空の順。コースにない区間は 0）と着順。問いの札（区間の順位）がこれと合うかは tests/video-shorts.test.ts が確かめる
 * （Remotion の束に src/core を入れないよう、札は字のまま書く）。ロングの「2着。」はここから作る。
 * 探しなおしたら、ここと字幕の区間の名前（「空 得意・水 苦手」など）も直す。録画の道具（scripts/remotion-rec.ts の s4）とテスト（tests/story-plan.test.ts）が、計画と合うかを確かめる。
 */
export const S4_STORY = {
  day: '2026-12-16',
  pid: 'af0d056bc8130c3afb905788140c4eea',
  name: 'ガー子',
  maxTurns: 10,
  debut: { ranks: [5, 6, 1], place: 3 },
  answer: { section: 'fly', weather: 'kaze' },
} as const;

/** S4 の台本（字幕は2行まで）。答えは、この録画のカモ（空）。 */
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
    // デビュー戦の最後の空の区間（▼のカモが後ろから上がってくるところ。答えは言わない）
    { id: 'debut', caption: '1戦目は おまかせで出走\n▼がこのカモ', mark: 'race1', plus: DEBUT_AT, sec: 2, crop: FOLLOW, zoom: 2, follow: true },
    // 問い: 結果の画面の着順の箱まで（答えの行「よかったのは〇〇の区間」は入れない）に、ふりかえりの区間の順位を大きく重ねる（D368）
    {
      id: 'ask',
      caption: 'このカモの得意は？\n陸・水・空',
      mark: 'clue',
      plus: 0.8,
      sec: 2.2,
      crop: ASK,
      zoom: 2,
      badge: '陸 5位\n水 6位\n空 1位',
      badgePx: 96,
    },
    // 考える間: ふれあうのアニメ（夕方の水べでカモが近づき、ハートが上がる。前は字だけの1行。D368）
    { id: 'fureai', caption: '2戦目は「ふれあう」\n信頼が上がると…', mark: 'fureai2', plus: 0, sec: 1.5, crop: MINI, zoom: 1, se: [{ file: 'tap', at: 0 }] },
    { id: 'memo', caption: '読みメモにも\n「空 得意・水 苦手」', mark: 'memo3', plus: 1, sec: 1.5, crop: { x: 16, y: 162, w: 180, h: 66 }, zoom: 2 },
    // 選んだ札の1枚（区間の帯「陸・空」と「合いそう」と「水がない」。前の札の並びは1秒では読めなかった。D368）
    {
      id: 'picked',
      caption: '苦手な水がない\n「合いそう」なレースへ',
      mark: 'fit3',
      plus: 3.5,
      sec: 1.2,
      crop: PICKED,
      zoom: 1,
      freeze: true,
      se: [{ file: 'tap', at: 0 }],
    },
    { id: 'fly', caption: 'レースでも\n空の区間で先頭', mark: 'race3', plus: RACE3_AT, sec: 2, crop: FOLLOW, zoom: 2, follow: true },
    { id: 'win3', caption: '読みが当たって\n1着！', mark: 'win3', plus: 0.8, sec: 1, crop: PLACE, zoom: 2, freeze: true, se: [{ file: 'win', at: 0 }] },
    {
      id: 'g1',
      caption: 'その日のうちに\nG1 も空で1着',
      mark: 'g1Goal',
      plus: -3.2,
      sec: 1.5,
      crop: FOLLOW,
      zoom: 2,
      follow: true,
      se: [{ file: 'levelup', at: 1 }],
    },
    {
      id: 'pack',
      caption: '最後の1戦 KAMO CUP\n▼がこのカモ',
      mark: 'cupGoal',
      plus: NOSE_AT - NOSE_SEC / NOSE_SLOW - PACK_SEC,
      sec: PACK_SEC,
      crop: FOLLOW,
      zoom: 2,
      follow: true,
    },
    // 写真判定: 自分のカモと2番だけが入る四角へ寄せて、ゆっくり（半分の速さ）→ くちばしが線にかかったところで止める（D368）
    {
      id: 'nose',
      caption: 'くちばし差の\n写真判定…',
      mark: 'cupGoal',
      plus: NOSE_AT - NOSE_SEC / NOSE_SLOW,
      sec: NOSE_SEC,
      crop: NOSE,
      zoom: NOSE_ZOOM,
      slow: NOSE_SLOW,
    },
    {
      id: 'hold',
      caption: 'くちばし差の\n写真判定…',
      mark: 'cupGoal',
      plus: NOSE_AT,
      sec: 1.2,
      crop: NOSE,
      zoom: NOSE_ZOOM,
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
    // 答えは引退カードの「得意」。スマホでも読めるように大きな札でも出す
    {
      id: 'answer',
      caption: '答え合わせ\n読みどおり 空が得意',
      mark: 'card',
      plus: 1.5,
      sec: 2,
      crop: { x: 0, y: 92, w: 360, h: 180 },
      zoom: 1,
      badge: '空',
      se: [{ file: 'card', at: 0 }],
    },
  ],
};
