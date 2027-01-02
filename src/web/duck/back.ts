/**
 * スマホの「戻る」でゲームの外に出ないようにする（D345）。
 * 画面を切りかえても履歴に残していなかったので、出走前・結果・お店などで「戻る」（Android の戻るボタン・iPhone の端からなぞる・ブラウザの ←）を押すと、
 * ゲームの外（来る前のページ）に出ていた。
 * 履歴に受け皿を1つだけ足し、「戻る」で受け皿から出たら、ゲームの中で1つ戻る:
 * 開いているシートを閉じる → レース中は結果へ → ほかの画面は今日のカモの画面へ → 今日のカモ（卵）の画面と、シェアのリンクから来た着地の画面からは、ふつうに外へ。
 */

/** 受け皿の履歴につける印。 */
const GUARD = { kamoBack: true } as const;

/** シェアのリンクから来た着地の画面のアドレス（引退カード /k/・的中カード /h/・挑戦状 /c/。ゲームに入ると /duck.html に書きかえる）。 */
const LANDING = /^\/[chk]\//;

/** 着地の画面から、もうゲームに入ったか。 */
let entered = false;

/** 「戻る」で、どうするか。 */
type BackMove = 'sheet' | 'race' | 'home' | 'leave';

/** 受け皿の履歴か（history.state は外から来る値なので、形を確かめる）。 */
function isGuard(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'kamoBack' in state && state.kamoBack === true;
}

/** いまの画面で「戻る」を押したときの動き。 */
function backMove(): BackMove {
  if (document.querySelector('dialog.sheet[open]')) return 'sheet';
  if (document.querySelector('[data-skip]')) return 'race';
  if (document.querySelector('.season-box, [data-egg]') || (!entered && LANDING.test(location.pathname))) return 'leave';
  return 'home';
}

/** 着地の画面のアドレスのまま、遊びはじめた（挑戦状を受けるために卵を割るとき。開き直すと、挑戦状にもどれる。D464）。 */
export function startPlaying(): void {
  entered = true;
}

/**
 * シェアのリンクの着地の画面から、ゲームに入った（D464）。アドレスを /duck.html に書きかえる。
 * 「戻る」を押した先の履歴には、着地の画面のアドレスが残っている（受け皿を足すまえの分）。アドレスだけで見分けると、遊んでいる途中でもゲームの外に出ていたので、入ったことを覚えておく。
 */
export function enterGame(): void {
  startPlaying();
  if (LANDING.test(location.pathname)) history.replaceState(history.state, '', '/duck.html');
}

/** 受け皿を足す（もう受け皿の上にいれば足さない）。 */
function pushGuard(): void {
  if (!isGuard(history.state)) history.pushState(GUARD, '');
}

/**
 * 「戻る」の受け皿を用意する。goHome は今日のカモの画面を、サーバーの記録から作りなおして出す（main.ts の goHome。結果の画面で戻っても、走ったあとのカモになる）。
 * 受け皿は、はじめて押したとき（click。タッチの pointerdown は、まだ操作の合図にならない）に足す。操作なしに足した履歴は、Chrome が「戻る」で飛ばすため。
 * ゲームの中でアドレスを書きかえるところ（history.replaceState）は、受け皿の印（history.state）を残す。
 */
export function initBackGuard(goHome: () => void): void {
  document.addEventListener('click', pushGuard, { capture: true });
  document.addEventListener('keydown', pushGuard, { capture: true });
  globalThis.addEventListener('popstate', (event) => {
    // 「進む」で受け皿にもどったときは、何もしない
    if (isGuard(event.state)) return;
    // 受け皿を足すまえの履歴に残っている、着地の画面のアドレスも書きかえる
    if (entered) enterGame();
    const move = backMove();
    if (move === 'leave') {
      history.back();
      return;
    }
    if (move === 'sheet') for (const sheet of document.querySelectorAll<HTMLDialogElement>('dialog.sheet[open]')) sheet.close();
    else if (move === 'race') document.querySelector<HTMLButtonElement>('[data-skip]')?.click();
    else goHome();
    // ゲームの中で戻ったら、次の「戻る」のために受け皿を足しなおす
    pushGuard();
  });
}
