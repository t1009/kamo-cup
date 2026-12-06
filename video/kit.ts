/**
 * Remotion で組み立てる説明のショート（D346・D347）の、共通の決まりと台本の型。
 * 上に字幕の帯、まん中に録画の切り出し（整数倍・ぼかさない）、下に kamocup.app。最後に終わりの札。
 * 台本は video/s1.ts・s2.ts・s3.ts。録画は scripts/remotion-rec.ts（S1・S3）、コマの選び出しは scripts/remotion-frames.ts、組み立ては video/Short.tsx。
 */

/** 録画のサーバーの塩（カモの鍵を作る。scripts/remotion-rec.ts と、録画のカモを確かめるテストで同じもの）。 */
export const REC_SALT = 'remotion';
/** 1秒あたりのコマ。 */
export const FPS = 30;
/** ショートの大きさ（画素。縦）。 */
export const SIZE = { width: 1080, height: 1920 } as const;
/** 録画の画面の大きさ（CSS。録画のコマは、この3倍の 1080×1920 の PNG で届く。D350・D351）。 */
export const VIEW = { width: 360, height: 640 } as const;
/** 録画の CSS の1画素を、ショートの何画素で出すか（zoom が 1 のとき。整数）。 */
export const OUT_PER_CSS = SIZE.width / VIEW.width;
/** 上の字幕の帯の高さと、下の kamocup.app の帯の高さ（画素）。 */
export const BAND_H = 360;
export const FOOT_H = 96;
/** 字幕の帯と kamocup.app のあいだの、絵を置く場所の高さ（画素）。 */
export const PICTURE_H = SIZE.height - BAND_H - FOOT_H;
/** 音のクレジット（BGM だけのときと、効果音も使うとき。ゲームの下のクレジットと同じ素材）。 */
export const CREDIT_BGM = '音楽：魔王魂';
export const CREDIT = '音楽：魔王魂　効果音：こんとどぅふぇ・イワシロ音楽素材';
/** 終わりの札の秒（台本に endSec がないとき）。 */
export const END_SEC = 3;

/** 録画から切り出す場所（録画の CSS の座標）。 */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 場面に重ねる効果音（ゲームと同じ素材。src/web/public/sound/se/<file>.mp3。at は場面のはじめからの秒）。 */
export interface Cue {
  file: string;
  at: number;
}

/**
 * 1つの場面。mark は録画の見どころの印（markAt 番目。負の数は後ろから）、plus はそこからずらす秒。
 * zoom は録画のコマを何倍で出すか（整数。ドット絵を半端に縮めない）。freeze は印のコマで止める。badge は絵の上に大きく重ねる字（badgePx はその字の大きさ。16 の倍数）。
 * slow は録画の何分の1の速さで出すか（写真判定のゴールをゆっくり見せる。D366）。
 * follow は自分のカモを追うカメラ（D359）: crop の w・h が切り出しの大きさで、x・y は、材料のコマのどこに置くか（scripts/remotion-frames.ts が、
 * コマごとに自分のカモのまわりを切り出して、そこに置く。レースの絵の場所と自分のカモの場所の記録がある録画だけ）。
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
  badgePx?: number;
  slow?: number;
  follow?: boolean;
  se?: readonly Cue[];
}

/**
 * 1本のショート。id は Remotion の動画の名前と、材料を置く video/public の中のフォルダ。
 * top は録画のこれより上（CSS）を切り出さない高さ（前の録画は、ほかの動画の字幕が焼きこまれている。D346）。end は終わりの札の字。
 * endSec は終わりの札の秒（ないときは END_SEC。S4 は短くして、最初の場面へつながるように。D366）。
 */
export interface Short {
  id: string;
  scenes: readonly Scene[];
  top: number;
  end: string;
  endSec?: number;
}

/** 場面の、録画の1秒あたりのコマ（ゆっくり見せる場面は多く選ぶ）。 */
export const sourceFps = (scene: Scene): number => FPS * (scene.slow ?? 1);
/** 場面のコマの数（出す長さ）。 */
export const framesOf = (scene: Scene): number => Math.round(scene.sec * FPS);
/** 場面のために録画から選ぶコマの数（止める場面は1枚）。 */
export const sourceFrames = (scene: Scene): number => (scene.freeze ? 1 : framesOf(scene));
/** 終わりの札の秒。 */
export const endSecOf = (short: Short): number => short.endSec ?? END_SEC;
/** 終わりの札のコマの数（ショート全体の長さと、終わりの札の始まりで同じ数を使う）。 */
export const endFrames = (short: Short): number => Math.round(endSecOf(short) * FPS);
/** ショート全体のコマの数（場面と終わりの札）。 */
export const totalFrames = (short: Short): number => short.scenes.reduce((sum, scene) => sum + framesOf(scene), 0) + endFrames(short);
