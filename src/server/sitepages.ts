/**
 * 読みもののページを、それぞれの URL で返す（D312。AdSense の審査と検索のため）。
 * 遊び方・配信の決まり・利用規約・プライバシーの文は、ゲームの中の小窓と同じもの（src/web/duck/pages.ts の1か所）を使う。
 * 運営者情報とお問い合わせ（/about）と、ページの一覧（/sitemap.xml）もここで作る。運営者と問い合わせ先は環境変数から。
 */
import { PALETTES } from '../generated/art.ts';
import { LIFE_PATH } from '../core/lifelink.ts';
import { PAGE_PATH, PAGE_TITLE, pageHtml, type PageKind } from '../web/duck/pages.ts';

/** URL で開けるページの種類（ゲームの中の4つと、運営者情報）。 */
export type SitePage = PageKind | 'about';

/** ページの URL（ゲームの中の「遊び方」は /guide）。並びはページの下の案内の順。 */
export const SITE_PATH: Record<SitePage, string> = { ...PAGE_PATH, about: '/about' };

/** リンクを貼ると出る、サイトのカード（1200×630）の住所。絵を変えたら v を上げる（SNS が前の絵を覚えているので、住所を変えて取りなおしてもらう。D438）。 */
export const SITE_CARD_PATH = '/kamo-cup-og.png?v=2';

/** 運営者情報のページの見出し。 */
const ABOUT_TITLE = '運営者情報';

/** ページの説明（検索結果に出る文）。 */
const SITE_DESC: Record<SitePage, string> = {
  how: 'KAMO CUP の遊び方。卵をタップして名前をつけたら出走。クラスの上がり方・引退・読み当てとコツ。',
  stream: 'KAMO CUP は、申し込みなしで配信・動画にしてかまいません。収益化もOK。配信や動画のきまり。',
  terms: 'KAMO CUP の利用規約。pt は無料で配るもので、売り買い・換金はできません。',
  privacy: 'KAMO CUP のプライバシーポリシー。集める情報・広告とクッキー・記録の消し方。',
  about: 'KAMO CUP の運営者情報とお問い合わせ先。ドット絵のカモを育てて走らせる、無料のブラウザゲーム。',
};

/** HTML に埋めこめるよう、&・<・>・" を文字参照に置きかえる。 */
function esc(s: string): string {
  return s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
}

/** ページの見出し。 */
function titleOf(kind: SitePage): string {
  return kind === 'about' ? ABOUT_TITLE : PAGE_TITLE[kind];
}

/** 運営者情報のページの本文。operator・contact は esc 済み。 */
function aboutHtml(operator: string, contact: string): string {
  const rows: [string, string][] = [
    ['サービス名', 'KAMO CUP（カモカップ）'],
    ['内容', 'ドット絵のカモを育てて、レースに出すブラウザゲーム。毎日0時に新しい卵が届き、その日のうちに未勝利から G1 をめざします。'],
    ['料金', '無料。お金を賭ける要素・ガチャ・ポイントの販売はありません。pt はゲームの中で無料で配るもので、売り買い・換金はできません。'],
    ['登録', 'いりません（ほかの端末でも遊ぶときだけ、Google・LINE・X とつなげられます）'],
    ['運営者', operator],
    ['お問い合わせ', contact],
  ];
  return `
    <p>KAMO CUP は、個人で作って運営しているゲームです。</p>
    <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>
    <h2>お問い合わせ</h2>
    <p>不具合・ご意見・記録の削除のご依頼・取材や紹介のご相談は、上の問い合わせ先へどうぞ。ゲームの画面の下の「ひとことを送る」からも送れます（返事はできません）。</p>
    <p>記事・紹介のための文と画像は<a href="/press">プレスキット</a>にあります。</p>`;
}

/**
 * 読みもののページの HTML（ゲームの外で開く1ページ。色はゲームと同じパレット）。
 * @param operator 運営者（環境変数 KAMO_OPERATOR。なければ「準備中」）
 * @param contact 問い合わせ先（環境変数 KAMO_CONTACT。なければ「準備中」）
 * @param today 今日の卵の日付（遊び方のわざの文を、決まりの版に合わせる。D373）
 */
