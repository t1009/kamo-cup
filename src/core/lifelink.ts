/**
 * 「競走ガモに生まれたら」（D430）のリンク。名前と回だけをアドレスに持ち、開いた人の画面とサーバーが、同じ一生を走らせ直す（サーバーには何も残さない）。
 */
import { checkDuckName } from './duckname.ts';
import type { LifeSeed } from './life.ts';

/** ページのアドレス。 */
export const LIFE_PATH = '/umaretara';
/** 絵のアドレスのはじめ。 */
export const LIFE_IMAGE_PATH = '/og/u';
/** 回の上限（もう一度生まれた回数。これをこえたら 0 にもどる）。 */
export const LIFE_ROUND_MAX = 999;
/** カードの絵の番号。絵か言葉を変えたら増やす（SNS と Cloudflare が、前の絵をしまっているため）。 */
const LIFE_CARD_VERSION = 1;

/** その一生のページのアドレス（サイトの中のパス。1回目は、回を書かない）。 */
export function lifePath(name: string, round: number): string {
  const link = `${LIFE_PATH}?n=${encodeURIComponent(name)}`;
  return round > 0 ? `${link}&r=${String(round)}` : link;
}

/** その一生のカードの絵のアドレス（サイトの中のパス）。 */
export function lifeImagePath(name: string, round: number): string {
  return `${LIFE_IMAGE_PATH}/${encodeURIComponent(name)}/${String(round)}.png?v=${String(LIFE_CARD_VERSION)}`;
}

/**
 * アドレスの名前と回を確かめて読む。使えない名前・おかしな回なら null。
 * @param ng NGワードの一覧
 * @param missing カードに描けない文字を返す関数（src/pixel/text.ts の missingChars）
 */
export function readLifeLink(name: string | null, round: string | null, ng: readonly string[], missing: (s: string) => string[]): LifeSeed | null {
  const checked = checkDuckName(name ?? '', ng, missing);
  if (!checked.ok || !/^\d{1,3}$/.test(round ?? '0')) return null;
  return { name: checked.name, round: Number(round ?? 0) };
}
