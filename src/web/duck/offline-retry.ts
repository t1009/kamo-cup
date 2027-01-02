/**
 * つながっていない画面から、つながったら自動で戻る（D380）。
 * 開いたときのサーバーの返事が ME_TIMEOUT_MS を過ぎると「つながっていません」の画面になる。前は再読み込みを押すまでそのままだった（返事の遅い回線や重い端末で止まり、e2e もときどきここで止まっていた）。
 * その画面のあいだ、間を少しずつ延ばしながらサーバーに聞きなおし（見えていないタブでは聞かない）、返事が来たら開き直す。
 * 開き直した1回だけは返事を長めに待つ（同じ遅さで、また「つながっていません」に戻らないように）。その印を端末に覚えられないときは、自動では開き直さない（開き直しがくり返さないように）。
 */
import { forget, recall, remember } from './store.ts';
import { FETCH_TIMEOUT_MS, ME_TIMEOUT_MS, OFFLINE_RETRY_MAX_MS, OFFLINE_RETRY_MS } from './timing.ts';

/** 「次に開いたときは、返事を長めに待つ」の印（端末に覚える）。 */
const WAIT_LONG_KEY = 'kamo_me_wait_long';
/** サーバーが返す「あなた」の鍵の形（16けたの16進。boot と聞きなおしで同じ確かめをする）。 */
export const ME_KEY_RE = /^[0-9a-f]{16}$/;
/** ふつうに開いた場所（トップと /duck.html）。シェアのリンクなどの着地ページは入らない。 */
export const HOME_PATH_RE = /^\/(duck\.html)?$/;

/** 聞きなおしの流れが動いているか（画面を出しなおしても1本だけ）。 */
let retrying = false;

/** 開いたときに、サーバーの「あなた」の返事を待つ時間（ミリ秒）を取り出す。つながっていない画面から戻って開き直したときだけ長め（印はここで消す）。 */
export function takeMeTimeout(): number {
  const long = recall(WAIT_LONG_KEY) === '1';
  forget(WAIT_LONG_KEY);
  return long ? FETCH_TIMEOUT_MS : ME_TIMEOUT_MS;
}

/** つながっていない画面（root の中の [data-offline]）のあいだ、サーバーに聞きなおし、返事が来たら開き直す。再読み込みのボタンもつなぐ。 */
export function waitServerBack(root: HTMLElement): void {
  root.querySelector('[data-reload]')?.addEventListener('click', () => location.reload(), { once: true });
  if (retrying) return;
  retrying = true;
  void retryUntilBack(root).finally(() => (retrying = false));
}

/** ms だけたつか、端末がつながった知らせのどちらか早いほうまで待つ。見えていないタブでは、見えるようになるまで待ち続ける。 */
function pause(ms: number): Promise<void> {
  return new Promise((done) => {
    let timer = setTimeout(finish, ms);
    globalThis.addEventListener('online', finish);
    document.addEventListener('visibilitychange', onShow);
    /** タブが見えるようになったら、すぐ聞きなおす。 */
    function onShow(): void {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      timer = setTimeout(finish, 0);
    }
    /** 待ち終わる（見えていないあいだは終わらない。ほかの待ちは片づける）。 */
    function finish(): void {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      globalThis.removeEventListener('online', finish);
      document.removeEventListener('visibilitychange', onShow);
      done();
    }
  });
}

/**
 * サーバーが「あなた」を返したか（boot と同じく、鍵の形まで確かめる。中継の機械の返す別の中身では戻らない）。
 * 今日のカモも読めるかを見る（D463。「あなた」だけ読めて今日のカモが読めないとき、開き直しては「つながっていません」に戻るのをくり返さないように）。
 */
async function serverBack(): Promise<boolean> {
  try {
    const response = await fetch('/api/kamo/me', { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) return false;
    const me: unknown = await response.json();
    const key = typeof me === 'object' && me !== null && 'key' in me ? me.key : null;
    if (typeof key !== 'string' || !ME_KEY_RE.test(key)) return false;
    const today = await fetch('/api/kamo/season', { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), credentials: 'same-origin', cache: 'no-store' });
    return today.ok;
  } catch {
    return false;
  }
}

/** つながっていない画面が出ているあいだ、間を延ばしながら聞きなおす。返事が来たら、印をつけて開き直す（印を覚えられない端末では開き直さない）。 */
async function retryUntilBack(root: HTMLElement): Promise<void> {
  const offline = () => !!root.querySelector('[data-offline]');
  let wait = OFFLINE_RETRY_MS;
  while (offline()) {
    await pause(wait);
    wait = Math.min(wait * 2, OFFLINE_RETRY_MAX_MS);
    if (!offline() || !(await serverBack()) || !offline()) continue;
    remember(WAIT_LONG_KEY, '1');
    if (recall(WAIT_LONG_KEY) === '1') location.reload();
    return;
  }
}
