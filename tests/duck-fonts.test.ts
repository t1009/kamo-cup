/**
 * フォントを、最初の画面を出したあとに読み込むテスト（D382）。
 * フォントの CSS（約 87KB）と字のファイルが、ゲームの本体と回線を取り合い、はじめての人の卵の画面を遅らせていた。
 */
import { describe, expect, it } from 'vitest';
import { FONT_CSS_URL, loadFontsOnce, type FontHost } from '../src/web/duck/fonts.ts';

/** 足された link を覚えるだけの、にせの document。 */
function fakeDocument(): FontHost & { links: { rel: string; href: string }[] } {
  const links: { rel: string; href: string }[] = [];
  return {
    links,
    createElement: () => ({ rel: '', href: '' }),
    head: { append: (element: { rel: string; href: string }) => links.push(element) },
  };
}

describe('フォントをあとで読み込む（D382）', () => {
  it('はじめて呼ぶと、フォントの CSS の link を head に1つ足す', () => {
    const host = fakeDocument();
    loadFontsOnce(host);
    expect(host.links).toEqual([{ rel: 'stylesheet', href: FONT_CSS_URL }]);
  });

  it('何度呼んでも、足すのは1回だけ（画面を出すたびに呼ぶため）', () => {
    const host = fakeDocument();
    loadFontsOnce(host);
    loadFontsOnce(host);
    loadFontsOnce(host);
    expect(host.links).toHaveLength(1);
  });

  it('CSS は DotGothic16 と Zen Kaku Gothic New（500・700）を、待たずに端末の字で出す形（display=swap）で読む', () => {
    const url = new URL(FONT_CSS_URL);
    expect(url.searchParams.getAll('family')).toEqual(['DotGothic16', 'Zen Kaku Gothic New:wght@500;700']);
    expect(url.searchParams.get('display')).toBe('swap');
  });
});
