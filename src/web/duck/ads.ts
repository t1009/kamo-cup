/**
 * 区切りの広告（D223。持ち主の「未勝利脱出したら広告で次戦に行く。が一番いい」）。
 * 出すのは、未勝利を脱出したあとの「次のレースへ」だけ（1羽に1回まで）。はじめての1戦目・レースの途中・お祝いの途中には出さない。
 * 広告は報酬ではなく区切り: 見ても見なくても、強さ・pt・順位は変わらない（AGENTS.md の課金の決まり）。
 * いまは広告の会社と契約していないので、数秒の仮の枠（placeholder）。サーバーの KAMO_ADS が off なら出さない。
 */
import { t as tr } from './i18n.ts';
import { AD_PLACEHOLDER_MS, AD_TICK_MS } from './timing.ts';

/** 広告の出し方（サーバーの /api/kamo/me の ads）。 */
export type AdsMode = 'off' | 'placeholder';

/** サーバーから来た値を読む（知らない値は出さない）。 */
export function parseAds(x: unknown): AdsMode {
  return x === 'placeholder' ? 'placeholder' : 'off';
}

/** 未勝利を脱出したところか（区切りの広告を出すところ）。前のクラスが未勝利で、いまは上のクラス（引退ではない）。 */
export function isMaidenEscape(prev: string, now: string): boolean {
  return prev === 'maiden' && now !== 'maiden' && now !== 'retired';
}

/**
 * 区切りの広告を出してから、done を呼ぶ。off なら、すぐ done。
 * 仮の枠は、画面の上に重ねる（下の画面はそのまま）。数秒で消えて done。
 * @param art 仮の枠に描く絵（ひとやすみするカモ。空っぽの点線の枠は壊れて見えたので。D226）
 */
export function adBreak(mode: AdsMode, done: () => void, art = ''): void {
  if (mode === 'off') {
    done();
    return;
  }
  const el = document.createElement('div');
  el.className = 'ad-break';
  el.dataset.adBreak = '';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', tr('広告'));
  let left = Math.ceil(AD_PLACEHOLDER_MS / AD_TICK_MS);
  const draw = () => {
    el.innerHTML = `<div class="ad-box"><span class="ad-tag dot">${tr('広告（準備中）')}</span><div class="ad-rest">${art}</div><div class="dot ad-msg">${tr('ひとやすみ…')}</div><div class="small muted" aria-live="polite">${tr('あと {n} 秒で次のレースへ', { n: left })}</div></div>`;
  };
  draw();
  document.body.appendChild(el);
  const tick = window.setInterval(() => {
    left--;
    if (left > 0) {
      draw();
      return;
    }
    window.clearInterval(tick);
    el.remove();
    done();
  }, AD_TICK_MS);
}
