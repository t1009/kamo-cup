/**
 * 広告の差し込み口（R13）。おかわりの卵（2つ目から。順位と pt に入らない）を割る前にだけ使う。
 * 今日の卵（1つ目）には広告を出さない。広告で強くなる・順位が上がることはない（CLAUDE.md の課金の制約）。
 *
 * いまは広告の会社と契約していないので、"placeholder" では「ここに広告が入る」枠を5秒見せるだけ。
 * 契約したら、showRewardedAd の中身を、その会社の動画広告（見終わったら報酬）の呼び出しに置きかえる。
 * どの形にするかはサーバーの環境変数 KAMO_AD（off / placeholder）で決め、/api/kamo/me で画面に届く。
 */

export type AdMode = 'off' | 'placeholder';

export function parseAdMode(x: unknown): AdMode {
  return x === 'placeholder' ? 'placeholder' : 'off';
}

/** 広告の枠を待つ秒数（仮）。 */
export const AD_SECONDS = 5;

/**
 * 動画広告を見せて、見終わったら onDone を呼ぶ。
 * @param host 広告を入れる要素
 */
export function showRewardedAd(host: HTMLElement, onTick: (left: number) => void, onDone: () => void): () => void {
  host.innerHTML = '<div class="ad-box dot">広告の枠<br><span class="small">（公開のときは、ここに動画広告が入ります）</span></div>';
  let left = AD_SECONDS;
  onTick(left);
  const timer = window.setInterval(() => {
    left--;
    onTick(left);
    if (left <= 0) {
      window.clearInterval(timer);
      onDone();
    }
  }, 1000);
  return () => window.clearInterval(timer);
}
