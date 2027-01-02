/**
 * 来た元の分け方（D270。持ち主の「だめだったら何がダメだったのかとかわかるようにしていきたい」）。
 * 開いたときの来た元を、5つの分け方だけで数える（どのページから来たかのアドレスは残さない）: X・そのほかの SNS・検索・シェアのリンク（とほかのサイト）・直接。
 * 画面（開いたときに分けて送る）とサーバー（受け付ける名前）の両方で使う。
 */

/** 来た元の分け方（数える出来事の名前）。 */
export const SOURCE_KINDS = ['src_x', 'src_sns', 'src_search', 'src_link', 'src_direct'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** X（t.co は X の短いリンク）。 */
const X_HOSTS = /(^|\.)(x\.com|twitter\.com|t\.co)$/;
/** そのほかの SNS・チャット。 */
const SNS_HOSTS =
  /(^|\.)(slack\.com|facebook\.com|instagram\.com|line\.me|discord\.com|threads\.net|bsky\.app|reddit\.com|tiktok\.com|youtube\.com|note\.com|mastodon\.social)$/;
/** 検索。 */
const SEARCH_HOSTS = /(^|\.)(google\.[a-z.]+|bing\.com|yahoo\.co\.jp|yahoo\.com|duckduckgo\.com)$/;
/** ログインの窓口（ログインから戻ったときの来た元。来た元にしないで直接にする。D275）。 */
const LOGIN_HOSTS = /^(accounts\.google\.[a-z.]+|access\.line\.me|appleid\.apple\.com)$/;
/** Android のアプリの名前（android-app://アプリの名前/ で来る。D275。前はほかのサイトと同じ「シェアのリンク」になっていた）。 */
const X_APPS = /^com\.twitter\.android(\.|$)/i;
const SNS_APPS =
  /^(jp\.naver\.line\.android|com\.slack|com\.facebook\.|com\.instagram\.|com\.discord|com\.reddit\.|com\.zhiliaoapp\.musically|com\.google\.android\.youtube|com\.bsky\.|net\.threads\.)/i;
const SEARCH_APPS = /^(com\.google\.android\.googlequicksearchbox|jp\.co\.yahoo\.|com\.microsoft\.bing)/i;

/** 「競走ガモに生まれたら」（D430）の出来事: 開いた・一生を流しはじめた・カードまで見た・シェアか画像の保存を押した。 */
export const LIFE_KINDS = ['life_open', 'life_play', 'life_end', 'life_share'] as const;
export type LifeKind = (typeof LIFE_KINDS)[number];

/** シェアの着地ページ（引退カード・挑戦状・毎日の予告）。 */
const SHARE_PATH = /^\/(k|h|c|d)\//;
/** このサイトの名前（自分のサイトの中から来たときは直接）。 */
const SELF_HOST = 'kamocup.app';

/**
 * 来た元を分ける。
 * @param referrer ブラウザの来た元（document.referrer。なければ空）
 * @param path 開いたページの道（シェアの着地ページなら、シェアのリンク）
 * @param self このサイトの名前（location.host）
 */
export function sourceOf(referrer: string, path: string, self = SELF_HOST): SourceKind {
  let ref: URL | null = null;
  try {
    ref = referrer ? new URL(referrer) : null;
  } catch {
    ref = null;
  }
  const host = ref?.hostname ?? '';
  if (ref?.protocol === 'android-app:') {
    if (X_APPS.test(host)) return 'src_x';
    if (SNS_APPS.test(host)) return 'src_sns';
    if (SEARCH_APPS.test(host)) return 'src_search';
    return 'src_link';
  }
  if (LOGIN_HOSTS.test(host)) return 'src_direct';
  if (X_HOSTS.test(host)) return 'src_x';
  if (SNS_HOSTS.test(host)) return 'src_sns';
  if (SEARCH_HOSTS.test(host)) return 'src_search';
  if (SHARE_PATH.test(path) || (ref && host === self && SHARE_PATH.test(ref.pathname))) return 'src_link';
  if (ref && host !== self) return 'src_link';
  return 'src_direct';
}

/**
 * 来た元のしるし（D320。批評の施策3）。投稿サイト・記事・宣伝に貼るリンクに ?via=itch のようにつけ、どこから来て卵を割ったかを分ける。
 * 決まったしるしだけを読む（好きな文字を入れても数えない。人や場所の細かいことは残さない）。?from= は、前に通知から開いたとき（D275。D465 で外した）に使っていたので、別の名前にした。
 */
export const VIA_TAGS = [
  'mugen', // フリーゲーム夢現
  'itch', // itch.io
  'game16', // 無料ゲームnet
  'plicy', // PLiCy
  'gamejolt', // Game Jolt
  'newgrounds', // Newgrounds
  'zenn', // Zenn の記事
  'qiita', // Qiita の記事
  'note', // note の記事
  'yt', // YouTube（ショートの説明・固定コメント）
  'x', // X のプロフィール・投稿
  'bsky', // Bluesky
  'discord', // Discord（持ち主がいるサーバー。アプリから開くと来た元が残らず「直接」に混ざる）
  'keiba', // 競馬の人に向けた投稿（批評の施策2）
  'press', // プレスキット・紹介のページ
  'umaretara', // 「競走ガモに生まれたら」（D430）の「次は、自分で育てる」
] as const;
export type ViaTag = (typeof VIA_TAGS)[number];
/** しるしの出来事の名前（via_itch など）。 */
export const VIA_KINDS = VIA_TAGS.map((t) => `via_${t}` as const);
export type ViaKind = `via_${ViaTag}`;

/**
 * 開いたアドレスの ?via= から、しるしの出来事の名前を読む（決まったしるしでなければ null）。
 * @param search location.search（? から）
 */
export function viaOf(search: string): ViaKind | null {
  const v = new URLSearchParams(search).get('via');
  return v !== null && (VIA_TAGS as readonly string[]).includes(v) ? (`via_${v}` as ViaKind) : null;
}
