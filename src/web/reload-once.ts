/**
 * 画面のファイル（/assets/ の JavaScript と CSS）が見つからなかったら、1回だけ自動で開き直す（D436）。
 * デプロイの直後は、ひとつ前の HTML が、もうないファイルを読みに行って、読み込み中の画面のまま止まることがあった（本番の5回に2回）。
 * 画面の本体が読めないときに動くものなので、HTML の head にじかに書きこむ（scripts/boot-html.ts が組み立てのときに入れる）。ほかのファイルは読み込まない。
 */

/** 開き直した時刻を覚えるしまい場所（タブごと）。 */
const KEY = 'kamo_reloaded_at';
/** 開き直してすぐは、もう開き直さない（ミリ秒。直らないときに、くり返さない）。 */
const AGAIN_MS = 60_000;
/** 開き直すまでの待ち（ミリ秒。新しいファイルが行きわたるのを、少し待つ）。 */
const WAIT_MS = 1000;

/** はじめの読み込みで使う、画面のファイルか（入口の JavaScript と、head の CSS。ほかのサイトの字や、あとから読むものは入れない）。 */
function isScreenFile(target: EventTarget | null): boolean {
  if (target instanceof HTMLScriptElement) return target.src.startsWith(`${location.origin}/assets/`);
  return (
    target instanceof HTMLLinkElement &&
    target.rel === 'stylesheet' &&
    document.readyState !== 'complete' &&
    target.href.startsWith(`${location.origin}/assets/`)
  );
}

/** いま開き直してよければ、開き直したことを覚えて true（つながらないとき・開き直したばかりのとき・覚えられない端末では false）。 */
function mayReload(): boolean {
  if (!navigator.onLine) return false;
  try {
    const now = Date.now();
    if (now - Number(sessionStorage.getItem(KEY)) < AGAIN_MS) return false;
    sessionStorage.setItem(KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

// 読み込みの失敗は上に伝わらない（bubble しない）ので、行きの道（capture）で受ける
addEventListener(
  'error',
  ({ target }) => {
    if (!isScreenFile(target) || !mayReload()) return;
    setTimeout(() => {
      location.reload();
    }, WAIT_MS);
  },
  { capture: true },
);
