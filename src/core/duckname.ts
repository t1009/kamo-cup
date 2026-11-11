/**
 * カモの名前のきまり。名前は他の人の出走表・決勝の予想・シェアカードにも出るので、自由に付けられる代わりに次を守る。
 * - 1〜8文字。ひらがな・カタカナ・漢字と「ー」「々」「・」「〜」だけ（URL・数字・記号は入れられない）
 * - シェアカードに描ける文字だけ（カードは手持ちのドット文字で描く）
 * - NGワード（content/words.json の ng）を含まない
 * 本番では、通報が3件たまった名前はデフォルトの名前に戻す。
 */
import { normalizeText } from '../server/filters.ts';

export const DUCK_NAME_MAX = 8;
const ALLOWED = /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々・〜]+$/u;

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

/**
 * 名前を確かめる。
 * @param ng NGワードの一覧
 * @param missing カードに描けない文字を返す関数（src/pixel/text.ts の missingChars）
 */
export function checkDuckName(raw: string, ng: readonly string[], missing: (s: string) => string[]): NameCheck {
  const name = raw.trim().replace(/\s+/g, '');
  const len = [...name].length;
  if (len === 0) return { ok: false, reason: '名前を入れてください' };
  if (len > DUCK_NAME_MAX) return { ok: false, reason: `名前は${DUCK_NAME_MAX}文字までです` };
  if (!ALLOWED.test(name)) return { ok: false, reason: 'ひらがな・カタカナ・漢字だけで付けてください（数字や記号は使えません）' };
  const miss = missing(name);
  if (miss.length) return { ok: false, reason: `「${miss.slice(0, 3).join('')}」はカードに描けない文字です` };
  const norm = normalizeText(name);
  if (ng.some((w) => norm.includes(normalizeText(w)))) return { ok: false, reason: 'その名前は使えません' };
  return { ok: true, name };
}
