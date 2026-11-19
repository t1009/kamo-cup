/**
 * 16進や base64 の文字列をあつかうときの決まった数をまとめる。
 */

/** 16進の基数 */
export const HEX_RADIX = 16;
/** 1バイトを16進で書いたときの字数 */
export const HEX_BYTE_LEN = 2;
/** ハッシュの頭から 32 ビットの種を取るときの16進の字数 */
export const SEED_HEX_LEN = 8;
/** base64 の文字の区切り（この字数ごとに = で埋める） */
export const BASE64_BLOCK = 4;
