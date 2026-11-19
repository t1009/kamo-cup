/**
 * 広告の差し込み口（R13）。おかわり（練習）の卵を割る前と、シーズンの1戦の取り戻し・前倒しの前に使う（D106）。
 * 今週の卵の毎日の1戦には広告を出さない。広告で強くなることはない（AGENTS.md の課金の制約）。
 * 取り戻しは「休んだ日の1戦を走れる」だけで、走る数（7戦）は広告を見ない人と同じ（持ち主の判断）。
 *
 * いまは広告の会社と契約していないので、"placeholder" では「ここに広告が入る」枠を5秒見せるだけ。
 * 契約したら、showRewardedAd の中身を、その会社の動画広告（見終わったら報酬）の呼び出しに置きかえる。
 * どの形にするかはサーバーの環境変数 KAMO_AD（off / placeholder）で決め、/api/kamo/me で画面に届く。
 */

export type AdMode = 'off' | 'placeholder';

/** サーバーから届いた値を広告の出し方にする（知らない値なら広告を出さない）。 */
export function parseAdMode(x: unknown): AdMode {
  return x === 'placeholder' ? 'placeholder' : 'off';
}

/** 広告の枠を待つ秒数（仮）。 */
export const AD_SECONDS = 5;
/** 広告の残り秒数を1つ減らす間隔（ミリ秒。1秒）。 */
const TICK_MS = 1000;

/**
 * 動画広告を見せて、見終わったら onDone を呼ぶ。
 * @param host 広告を入れる要素
 * @param label 枠に出す文（画面の言葉に訳したもの）
 */
export function showRewardedAd(
  host: HTMLElement,
  onTick: (left: number) => void,
  onDone: () => void,
  label = '広告の枠<br><span class="small">（公開のときは、ここに動画広告が入ります）</span>',
): () => void {
  host.innerHTML = `<div class="ad-box dot">${label}</div>`;
  let left = AD_SECONDS;
  onTick(left);
  const timer = window.setInterval(() => {
    left--;
    onTick(left);
    if (left <= 0) {
      window.clearInterval(timer);
      onDone();
    }
  }, TICK_MS);
  return () => window.clearInterval(timer);
}
