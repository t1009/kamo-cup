/**
 * 説明のショート S4「読んで選んで勝つ」（縦・約26秒。D358・D359・D365・D366）の台本。
 * D365 で1羽の1日を「読む → 選ぶ → 勝つ」の順に見せる形にした。5回目の5組のレビュー（docs/reviews/2026-12-01-youtube-guide.md）の
 * 「字が切れたコマが雑」「字の壁」「答えを教えられた感じ」「写真判定が小さい」「終わりの札が長い」を受けて、D366 で:
 * 切り出しは字が切れないところだけ（切れる行は入れない）・結果の画面で「このカモの得意は？」と問い、区間の順位を大きく・
 * 写真判定はゆっくり見せてから止める・答えは得意の区間だけ（天気は手がかりがないので言わない）・終わりの札は短く（最初の写真判定へ戻ってくり返して見えるように）。
 * 6回目のレビュー（問いと答えが同じ画面・手がかりの差が1つ・ふれあうが字だけ・写真判定が小さい）を受けて、D368 で:
 * 手がかりがはっきりしたカモ（空だけ1位。答えは空と風）に撮りなおし・問いの画面には答えの行を入れない・問いと読みメモのあいだにふれあうのアニメ・
 * 札の並びはやめて選んだ札の1枚・写真判定はゴールの線にかかる2羽だけに寄せる。
 * 7回目のレビュー（止まった字の画面・読みメモが答えを言う・1着が箱だけ・カードの「8戦」「風」と合わない）を受けて、D371 で:
 * 読みメモの場面を外し、答えは最後の答え合わせだけで言う・レースの札は2枚を見せて、選ぶと1枚に閉じるところ・1着はゴールする絵・
 * 優勝はレースの絵に出る「KAMO CUP 優勝！」・G1 は何戦目かを言う（カードの「8戦」= G1 の次の KAMO CUP）・答えはカードと同じ得意と天気（空・風）。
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
/**
 * レースを選ぶ: 出走前の画面の、はじめの2枚の札（水がない丘の上と、水がある沼地。区間の帯と「合いそう／合わなさそう」まで）。
 * 録画の道具が札の並びを画面の上から TOP_GAP の高さへ動かしてから、選ぶ札を押す。押すと札が1枚に閉じる（D371）。
 */
export const PICK: Crop = { x: 24, y: 94, w: 312, h: 266 };
/** レースを選ぶ場面の始まり（札の並びの印からの秒。録画の道具は印のあと LOOK_MS と BEAT_MS 待ってから押す）と、押す音の場所（場面の頭からの秒）。 */
export const PICK_AT = 2;
const PICK_TAP_SEC = 1.4;
/** KAMO CUP のゴールのあと、レースの絵に「KAMO CUP 優勝！」の札が出ているところ（レースの絵の全体。ゴールの印からの秒）。 */
const CUP_WIN: Crop = { x: 0, y: 196, w: 360, h: 224 };
export const CUP_WIN_AT = 0.4;
/** 3戦目のゴールを、線を越える少し前から（ゴールの印からの秒）。 */
export const GOAL3_AT = -1;
/** デビュー戦の空の区間（▼のカモが後ろから上がってくる。スタートの印からの秒）と、3戦目の空の区間（先頭を行く）。 */
const DEBUT_AT = 13.5;
const RACE3_AT = 11;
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
 * g1Race は G1 が何戦目か（字幕の「7戦目の G1」。引退カードの「8戦」は、その次の KAMO CUP まで）。
 * debut は1戦目の区間の順位（陸・水・空の順。コースにない区間は 0）と着順。問いの札（区間の順位）がこれと合うかは tests/video-shorts.test.ts が確かめる
 * （Remotion の束に src/core を入れないよう、札は字のまま書く）。ロングの「〇着。」はここから作る。
 * 探しなおしたら、ここと字幕の区間の名前（「空で1着」「得意は「空」と「風」」など）も直す。録画の道具（scripts/remotion-rec.ts の s4）とテスト（tests/story-plan.test.ts）が、計画と合うかを確かめる。
 */
export const S4_STORY = {
  day: '2026-12-16',
  pid: 'af0d056bc8130c3afb905788140c4eea',
  name: 'ガー子',
  maxTurns: 10,
  debut: { ranks: [5, 6, 1], place: 3 },
  g1Race: 7,
  answer: { section: 'fly', weather: 'kaze', trait: 'ochoshi' },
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
    // レースを選ぶ: 札が2枚（水がない丘の上・水がある沼地）→ 丘の上を押すと1枚に閉じる。読みメモは答えを言うので見せない（7回目のレビュー。D371）
    {
      id: 'pick',
      caption: '3戦目は 水があるレースより\n水がないレースへ',
      mark: 'pick3',
      plus: PICK_AT,
      sec: 2.6,
      crop: PICK,
      zoom: 1,
      se: [{ file: 'tap', at: PICK_TAP_SEC }],
    },
    { id: 'fly', caption: 'レースでも\n空の区間で先頭', mark: 'race3', plus: RACE3_AT, sec: 2, crop: FOLLOW, zoom: 2, follow: true },
    // 1着はゴールの線を越える絵で（前は結果の画面の箱だけで、画面の大半が空いた。7回目のレビュー。D371）
    {
      id: 'win3',
      caption: '読みが当たって\n1着！',
      mark: 'goal3',
      plus: GOAL3_AT,
      sec: 1.4,
      crop: FOLLOW,
      zoom: 2,
      follow: true,
      se: [{ file: 'win', at: 1 }],
    },
    {
      id: 'g1',
      caption: `その日のうちに\n${String(S4_STORY.g1Race)}戦目の G1 も空で1着`,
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
      mark: 'cupGoal',
      plus: CUP_WIN_AT,
      sec: 1.5,
      crop: CUP_WIN,
      zoom: 1,
      se: [{ file: 'win', at: 0 }],
    },
    // 答えは引退カードの「得意」（区間と天気）。スマホでも読めるように大きな札でも出す。答えを言うのはここだけ（D371）
    {
      id: 'answer',
      caption: '答え合わせ\n得意は「空」と「風」',
      mark: 'card',
      plus: 1.5,
      sec: 2,
      crop: { x: 0, y: 92, w: 360, h: 180 },
      zoom: 1,
      badge: '空・風',
      se: [{ file: 'card', at: 0 }],
    },
  ],
};