export function sitePageHtml(kind: SitePage, origin: string, operator: string, contact: string, today?: string): string {
  const colors = PALETTES.jikkyo!.colors;
  const vars = Object.entries(colors)
    .map(([k, v]) => `--${k}:${v}`)
    .join(';');
  const who = esc(operator || '準備中');
  const ask = esc(contact || '準備中');
  const body = kind === 'about' ? aboutHtml(who, ask) : pageHtml(kind, who, ask, false, today);
  const title = titleOf(kind);
  const url = `${origin}${SITE_PATH[kind]}`;
  const nav = (Object.keys(SITE_PATH) as SitePage[]).map((k) => (k === kind ? `<b>${titleOf(k)}</b>` : `<a href="${SITE_PATH[k]}">${titleOf(k)}</a>`)).join('');
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}｜KAMO CUP カモカップ</title>
<meta name="description" content="${esc(SITE_DESC[kind])}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:title" content="${title}｜KAMO CUP"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(origin)}${SITE_CARD_PATH}">
<link rel="icon" href="/kamo-favicon.svg" type="image/svg+xml">
<style>
:root{${vars}}
*{box-sizing:border-box}
body{margin:0;background:var(--ink);color:var(--white);font-family:'Zen Kaku Gothic New',system-ui,sans-serif;font-size:15px;line-height:1.7;word-break:auto-phrase}
main{max-width:760px;margin:0 auto;padding:16px 16px 64px;background:var(--night)}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header img{image-rendering:pixelated;display:block}
.play{display:inline-block;padding:8px 14px;background:var(--red);color:var(--white);text-decoration:none;font-weight:700}
h1{margin:16px 0 8px;font-size:22px;color:var(--yellow)}
h2{margin:24px 0 8px;padding-top:10px;font-size:17px;color:var(--cream);border-top:2px dashed var(--stone)}
a{color:var(--yellow)}
.guide{padding-left:1.4em}
.guide li{margin-bottom:6px}
.guide b{color:var(--yellow)}
.how-lead{font-size:16px}
.how-ladder{display:flex;flex-wrap:wrap;gap:6px 14px;list-style:none;padding:0;margin:8px 0}
.how-ladder li{display:inline-flex;flex-direction:column;align-items:center;padding:2px 8px;background:var(--ink);font-size:13px;line-height:1.4}
.how-ladder li small{font-size:11px;color:var(--cream)}
.how-ladder li.cup{background:var(--yellow);color:var(--ink)}
details{margin:8px 0;background:var(--ink);padding:6px 10px}
summary{cursor:pointer;color:var(--cream)}
.small{font-size:13px}
.muted{color:var(--stone)}
table{border-collapse:collapse;width:100%}
th,td{padding:6px 8px;border-top:2px solid var(--dusk);vertical-align:top;text-align:left}
th{color:var(--stone);white-space:nowrap;font-weight:400;width:7em}
nav{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:32px;padding-top:12px;border-top:4px solid var(--dusk);font-size:14px}
nav b{color:var(--cream)}
/* いちばん狭いスマホ（320px）でも、ロゴ（312px。ドット絵なので縮めない）が収まるように */
@media (width < 344px){main{padding-inline:4px}}
</style></head>
<body><main>
<header><a href="/"><img src="/kamo-cup-title.png" width="312" height="142" alt="KAMO CUP カモカップ"></a><a class="play" href="/">KAMO CUP で遊ぶ</a></header>
<h1>${title}</h1>
${body}
<nav>${nav}<a href="${LIFE_PATH}">競走ガモに生まれたら</a><a href="/press">プレスキット</a><a href="/">ゲームへ</a></nav>
</main></body></html>`;
}

/** 検索の巡回に知らせるページの一覧（/sitemap.xml）。 */
export function sitemapXml(origin: string): string {
  const paths = ['/', ...Object.values(SITE_PATH), LIFE_PATH, '/press'];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `<url><loc>${esc(origin)}${p}</loc></url>`).join('\n')}
</urlset>
`;
}
