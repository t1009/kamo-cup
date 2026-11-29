/**
 * プレスキット（P6・D181）。記事や紹介を書く人が、少ない手間で使えるように、説明の文・基本の情報・素材を1ページ（/press）にまとめる。
 * 素材の一覧（PRESS_FILES）は、素材を集めるスクリプト（scripts/build-press.ts）とページの両方が使う（1か所で直す）。
 * 文はゲームの中と同じく、お金を賭けないこと・登録がいらないことをはっきり書く。
 */
import { PALETTES } from '../generated/art.ts';

/** 素材の1つ（/press/ の下のファイル名と、ページに出す名前・説明）。 */
export interface PressFile {
  file: string;
  title: string;
  note: string;
  /** 一覧の分け方。 */
  group: 'logo' | 'card' | 'screen' | 'motion';
}

/** 素材の一覧（scripts/build-press.ts がこの名前で src/web/public/press/ に置く）。 */
export const PRESS_FILES: readonly PressFile[] = [
  { file: 'kamo-cup-key-visual.png', title: 'キービジュアル', note: '1200×630。ロゴと走るカモたち', group: 'logo' },
  { file: 'kamo-cup-logo.png', title: 'ロゴ（カタカナの読みつき）', note: '暗い地の上で使うロゴ', group: 'logo' },
  { file: 'kamo-cup-logo-small.png', title: 'ロゴ（小）', note: '見出し用', group: 'logo' },
  { file: 'kamo-cup-icon.png', title: 'アイコン', note: '512×512', group: 'logo' },
  { file: 'card-retire.png', title: '引退カード', note: '育てたカモの結果を「上位〇%」でシェアするカード', group: 'card' },
  { file: 'card-hit.png', title: '的中カード', note: '毎時の予想レースを当てた人の「〇人中△人だけ」', group: 'card' },
  { file: 'card-duel.png', title: '挑戦状カード', note: '友だちに送る挑戦状', group: 'card' },
  { file: 'card-daily.png', title: '毎日の予告カード', note: '公式アカウントの毎朝の投稿', group: 'card' },
  { file: 'screen-egg.png', title: '画面: 今日の卵', note: '毎日0時に新しい卵', group: 'screen' },
  { file: 'screen-paddock.png', title: '画面: 出るレースを選ぶ', note: '調教とエサを選んで出走', group: 'screen' },
  { file: 'screen-race.png', title: '画面: レース', note: '陸・水・空の区間を走るカモ', group: 'screen' },
  { file: 'screen-result.png', title: '画面: 結果とふりかえり', note: '走りから得意を読み当てる', group: 'screen' },
  { file: 'screen-retire.png', title: '画面: 引退', note: '引退カードと読み当て', group: 'screen' },
  { file: 'card-retire.gif', title: '動く引退カード（GIF）', note: '跳ねるカモと紙ふぶき', group: 'motion' },
  { file: 'kamo-cup-teaser-15s.mp4', title: '紹介動画（15秒）', note: '音つき・SNS に貼れる長さ', group: 'motion' },
];

/** まとめてダウンロードする zip の名前。 */
export const PRESS_ZIP = 'kamo-cup-press-kit.zip';

/** 説明の文（30字・100字・400字）。そのまま記事に使ってよい。 */
export const PRESS_TEXT = {
  short: 'お金を賭けない、ドット絵のカモの育成レースゲーム',
  middle:
    '毎日届く卵からカモを育て、その日のうちに G1 をめざすブラウザゲーム。隠れた得意を、走りや手ごたえから読み当てる。最後の1戦は KAMO CUP。登録なし・無料、お金は賭けません。',
  long: [
    '『KAMO CUP（カモカップ）』は、ブラウザで遊べる、ドット絵のカモの育成レースゲームです。毎日0時に新しい卵が届き、かえったカモに名前をつけて、その日のうちに未勝利戦から G1 をめざします。1レースは1分ほどです。',
    'カモには、陸・水・空のどこが得意か、どんな性格かなどの能力がありますが、画面には出ません。調教の手ごたえ、好物への反応、区間ごとの順位、実況のひとことから「読みメモ」に手がかりがたまり、それを読んで調教・エサ・作戦を選びます。',
    'G1 を勝てば、最後の1戦は KAMO CUP。引退すると、戦績と「上位〇%」、そして隠れていた得意と性格がドット絵のカードになり、そのままシェアできます（卵は一羽ずつちがうので、ほかの人のネタばれにはなりません）。',
    '絵はすべて16色のパレットで1ドットずつ描いたものです。お金を賭ける要素・ガチャ・ポイントの販売はなく、登録しなくても遊べます。',
  ].join(''),
  en: "KAMO CUP is a free browser game about raising pixel-art ducks and racing them. A new egg arrives every day at midnight (JST); hatch it, read its hidden strengths from how it runs, and take it from the maiden race to the G1 within the day. Win a G1 and your duck's final race is the KAMO CUP. When it retires, you get a pixel-art card with its record, its rank and the strengths it was hiding. No sign-up and no money involved.",
} as const;

/** HTML に埋めこめるよう、&・<・>・" を文字参照に置きかえる。 */
function esc(s: string): string {
  return s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
}

