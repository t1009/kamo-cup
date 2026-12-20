/**
 * ゲームの入口の HTML（src/web/duck.html）のテスト（D382）。
 * AdSense の審査は「有用性の低いコンテンツ」で通っておらず（2026-12-13）、ゲームの中に広告の枠もないので、
 * 広告の読み込み（約 230KB）がはじめての人の卵を遅らせるだけだった。読み込みはやめ、サイトの持ち主の確かめは meta で残す。
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../src/web/duck.html', import.meta.url), 'utf8');
/** サイト運営者 ID（公開の番号。ads.txt と同じ）。 */
const PUB_ID = 'ca-pub-5119849754018108';

describe('ゲームの入口の HTML（D382）', () => {
  it('AdSense の広告の読み込みはしない（卵が出るまでの回線を取り合わない）', () => {
    expect(html).not.toContain('adsbygoogle.js');
    expect(html).not.toContain('googlesyndication.com');
  });

  it('AdSense のサイトの持ち主の確かめは meta で残す（再審査のとき用）', () => {
    expect(html).toContain(`<meta name="google-adsense-account" content="${PUB_ID}" />`);
  });
});

describe('フォントは HTML で読まない（D382）', () => {
  it('head にフォントの CSS の link がない（最初の画面を出したあとに fonts.ts が足す）', () => {
    expect(html).not.toContain('fonts.googleapis.com/css2');
  });
});

describe('読み込み中の画面に、何のゲームかを文章で書く（D383）', () => {
  /** 画面を描く前の #app の中身（JavaScript を動かさない読み手にも見える）。 */
  const boot = /<div id="app">([\s\S]*?)<script/.exec(html)?.[1] ?? '';

  it('ゲームの名前・遊び方の流れ・隠れた得意と性格・お金がかからないことを書く', () => {
    expect(boot).toContain('KAMO CUP');
    expect(boot).toContain('ドット絵のカモを育てて走らせる');
    expect(boot).toContain('毎日0時');
    expect(boot).toContain('G1');
    expect(boot).toContain('性格');
    expect(boot).toContain('無料');
    expect(boot).toContain('ひらいています');
  });

  it('遊び方のページへのリンクがあり、予想レースは書かない（D349）', () => {
    expect(boot).toContain('href="/guide"');
    expect(boot).not.toContain('予想');
  });
});
