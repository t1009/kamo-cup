/**
 * 1つずつ出していく場面（お別れ・答え合わせ）の進め方（D459。ending-view.ts から分けた）。
 * 下の「とばす」で、いつでも最後まで。最後まで出たら、同じ場所のボタンが、次の画面へのボタンになる。
 */
import { t as tr } from './i18n.ts';
import { ENDING_MS } from './timing.ts';

/** 待ち時間（ミリ秒）と、そのあとに出すもの。 */
export type Step = [number, () => void];
/** 画面の中の、しるしのついた欄を探す。 */
export type Find = (selector: string) => HTMLElement;

/** 下のボタン（HTML）。label は、最後まで出たあとのボタンの言葉。 */
export const stepsDock = (label: string): string =>
  `<div class="go-dock"><button class="btn dot end-skip" data-end-skip>${tr('とばす')}</button><button class="go dot" data-end-next hidden>${label}</button></div>`;

/** 場面の進め方。 */
interface Play {
  steps: readonly Step[];
  /** 最後まで出たとき（なくてもよい）。 */
  end?: () => void;
  /** 次へのボタンを押したとき。 */
  done: () => void;
  /** とばすを押したとき（残りを出す前に呼ぶ）。 */
  quiet: () => void;
}

/** 場面を始める。返すのは、止める関数（画面を離れたとき）。 */
export function playSteps(root: HTMLElement, { steps, end, done, quiet }: Play): () => void {
  const find: Find = (selector) => root.querySelector<HTMLElement>(selector)!;
  const skip = find('[data-end-skip]');
  const all: Step[] = [
    ...steps,
    [
      ENDING_MS.answer,
      () => {
        const next = find('[data-end-next]');
        next.hidden = false;
        // キーボードで「とばす」を押した人が、つづけて次へ進めるように
        if (document.activeElement === skip) next.focus();
        skip.remove();
        end?.();
      },
    ],
  ];
  let at = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const next = (): void => {
    const step = all[at];
    if (!step) return;
    timer = setTimeout(() => {
      step[1]();
      at++;
      next();
    }, step[0]);
  };
  next();
  skip.addEventListener('click', () => {
    clearTimeout(timer);
    quiet();
    for (; at < all.length; at++) all[at]![1]();
  });
  find('[data-end-next]').addEventListener('click', done, { once: true });
  return () => {
    clearTimeout(timer);
  };
}
