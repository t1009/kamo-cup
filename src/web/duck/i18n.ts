/**
 * KAMO CUP の言葉の切り替え（日本語・英語。R7）。
 * 画面の文は日本語で書き、t('日本語の文') で包む。英語のときは strings-en.ts の辞書を引く（なければ日本語のまま）。
 * 差しこむ値は {名前} で書き、t('連続 {n}日', { n: 3 }) のように渡す。
 * 言語は ?lang=en / ?lang=ja、前に選んだもの、ブラウザの言語の順で決める。
 */
import { EN } from './strings-en.ts';

export type Lang = 'ja' | 'en';

/** 言語を決める（?lang=、前に選んだもの、ブラウザの言語の順）。?lang= で選んだら覚えておく。 */
function detect(): Lang {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'ja') {
      localStorage.setItem('kamo_lang', q);
      return q;
    }
    const saved = localStorage.getItem('kamo_lang');
    if (saved === 'en' || saved === 'ja') return saved;
  } catch {
    /* 保存できない端末では、ブラウザの言語だけで決める */
  }
  return (navigator.language || 'ja').toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export const lang: Lang = typeof location === 'undefined' ? 'ja' : detect();
// ページの言語を合わせる（日本語の文節で改行する word-break: auto-phrase は lang="ja" のときだけ効く。読み上げにも使われる。D176）
if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** 文を今の言語にする。vars の {名前} を差しこむ。 */
export function t(ja: string, vars?: Record<string, string | number>): string {
  const s = lang === 'en' ? (EN[ja] ?? ja) : ja;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')) : s;
}

/** 英語の画面に残る全角の記号（訳の「かけら」のあいだ）を、英語の記号にする。 */
export function enPunct(html: string): string {
  if (lang !== 'en') return html;
  return html
    .replace(/（/g, ' (')
    .replace(/）/g, ')')
    .replace(/、/g, ', ')
    .replace(/。/g, '. ')
    .replace(/・/g, ' · ')
    .replace(/：/g, ': ')
    .replace(/／/g, ' / ')
    .replace(/　/g, '  ')
    .replace(/「/g, '"')
    .replace(/」/g, '"')
    .replace(/？/g, '?')
    .replace(/！/g, '!');
}

/** 言語を切り替えて、開き直す（遊んでいる途中は、続きから）。 */
export function setLang(l: Lang): void {
  try {
    localStorage.setItem('kamo_lang', l);
  } catch {
    /* その場だけ */
  }
  const u = new URL(location.href);
  u.searchParams.set('lang', l);
  location.href = u.toString();
}
