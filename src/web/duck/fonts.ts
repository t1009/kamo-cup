/**
 * フォント（DotGothic16・Zen Kaku Gothic New）を、最初の画面を出したあとに読み込む（D382）。
 * HTML の head で読むと、フォントの CSS（約 87KB）と字のファイルがゲームの本体と回線を取り合い、
 * はじめての人の卵の画面が遅い 4G で約1秒遅れていた。あとから足した link は描くのを止めないので、卵はすぐ出て、字はあとでドット風に変わる（display=swap）。
 */

/** フォントの CSS（Google Fonts）。 */
export const FONT_CSS_URL = 'https://fonts.googleapis.com/css2?family=DotGothic16&family=Zen+Kaku+Gothic+New:wght@500;700&display=swap';

/** 足す link（使う属性だけ）。 */
interface LinkLike {
  rel: string;
  href: string;
}

/** link を足す先（document の使うところだけ。テストでにせものを渡せるように）。 */
export interface FontHost<L extends LinkLike = LinkLike> {
  createElement(tag: 'link'): L;
  head: { append(element: L): void };
}

/** もう読み込みを始めた document。 */
const started = new WeakSet<object>();

/** フォントの CSS の link を head に足す（document ごとに1回だけ。画面を出すたびに呼んでよい）。 */
export function loadFontsOnce<L extends LinkLike>(target: FontHost<L>): void {
  if (started.has(target)) return;
  started.add(target);
  const link = target.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_CSS_URL;
  target.head.append(link);
}