/**
 * プレスキットのページ（/press）。色はゲームと同じパレット（jikkyo）を CSS の変数にする。
 * @param operator 運営者（環境変数 KAMO_OPERATOR。なければ「準備中」）
 * @param contact 問い合わせ先（環境変数 KAMO_CONTACT。なければ「準備中」）
 */
export function pressHtml(origin: string, operator: string, contact: string): string {
  const colors = PALETTES.jikkyo!.colors;
  const vars = Object.entries(colors)
    .map(([k, v]) => `--${k}:${v}`)
    .join(';');
  const groups: [PressFile['group'], string][] = [
    ['logo', 'ロゴ・キービジュアル'],
    ['card', 'シェアのカード'],
    ['screen', '画面（スマホ）'],
    ['motion', '動く素材'],
  ];
  const fileRow = (f: PressFile) => {
    const img = /\.(png|gif)$/.test(f.file) ? `<img src="/press/${f.file}" alt="${esc(f.title)}" loading="lazy">` : '';
    return `<li>${img}<div><b>${esc(f.title)}</b><span>${esc(f.note)}</span><a href="/press/${f.file}" download>${esc(f.file)}</a></div></li>`;
  };
  const facts: [string, string][] = [
    ['タイトル', 'KAMO CUP（カモカップ）'],
    ['ジャンル', '育成・レース（ブラウザゲーム）'],
    ['遊べるところ', 'スマホ・パソコンのブラウザ（ホーム画面に置けます）'],
    ['料金', '無料。お金を賭ける要素・ガチャはありません'],
    ['言語', '日本語・英語'],
    ['URL', origin],
    ['運営', operator || '準備中'],
    ['問い合わせ', contact || '準備中'],
  ];
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>プレスキット｜KAMO CUP</title>
<meta name="description" content="${esc(PRESS_TEXT.middle)}">
<meta property="og:title" content="プレスキット｜KAMO CUP"><meta property="og:image" content="${esc(origin)}/press/kamo-cup-key-visual.png">
<style>
:root{${vars}}
*{box-sizing:border-box}
body{margin:0;background:var(--ink);color:var(--white);font-family:'Zen Kaku Gothic New',system-ui,sans-serif;font-size:15px;line-height:1.7;word-break:auto-phrase}
main{max-width:760px;margin:0 auto;padding:24px 16px 64px;background:var(--night)}
h1{margin:0;font-size:24px;color:var(--yellow)}
h2{margin:32px 0 8px;font-size:18px;color:var(--cream);border-bottom:4px solid var(--dusk);padding-bottom:4px}
img{max-width:100%;height:auto;display:block}
/* 縮めて見せる絵は、ふつうに縮める（ドット絵を半端に縮めると線が抜ける。原寸はリンク先で） */
.kv{margin:16px 0;box-shadow:0 0 0 4px var(--ink);width:100%}
.txt{background:var(--ink);padding:12px 14px;margin:8px 0}
.txt b{display:block;color:var(--yellow);font-size:13px}
table{border-collapse:collapse;width:100%}
td{padding:6px 8px;border-top:2px solid var(--dusk);vertical-align:top}
td:first-child{color:var(--stone);white-space:nowrap;width:8em}
ul{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
li{background:var(--ink);padding:8px}
li img{width:auto;max-width:100%;max-height:220px;margin:0 auto;object-fit:contain;background:var(--dusk)}
li b{display:block;margin-top:6px}
li span{display:block;color:var(--stone);font-size:13px}
a{color:var(--yellow)}
.zip{display:inline-block;margin:8px 0;padding:10px 16px;background:var(--red);color:var(--white);text-decoration:none;font-weight:700}
.note{color:var(--stone);font-size:13px}
</style></head>
<body><main>
<h1>KAMO CUP プレスキット</h1>
<p class="note">記事・紹介・配信のための素材です。ここにある文と画像は、許可なく使えます（クレジットは任意）。</p>
<img class="kv" src="/press/kamo-cup-key-visual.png" alt="KAMO CUP" width="1200" height="630">
<a class="zip" href="/press/${PRESS_ZIP}" download>素材をまとめてダウンロード（zip）</a>
<h2>説明の文</h2>
<div class="txt"><b>30字</b>${esc(PRESS_TEXT.short)}</div>
<div class="txt"><b>100字</b>${esc(PRESS_TEXT.middle)}</div>
<div class="txt"><b>400字</b>${esc(PRESS_TEXT.long)}</div>
<div class="txt" lang="en"><b>English</b>${esc(PRESS_TEXT.en)}</div>
<h2>基本の情報</h2>
<table>${facts.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${k === 'URL' ? `<a href="${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table>
${groups
  .map(
    ([g, name]) =>
      `<h2>${esc(name)}</h2><ul>${PRESS_FILES.filter((f) => f.group === g)
        .map(fileRow)
        .join('')}</ul>`,
  )
  .join('\n')}
<h2>使うときのお願い</h2>
<p>画像は縮めず、拡大するときは整数倍（2倍・3倍）でお願いします（ドット絵がにじまないように）。カモの名前で人を悪く言う使い方・公式のふりはご遠慮ください。配信・動画・切り抜きの決まりは、ゲームの画面の下の「配信・動画OK」にあります。</p>
<p><a href="/">KAMO CUP で遊ぶ</a></p>
</main></body></html>`;
}
