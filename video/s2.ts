/**
 * 説明のショート S2「今日生まれて、今日引退」（約15秒。docs/sample/video-plan.pdf の S2。D346）の台本。
 * 結果（引退カード）から始めて、1日を早回しで見せ、最後に「関連動画」でロング動画へ誘う。
 * 材料は scripts/duck-video.ts の録画（KEEP_RAW=1 の raw/session.json）。コマの選び出しは scripts/remotion-frames.ts、組み立ては video/S2.tsx（Remotion）。
 */

/** 1秒あたりのコマ。 */
export const FPS = 30;
/** ショートの大きさ（画素。縦）。 */
export const SIZE = { width: 1080, height: 1920 } as const;
/** 録画の画面の大きさ（CSS。録画のコマは、この大きさの JPEG で届く）。 */
export const VIEW = { width: 360, height: 640 } as const;
/** 録画の CSS の1画素を、ショートの何画素で出すか（zoom が 1 のとき。整数）。 */
export const OUT_PER_CSS = SIZE.width / VIEW.width;
/** 上の字幕の帯の高さと、下の kamocup.app の帯の高さ（画素）。 */
export const BAND_H = 360;
export const FOOT_H = 96;
/** 字幕の帯と kamocup.app のあいだの、絵を置く場所の高さ（画素）。 */
export const PICTURE_H = SIZE.height - BAND_H - FOOT_H;
/** 録画のこれより上（CSS）は切り出さない（前の動画の字幕が焼きこまれている。D346）。 */
export const BAKED_CAPTION_BOTTOM = 90;
/** 終わりの札（「1日の全部は関連動画で」）の秒。 */
export const END_SEC = 3;
/** 材料を置く public の中のフォルダ。 */
export const DIR = 's2';

/** 録画から切り出す場所（録画の CSS の座標）。 */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 1つの場面。mark は録画の見どころの印（markAt 番目。負の数は後ろから）、plus はそこからずらす秒。
 * zoom は録画のコマを何倍で出すか（整数。ドット絵を半端に縮めない）。freeze は印のコマで止める。badge は絵の上に大きく重ねる字。
 */
export interface Scene {
  id: string;
  caption: string;
  mark: string;
  markAt?: number;
  plus: number;
  sec: number;
  crop: Crop;
  zoom: number;
  freeze?: boolean;
  badge?: string;
}

/** 台本（字幕は2行まで。1行10字ほど。切り出しは BAKED_CAPTION_BOTTOM より下で、絵の場所に収める）。 */
export const S2: readonly Scene[] = [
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
];

/** 場面のコマの数（出す長さ）。 */
export const framesOf = (scene: Scene): number => Math.round(scene.sec * FPS);
/** 場面のために録画から選ぶコマの数（止める場面は1枚）。 */
export const sourceFrames = (scene: Scene): number => (scene.freeze ? 1 : framesOf(scene));
/** ショート全体のコマの数（場面と終わりの札）。 */
export const S2_FRAMES = S2.reduce((sum, scene) => sum + framesOf(scene), 0) + END_SEC * FPS;
