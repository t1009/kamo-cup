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

/** 場面の進め方（taps を渡すと、そこをタップして自分の速さで進められる）。 */
interface Play {
  steps: readonly Step[];
  /** 次へのボタンを押したとき。 */
  done: () => void;
  /** とばすを押したとき（残りを出す前に呼ぶ）。 */
  quiet: () => void;
  /** ここをタップすると、待たずに次を出す（なくてもよい。D460）。 */
  taps?: readonly HTMLElement[];
  /** 最後の場面のあと、次へのボタンを出すまで（ミリ秒。なければ、答え合わせの1行と同じ）。 */
  last?: number;
}

/** 場面を始める。返すのは、止める関数（画面を離れたとき）。 */
export function playSteps(root: HTMLElement, { steps, done, quiet, taps = [], last = ENDING_MS.answer }: Play): () => void {
  const find: Find = (selector) => root.querySelector<HTMLElement>(selector)!;
  const skip = find('[data-end-skip]');
  const all: Step[] = [
    ...steps,
    [
      last,
      () => {
        const next = find('[data-end-next]');
        next.hidden = false;
        // キーボードで「とばす」を押した人が、つづけて次へ進めるように
        if (document.activeElement === skip) next.focus();
        skip.remove();
      },
    ],
  ];
  let at = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** 次を1つ出して、その次を待つ。 */
  const run = (): void => {
    clearTimeout(timer);
    all[at]?.[1]();
    at++;
    wait();
  };
  const wait = (): void => {
    const step = all[at];
    if (step) timer = setTimeout(run, step[0]);
  };
  wait();
  for (const tap of taps) tap.addEventListener('click', run);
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
