/**
 * 引退カードの絵のアドレス。絵は1週間キャッシュされる（Cloudflare とブラウザ）ので、カードの絵や見出しを変えたら番号を増やして、新しい絵を読ませる（D423）。
 */

/** カードの絵の番号。src/pixel/kamo-card.ts の絵か、カードの言葉を変えたら増やす。 */
const CARD_VERSION = 2;

/** 引退カードの絵のアドレス（サイトの中のパス）。id は記録の番号。 */
export const cardImagePath = (id: number): string => `/og/k/${String(id)}.png?v=${String(CARD_VERSION)}`;
