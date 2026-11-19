/**
 * 動く引退カード（アニメーション GIF。D104）。カモが跳ね、紙ふぶき・雪が落ち、星がまたたく。
 * パレットの16色そのままで、1コマずつ同じカードを描いて GIF にする（外部の道具はいらない）。
 * SNS のリンクの絵（OGP）は動かせないので、動くのは画面のカードと、共有・保存するファイル。
 */
import { encodeGif, type GifFrame } from './gif.ts';
import { PALETTE_KEYS } from './raster.ts';
import { CARD_ANIM_FRAMES, renderKamoCard, renderKamoCardTall, type KamoCardData } from './kamo-card.ts';

/** 1コマの長さ（1/100秒）。 */
const DELAY = 12;

/**
 * 動くカードを作る。
 * @param colors パレット（色の名前 → #rrggbb）
 * @param tall 縦長（1080×1920）にする
 */
export function kamoCardGif(d: KamoCardData, colors: Record<string, string>, tall = false): Uint8Array<ArrayBuffer> {
  const frames: GifFrame[] = [];
  let w = 0;
  let h = 0;
  for (let f = 0; f < CARD_ANIM_FRAMES; f++) {
    const r = tall ? renderKamoCardTall(d, f) : renderKamoCard(d, f);
    w = r.w;
    h = r.h;
    frames.push({ indices: r.data, delay: DELAY });
  }
  return new Uint8Array(
    encodeGif(
      w,
      h,
      PALETTE_KEYS.map((k) => colors[k] ?? '#000000'),
      frames,
    ),
  );
}
