/**
 * 画面に一度でもさわったか（D391）。
 * 来た元の分からない人のほとんどが卵を割らずに帰るので、自動の見回りか人かを見分ける。どこをさわったかは残さない。
 */

/**
 * 人が画面を動かしたときに起きる出来事（押した・動かした・ホイール・キー）。click は、読み上げなどの補助の道具が click だけを起こすことがあるため。
 * scroll は、プログラムが動かしても起きるので使わない。
 */
const TOUCH_EVENTS = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'click'] as const;

/** 出来事を聞くところ（画面では globalThis）。 */
export interface TouchTarget {
  addEventListener: (type: string, run: (event: { isTrusted: boolean }) => void, options: { passive: boolean; signal: AbortSignal }) => void;
}

/** いまの見張り（聞き直すときに、前のものをやめる）。 */
let watching: AbortController | undefined;

/** 人がはじめてさわるのを待つ（プログラムが作った出来事は数えない）。前の見張りがあれば、やめてから聞きはじめる。 */
export function firstTouch(target: TouchTarget): Promise<void> {
  watching?.abort();
  const mine = new AbortController();
  watching = mine;
  return new Promise((resolve) => {
    const run = (event: { isTrusted: boolean }): void => {
      if (!event.isTrusted) return;
      mine.abort();
      resolve();
    };
    for (const type of TOUCH_EVENTS) target.addEventListener(type, run, { passive: true, signal: mine.signal });
  });
}

/** さわって、しかも先に送ったもの（開いた・来た元）が終わってから send を呼ぶ（先に届くと、来た元ごとに数えられない）。 */
export async function afterTouch(touched: Promise<void>, sent: readonly Promise<void>[], send: () => void): Promise<void> {
  await Promise.all([touched, ...sent]);
  send();
}
