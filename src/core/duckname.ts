/**
 * カモの名前のきまり。名前は他の人の出走表・決勝の予想・シェアカードにも出るので、自由に付けられる代わりに次を守る。
 * - 1〜8文字。ひらがな・カタカナ・漢字・英字と「ー」「々」「・」「〜」だけ（URL・数字・記号・空白は入れられない）
 * - シェアカードに描ける文字だけ（カードは手持ちのドット文字で描く）
 * - NGワード（content/words.json の ng）を含まない
 * 本番では、通報が3件たまった名前はデフォルトの名前に戻す。
 */

/** 比べやすいように、空白や記号を取り、全角英数を半角・小文字にする（NG ワードの照合用）。 */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s、。，．,.!！?？「」『』（）()・…ー〜~-]/g, '');
}

export const DUCK_NAME_MAX = 8;
const ALLOWED = /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}A-Za-zー々・〜]+$/u;
/** 描けない文字を理由の文に出す最大の数。 */
const MISSING_SHOW_MAX = 3;

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

/** 仲間内リーグでの呼び名の長さ。 */
export const NICK_MAX = 12;
const NICK_ALLOWED = /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}A-Za-z0-9ー々_-]+$/u;

/**
 * 仲間内リーグでの呼び名を確かめる（リーグの順位表だけに出る。カードには描かないので、英字と数字も使える）。
 * 1〜12文字、URL や記号は入れられない、NG ワードを含まない。
 */
export function checkNick(raw: string, ng: readonly string[]): NameCheck {
  const name = raw.trim().replace(/\s+/g, '');
  const len = Array.from(name).length;
  if (len === 0) return { ok: false, reason: '呼び名を入れてください' };
  if (len > NICK_MAX) return { ok: false, reason: `呼び名は${NICK_MAX}文字までです` };
  if (!NICK_ALLOWED.test(name)) return { ok: false, reason: 'ひらがな・カタカナ・漢字・英字・数字だけで付けてください' };
  const norm = normalizeText(name);
  if (ng.some((w) => norm.includes(normalizeText(w)))) return { ok: false, reason: 'その呼び名は使えません' };
  return { ok: true, name };
}

/**
 * 名前を確かめる。
 * @param ng NGワードの一覧
 * @param missing カードに描けない文字を返す関数（src/pixel/text.ts の missingChars）
 */
export function checkDuckName(raw: string, ng: readonly string[], missing: (s: string) => string[]): NameCheck {
  const name = raw.trim().replace(/\s+/g, '');
  const len = Array.from(name).length;
  if (len === 0) return { ok: false, reason: '名前を入れてください' };
  if (len > DUCK_NAME_MAX) return { ok: false, reason: `名前は${DUCK_NAME_MAX}文字までです` };
  if (!ALLOWED.test(name)) return { ok: false, reason: 'ひらがな・カタカナ・漢字・英字だけで付けてください（数字や記号は使えません）' };
  const miss = missing(name);
  if (miss.length) return { ok: false, reason: `「${miss.slice(0, MISSING_SHOW_MAX).join('')}」はカードに描けない文字です` };
  const norm = normalizeText(name);
  if (ng.some((w) => norm.includes(normalizeText(w)))) return { ok: false, reason: 'その名前は使えません' };
  return { ok: true, name };
}
