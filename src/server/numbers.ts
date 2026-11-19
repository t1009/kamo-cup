/**
 * サーバーのいくつものファイルで使う、ゲームの決まった数をまとめる（ほかのファイルを読まない末端のモジュール）。
 */

/** 上位として見せる着順の数（1〜3着。表彰台） */
export const PODIUM_PLACES = 3;
/** 合言葉・部屋・挑戦状の短いコードの字数（でたらめなバイト数と同じ） */
export const SHORT_CODE_LEN = 6;
/** 割合を千分率にする倍率 */
export const PERMILLE = 1000;
/** 千分率から、小数第1位までのパーセントにするときに割る数 */
export const PERMILLE_PER_PERCENT = 10;
/** 小数第1位で丸めるための倍率 */
export const ONE_DECIMAL = 10;
/** 埋めのカモの調子の乱数の真ん中（0〜1 の乱数から引く） */
export const FILL_COND_CENTER = 0.5;
/** 埋めのカモの調子のぶれの幅（-0.05〜+0.05 になる） */
export const FILL_COND_RANGE = 0.1;
/** 見回りがこれより長く止まっていたら、止まったものとしてやり直す時間（分） */
export const STALE_MINUTES = 2;
