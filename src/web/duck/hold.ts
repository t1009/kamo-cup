/**
 * 次の画面を待つあいだの、押し止め（D463）。
 * 海外や電波の悪いところでは、サーバーの返事に何秒もかかる。そのあいだ画面が変わらないので続けて押され、出走の知らせを二重に送ったり、
 * 「出走！」のあとに遅れて届いた返事でホームに戻ったりしていた。
 * 待つあいだは画面（#app）を押せなくし（inert）、押したボタンを「準備中…」にする。次の画面が出たら（main.ts の mount）終わる。
 * 返事がないときは、通信の時間切れ（FETCH_TIMEOUT_MS）で知らせの画面に進むので、止まったままにはならない。
 */
import { HOLD_LABEL_MS } from './timing.ts';

/** 画面の押し止め。 */
interface ScreenHold {
  /** 待ちはじめる（もう待っていれば、何もしない）。「準備中…」にするのは、押した知らせの中で（await をはさまずに）呼んだときだけ。 */
  begin(): void;
  /** 待ち終わる（次の画面を出したあと・うまくいかず、いまの画面のまま）。いまの画面のままなら、選んでいたところ（フォーカス）も戻す。 */
  end(): void;
  /** 待っているあいだか。 */
  waiting(): boolean;
}

/** ボタンの字を、中の絵ごと「準備中…」に置きかえる（ボタンの大きさは変えない）。返す関数で、もとにもどす。 */
function relabel(button: HTMLElement, label: string): () => void {
  const before = [...button.childNodes];
  const { minWidth, minHeight } = button.style;
  const { width, height } = button.getBoundingClientRect();
  button.style.minWidth = `${String(width)}px`;
  button.style.minHeight = `${String(height)}px`;
  button.replaceChildren(label);
  return () => {
    button.replaceChildren(...before);
    button.style.minWidth = minWidth;
    button.style.minHeight = minHeight;
  };
}

/** 読み上げ用の知らせの場所（画面には見えない。#app の中は、待つあいだ読み上げられないので、外に置く）。 */
function statusLine(): HTMLElement {
  const line = document.createElement('div');
  line.setAttribute('role', 'status');
  line.className = 'read-only';
  document.body.append(line);
  return line;
}

/** 押し止めを用意する。label は「準備中…」の字（ロゴのような絵だけのボタンは、字にしない）。 */
export function screenHold(app: HTMLElement, label: string): ScreenHold {
  const status = statusLine();
  let pressed: HTMLElement | null = null;
  let focused: Element | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let restore: (() => void) | null = null;
  // いま押されたボタンを覚える（あとから始まった待ちで、前に押したボタンの字を変えないよう、押した知らせが終わったら忘れる）
  document.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      pressed = event.target.closest<HTMLElement>('.go, .btn, button.link');
      globalThis.setTimeout(() => {
        pressed = null;
      });
    },
    { capture: true },
  );
  return {
    begin: () => {
      if (app.inert) return;
      const button = pressed;
      focused = document.activeElement;
      app.inert = true;
      timer = globalThis.setTimeout(() => {
        status.textContent = label;
        if (button && app.contains(button)) restore = relabel(button, label);
      }, HOLD_LABEL_MS);
    },
    end: () => {
      if (!app.inert) return;
      globalThis.clearTimeout(timer);
      restore?.();
      restore = null;
      status.textContent = '';
      app.inert = false;
      if (focused instanceof HTMLElement && app.contains(focused)) focused.focus({ preventScroll: true });
      focused = null;
    },
    waiting: () => app.inert,
  };
}
